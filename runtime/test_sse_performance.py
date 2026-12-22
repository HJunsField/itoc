"""Actual isolated HTTP SSE benchmark, external commits and revocation.
Only synthetic temp DB/log files; never reads ITOC_DB environment.
"""
import argparse, contextlib, json, os, socket, sqlite3, statistics, subprocess, sys, tempfile, time
from pathlib import Path
import httpx
from test_performance import seed,SID,STAMP
WORKER="""import os, sqlite3, sys, time
from pathlib import Path
from app import create_app
import uvicorn
app=create_app(Path(sys.argv[1]),demo=False)
log=Path(sys.argv[2]); real=sqlite3.connect
def event(kind):
    with log.open('a') as out: out.write(f'{time.monotonic()} {kind}\\n')
def connect(*a,**kw):
    event('connect')
    if kw.get('check_same_thread') is False and os.environ.get('ITOC_SYNTHETIC_WATCH_FAIL')=='1':
        raise sqlite3.OperationalError('synthetic watch unavailable')
    c=real(*a,**kw)
    def trace(sql):
        q=sql.upper().strip()
        if q.startswith('SELECT ACTOR') and 'FROM SESSIONS' in q: event('stream_auth')
        elif q.startswith('SELECT'): event('select')
        elif q=='PRAGMA DATA_VERSION': event('version')
    c.set_trace_callback(trace)
    return c
sqlite3.connect=connect
uvicorn.run(app.asgi,host='127.0.0.1',port=int(sys.argv[3]),log_level='warning',access_log=False)
"""
def event(lines):
    name=None; data=[]
    for line in lines:
        if not line and name: return name,json.loads('\n'.join(data))
        if line.startswith('event: '): name=line[7:]
        if line.startswith('data: '): data.append(line[6:])
    return None,None
def add_posts(db,n,offset=0):
    with sqlite3.connect(db) as c:
        c.executemany("INSERT INTO posts(tid,side,author,body,created,author_uid) VALUES(1,'note','가상 담당',?,?,'min')",
                      [(f'fixture-{offset+i}',STAMP) for i in range(n)])
def ready(client,stack,path):
    r=stack.enter_context(client.stream('GET',path)); assert r.status_code==200,r.status_code
    assert r.headers['cache-control']=='no-store'
    it=r.iter_lines(); assert event(it)==('ready',1)
    return it
def run(runtime, force_watch_fallback=False):
    with tempfile.TemporaryDirectory(prefix='itoc-sse-perf-') as tmp:
        db=Path(tmp)/'fixture.sqlite'; trace=Path(tmp)/'trace.log'; server=Path(tmp)/'server.log'
        with socket.socket() as s: s.bind(('127.0.0.1',0));port=s.getsockname()[1]
        base=f'http://127.0.0.1:{port}'
        with server.open('w') as out:
            proc=subprocess.Popen([sys.executable,'-c',WORKER,str(db),str(trace),str(port)],cwd=runtime,stdout=out,stderr=out,
                                  env={**os.environ,'ITOC_SYNTHETIC_WATCH_FAIL':'1' if force_watch_fallback else '0'})
            try:
                for i in range(100):
                    try:
                        if httpx.get(base+'/api/me',timeout=.3,trust_env=False).status_code==200: break
                    except httpx.TransportError: pass
                    time.sleep(.05)
                else: raise AssertionError(server.read_text())
                seed(db,1)
                with httpx.Client(base_url=base,cookies={'itoc_session':SID},timeout=4,trust_env=False) as c:
                    build=c.get('/api/me').json()['build']
                    with contextlib.ExitStack() as stack:
                        dash=[ready(c,stack,'/api/events?view=staff') for _ in range(4)]
                        chats=[ready(c,stack,'/api/staff-chat/1/events?after=0') for _ in range(4)]
                        time.sleep(1)
                        idle_start=time.monotonic();time.sleep(3);idle_stop=time.monotonic()
                        counts={k:0 for k in ('connect','stream_auth','select','version')}
                        for line in trace.read_text().splitlines():
                            stamp,kind=line.split()
                            if idle_start<=float(stamp)<idle_stop: counts[kind]+=1
                    # Five existing external DB writes and latency samples.
                    timings=[]; cursor=0
                    with contextlib.ExitStack() as stack:
                        lines=ready(c,stack,'/api/staff-chat/1/events?after=0')
                        for i in range(5):
                            start=time.monotonic();add_posts(db,1,i)
                            kind,items=event(lines)
                            assert kind=='posts' and len(items)==1 and items[0]['body']==f'fixture-{i}',(kind,items)
                            cursor=items[-1]['id'];timings.append((time.monotonic()-start)*1000)
                        # More than 64 rows must drain across multiple pages,
                        # even if no further commits occur.
                        add_posts(db,130,5);received=[]
                        while len(received)<130:
                            kind,items=event(lines);assert kind=='posts'
                            received.extend(items)
                        ids=[x['id'] for x in received]
                        assert ids==list(range(cursor+1,cursor+131)) and len(set(ids))==130
                        cursor=ids[-1]
                    with contextlib.ExitStack() as stack:
                        lines=ready(c,stack,f'/api/staff-chat/1/events?after={cursor}')
                        with sqlite3.connect(db) as conn:
                            conn.execute('DELETE FROM sessions WHERE sid=?',(SID,))
                            conn.execute("INSERT INTO posts(tid,side,author,body,created,author_uid) VALUES(1,'note','가상 담당','revoked-secret',?,'min')",(STAMP,))
                        t=time.monotonic();assert event(lines)==(None,None),'revoked stream emitted private data'
                        revoke=(time.monotonic()-t)*1000
                    # Expiry with no DB commits after stream opened.
                    with sqlite3.connect(db) as conn:
                        expiry=int(time.time())+3
                        conn.execute('INSERT INTO sessions VALUES(?,?,?)',(SID,expiry,'min'))
                    with contextlib.ExitStack() as stack:
                        lines=ready(c,stack,f'/api/staff-chat/1/events?after={cursor+1}')
                        assert event(lines)==(None,None),'expired stream remained active or emitted data'
                        expiration_delay=(time.time()-expiry)*1000
                        assert expiration_delay<1000,expiration_delay
                return {'build':build,'forced_watch_fallback':force_watch_fallback,'idle_connections':8,'idle_seconds':round(idle_stop-idle_start,3),'idle_sql_counts':counts,
                        'external_commit_latency_ms':[round(x,1) for x in timings],
                        'median_latency_ms':round(statistics.median(timings),1),'burst_rows':len(received),
                        'revoked_closed_ms':round(revoke,1),'expiry_closed_after_ms':round(expiration_delay,1)}
            finally:
                proc.terminate()
                try: proc.wait(timeout=5)
                except subprocess.TimeoutExpired: proc.kill();proc.wait()
                if proc.returncode not in (0,-15): print(server.read_text(),file=sys.stderr)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--runtime',type=Path,default=Path.cwd());p.add_argument('--force-watch-fallback',action='store_true');args=p.parse_args()
    print(json.dumps(run(args.runtime.resolve(),args.force_watch_fallback),indent=2))
