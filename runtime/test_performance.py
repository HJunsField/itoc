"""Reproducible synthetic list/caching benchmark; no operational DB access.
Run from either runtime root with --runtime PATH, e.g.
python test_performance.py --runtime . --counts 0 10 50 200 1000.
The script prints machine-readable metrics only; no production SLA.
"""
import argparse, hashlib, json, os, sqlite3, statistics, sys, tempfile, time, tracemalloc
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

H={'X-ITOC':'1'}
STAMP='2026-12-22T12:00:00+09:00'
SID='a'*32; GSID='b'*32
def seed(db,n,mixed=False):
    with sqlite3.connect(db) as c:
        c.executemany('INSERT INTO staff(id,name,role,pw,real_name) VALUES(?,?,?,?,?)',
                      [('min','가상 담당','agent','fixture','가상 본명'),('ji','가상 동료','agent','fixture','가상 동료')])
        c.executemany('INSERT INTO sessions VALUES(?,?,?)',[(SID,int(time.time())+3600,'min'),(GSID,int(time.time())+3600,None)])
        for i in range(1,n+1):
            assignee=('min','ji',None)[i%3] if mixed else 'min'
            c.execute('''INSERT INTO tickets(id,codehash,title,body,name,dept,phone,state,assignee,created,updated,place,ip,issue,assigned_at,assignee_name)
                         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                      (i,'fixture',f'가상 제목 {i}','가상 본문','가상 신청자','가상팀','',('active' if assignee else 'new'),assignee,
                       STAMP,STAMP,'{"seat":"A-01"}','192.0.2.1','device',STAMP if assignee else None,'가상 담당' if assignee else None))
            c.execute('INSERT INTO grants VALUES(?,?)',(GSID,i))
            if mixed:
                for side,body,deleted in [('guest','초기 읽음',None),('guest','가상 회신',None),('agent','공개 답장',None),
                                          ('agent','삭제 공개 답장',STAMP),('note','내부 메모',None),
                                          ('feedback-request','이전 요청',None),('feedback-reply','이전 피드백',None),
                                          ('feedback-request','최근 요청',None),('feedback-reply','최근 피드백',None)]:
                    cur=c.execute('INSERT INTO posts(tid,side,author,body,created,author_uid,deleted_at) VALUES(?,?,?,?,?,?,?)',
                                  (i,side,'가상 발신자',body,STAMP,'min',deleted))
                    if body=='초기 읽음': c.execute('INSERT INTO staff_chat_reads VALUES(?,?,?)',('min',i,cur.lastrowid))
                    if body=='공개 답장' and i%2==0: c.execute('INSERT INTO seen VALUES(?,?,?)',(GSID,i,cur.lastrowid))
                if i%2==0:
                    c.execute('INSERT INTO feedback(tid,requester,question,created) VALUES(?,?,?,?)',(i,'ji','가상 질문',STAMP))
    return db
def benchmark(create_app,n,mixed=False):
    with tempfile.TemporaryDirectory(prefix='itoc-perf-') as temp:
        db=Path(temp)/'synthetic.sqlite'
        app=create_app(db,demo=False)
        seed(db,n,mixed)
        result={}
        for role,sid,path in [('staff',SID,'/api/tickets?view=staff'),('guest',GSID,'/api/tickets')]:
            c=TestClient(app.asgi,cookies={'itoc_session':sid})
            for _ in range(3): assert c.get(path).status_code==200
            times=[]; cpu=[]
            for _ in range(7):
                t=time.perf_counter(); ct=time.process_time(); r=c.get(path); times.append((time.perf_counter()-t)*1000); cpu.append((time.process_time()-ct)*1000)
                assert r.status_code==200
            count=[0]; old=sqlite3.connect
            def connect(*a,**kw):
                x=old(*a,**kw)
                def trace(q):
                    if q.lstrip().upper().startswith('SELECT'): count[0]+=1
                x.set_trace_callback(trace); return x
            with patch.object(sqlite3,'connect',connect):
                r=c.get(path); assert r.status_code==200
            tracemalloc.start()
            result_r=c.get(path); _,peak=tracemalloc.get_traced_memory(); tracemalloc.stop()
            data=result_r.json()
            assert len(data)==n
            result[role]={'selects':count[0],'median_ms':round(statistics.median(times),3),
                          'max_ms':round(max(times),3),'median_cpu_ms':round(statistics.median(cpu),3),'python_peak_bytes':peak,'response_bytes':len(result_r.content),
                          'canonical_sha256':hashlib.sha256(json.dumps(data,ensure_ascii=False,sort_keys=True).encode()).hexdigest()}
            if mixed and n:
                assert all(not any(k.startswith('__') for k in x) for x in data)
                if role=='guest':
                    assert all(not any(k in x for k in ('codehash','phone','ip','place','name','dept','feedback','issue','chat_read')) for x in data)
                else:
                    assert all(x['feedback']['replies']==1 for x in data if x['feedback'])
                    assert all(x['chat_read']>0 and x['unread']==1 for x in data if x['assignee']=='min')
        assets={}
        c=TestClient(app.asgi)
        build=c.get('/api/me').json()['build'].replace('.','-')
        for filename in ('app','hsf','style'):
            ext='css' if filename=='style' else 'js'
            url=f'/ui/{filename}.v{build}.{ext}'
            a=c.get(url,headers={'Accept-Encoding':'identity'})
            z=c.get(url,headers={'Accept-Encoding':'gzip'})
            assert a.status_code==z.status_code==200 and a.content==z.content
            assets[filename]={'identity_bytes':len(a.content),'wire_bytes':int(z.headers['content-length']),
                              'encoding':z.headers.get('content-encoding'),'cache':z.headers.get('cache-control')}
        result['assets']=assets
        return result

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--runtime',type=Path,default=Path.cwd())
    p.add_argument('--counts',type=int,nargs='+',default=[0,10,50,200])
    args=p.parse_args()
    sys.path.insert(0,str(args.runtime.resolve()))
    from app import create_app,BUILD
    result={'build':BUILD,'assigned':{str(n):benchmark(create_app,n) for n in args.counts},
            'mixed':benchmark(create_app,15,True)}
    print(json.dumps(result,indent=2,ensure_ascii=False))
if __name__=='__main__': main()
