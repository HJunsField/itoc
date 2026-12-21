"""Two-client real HTTP latency and role separation: python test_live.py."""
import json, os, subprocess, sys, tempfile, time
import httpx
BASE='http://127.0.0.1:8874'
HEAD={'X-ITOC':'1'}
def read_event(lines):
    name=None
    data=[]
    for line in lines:
        if not line and name: return name,json.loads('\n'.join(data))
        if line.startswith('event: '): name=line[7:]
        if line.startswith('data: '): data.append(line[6:])
    raise AssertionError('stream closed unexpectedly')
def assert_post(c,path,data,status=200):
    r=c.post(path,headers=HEAD,json=data)
    assert r.status_code==status,r.text
    return r
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        env={**os.environ,'PORT':'8874','ITOC_DB':tmp+'/live.sqlite3'}
        with subprocess.Popen([sys.executable,'app.py','--demo'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as proc:
            try:
                for _ in range(50):
                    try:
                        if httpx.get(BASE+'/api/me',timeout=.3,trust_env=False).status_code==200:break
                    except httpx.TransportError: pass
                    time.sleep(.06)
                with httpx.Client(base_url=BASE,timeout=2,trust_env=False) as guest,httpx.Client(base_url=BASE,timeout=2,trust_env=False) as staff:
                    assert guest.get('/api/events?view=guest').status_code==403
                    assert_post(staff,'/api/login',{'id':'lead','password':'demo-ticket-1'})
                    r=guest.post('/api/tickets',headers=HEAD,files={
                        'name':(None,'가상 신청자'),'dept':(None,'가상팀'),'body':(None,'실시간 테스트')})
                    assert r.status_code==201,r.text
                    tid=r.json()['id']
                    ticket='/api/ticket/'+str(tid)
                    direct='/api/staff-chat/'+str(tid)+'/events'
                    assert guest.get(direct).status_code==403
                    assert_post(staff,ticket+'/change',{'action':'claim'})
                    latest=staff.get(ticket+'?view=staff').json()['posts'][-1]['id']
                    with guest.stream('GET','/api/events?view=guest') as g,staff.stream('GET',direct+f'?after={latest}') as a:
                        assert g.status_code==200 and a.status_code==200
                        assert 'text/event-stream' in g.headers['content-type'] and 'text/event-stream' in a.headers['content-type']
                        assert g.headers['x-accel-buffering']==a.headers['x-accel-buffering']=='no'
                        g_lines=g.iter_lines(); a_lines=a.iter_lines()
                        assert read_event(g_lines)[0]==read_event(a_lines)[0]=='ready'
                        start=time.monotonic()
                        assert_post(staff,ticket+'/post',{'view':'staff','body':'담당자 답변'})
                        assert read_event(g_lines)[0]=='changed'
                        guest_ms=(time.monotonic()-start)*1000
                        name,items=read_event(a_lines)
                        assert name=='posts' and items[0]['body']=='담당자 답변' and items[0]['author_uid']=='lead'
                        assert any(p['body']=='담당자 답변' for p in guest.get(ticket).json()['posts'])
                        start=time.monotonic()
                        assert_post(guest,ticket+'/post',{'view':'guest','body':'요청자 회신'})
                        name,items=read_event(a_lines)
                        assert name=='posts' and items[0]['body']=='요청자 회신'
                        staff_ms=(time.monotonic()-start)*1000
                        last_id=items[-1]['id']
                        assert read_event(g_lines)[0]=='changed'
                        assert max(guest_ms,staff_ms)<1500,(guest_ms,staff_ms)
                        assert_post(staff,ticket+'/post',{'view':'staff','body':'내부 메모','note':True})
                        name,items=read_event(a_lines)
                        assert name=='posts' and items[0]['side']=='note'
                        assert all(p['body']!='내부 메모' for p in guest.get(ticket).json()['posts'])
                        with staff.stream('GET',direct+f'?after={latest}',headers={'Last-Event-ID':str(last_id)}) as reconnect:
                            again=reconnect.iter_lines()
                            assert read_event(again)[0]=='ready'
                            kind,caught=read_event(again)
                            assert kind=='posts' and [e['side'] for e in caught]==['note']
                        try: read_event(g_lines)
                        except httpx.ReadTimeout: pass
                        else: raise AssertionError('Guest received an internal-only event')
                        print(f'PASS live HTTP: staff→guest {guest_ms:.0f} ms; guest→staff direct {staff_ms:.0f} ms; reconnect resumes after last ID; internal note emits no guest event')
                with httpx.Client(base_url=BASE,timeout=2,trust_env=False) as editor,httpx.Client(base_url=BASE,timeout=2,trust_env=False) as coworker:
                    assert_post(editor,'/api/login',{'id':'min','password':'demo-ticket-1'})
                    assert_post(coworker,'/api/login',{'id':'ji','password':'demo-ticket-1'})
                    with coworker.stream('GET','/api/events?view=staff') as peer:
                        lines=peer.iter_lines()
                        assert read_event(lines)[0]=='ready'
                        r=editor.post('/api/profile',headers=HEAD,files={'name':(None,'네트워크 담당 닉네임')})
                        assert r.status_code==200,r.text
                        assert read_event(lines)[0]=='changed'
                        member=next(x for x in coworker.get('/api/team').json() if x['id']=='min')
                        assert (member['name'],member['real_name'])==('네트워크 담당 닉네임','박민준')
                        print('PASS live HTTP: a second operator receives profile change and reads the updated nickname')
                with httpx.Client(base_url=BASE,timeout=2,trust_env=False) as operator,httpx.Client(base_url=BASE,timeout=2,trust_env=False) as requester:
                    assert_post(operator,'/api/login',{'id':'lead','password':'demo-ticket-1'})
                    with operator.stream('GET','/api/events?view=staff') as alert:
                        events=alert.iter_lines()
                        assert read_event(events)[0]=='ready'
                        response=requester.post('/api/tickets',headers=HEAD,files={'name':(None,'신청자'),'dept':(None,'가상팀'),'body':(None,'알림 종단 테스트')})
                        assert response.status_code==201,response.text
                        ticket='/api/ticket/'+str(response.json()['id'])
                        assert read_event(events)[0]=='changed'
                        row=operator.get('/api/notifications').json()['items'][0]
                        assert row['kind']=='intake' and row['seen']==0
                        assert requester.get('/api/notifications').status_code==403
                        assert_post(operator,ticket+'/change',{'action':'claim'})
                        assert read_event(events)[0]=='changed'
                        assert_post(requester,ticket+'/post',{'view':'guest','body':'읽지 않은 직원 답장'})
                        assert read_event(events)[0]=='changed'
                        row=operator.get('/api/notifications').json()['items'][0]
                        assert row['kind']=='reply' and row['seen']==0
                        assert_post(operator,'/api/notifications/read',{'id':row['id']})
                        assert read_event(events)[0]=='changed'
                        assert operator.get('/api/notifications').json()['items'][0]['seen']==1
                        print('PASS live operator inbox: ticket intake and requester reply push events; reading syncs')
            finally:
                proc.terminate()
