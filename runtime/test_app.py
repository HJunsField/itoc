import unittest, tempfile, io, re, sqlite3
from pathlib import Path
from datetime import datetime
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
import httpx
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from app import create_app, KST

PNG=bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082')
H={'X-ITOC':'1'}

class Paths(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.app=create_app(Path(self.tmp.name)/'test.sqlite',demo=True)
        self.e=TestClient(self.app.asgi,client=('192.0.2.11',50000))
        self.lead,self.agent,self.other=[TestClient(self.app.asgi) for _ in range(3)]
        for c,u in [(self.lead,'lead'),(self.agent,'min'),(self.other,'ji')]:
            self.req(c,'login',{'id':u,'password':'demo-ticket-1'})
    def req(self,c,path,payload=None,status=200,view=None):
        if payload is None:
            r=c.get('/api/'+path,params={'view':view} if view else None)
        else: r=c.post('/api/'+path,json=payload,headers=H)
        self.assertEqual(r.status_code,status,r.text[:1000])
        return r.json()
    def new(self,c=None,remember=False,attachment=False):
        c=c or self.e
        parts={'body':(None,'모니터 연결이 되지 않아요\n사진 확인 부탁드립니다.'),'remember':(None,'1' if remember else '0'),'name':(None,'가상 신청자'),'dept':(None,'가상 부서')}
        if attachment: parts['files']=('photo.png',PNG,'image/png')
        r=c.post('/api/tickets',headers=H,files=parts)
        self.assertEqual(r.status_code,201,r.text)
        return r
    def test_profile_is_shared_with_staff_only_and_persistent(self):
        ticket=self.new().json()['id']
        path=f'ticket/{ticket}'
        self.req(self.lead,path+'/change',{'action':'assign','assignee':'min'})
        self.req(self.agent,path+'/change',{'action':'start'})
        self.req(self.agent,path+'/post',{'view':'staff','body':'이름 변경 전 메시지'})
        photo='/api/profile/photo'
        payload={'name':(None,'변경한 이름'),'photo':('avatar.png',PNG,'image/png'),
                 'id':(None,'ji'),'role':(None,'lead'),'real_name':(None,'임의 본명')}
        self.assertEqual(self.e.post('/api/profile',headers=H,files=payload).status_code,403)
        self.assertEqual(self.agent.post('/api/profile',files=payload).status_code,403)
        self.assertEqual(self.e.get(photo).status_code,403)
        self.assertEqual(self.other.get(photo).status_code,404)
        bad=self.agent.post('/api/profile',headers=H,files={'name':(None,'잘못된 이름'),'photo':('bad.png',PNG+b'junk','image/png')})
        self.assertEqual(bad.status_code,400)
        self.assertEqual(self.req(self.agent,'me')['actor']['name'],'박민준')
        result=self.agent.post('/api/profile',headers=H,files=payload)
        self.assertEqual(result.status_code,200,result.text)
        actor=result.json()['actor']
        self.assertEqual((actor['id'],actor['role'],actor['name']),('min','agent','변경한 이름'))
        self.assertEqual(actor['real_name'],'박민준')
        self.assertTrue(actor['photo_url'].startswith(photo+'?v='))
        image=self.agent.get(actor['photo_url'])
        self.assertEqual(image.content,PNG)
        self.assertIn('image/png',image.headers['content-type'])
        self.assertEqual(image.headers['cache-control'],'no-store')
        self.assertEqual(self.other.get(actor['photo_url']).status_code,404)  # Self shortcut still refers to the viewer.
        self.assertEqual(self.e.get('/api/team').status_code,403)
        for coworker in (self.lead,self.other):
            member=next(x for x in self.req(coworker,'team') if x['id']=='min')
            self.assertEqual((member['name'],member['real_name']),('변경한 이름','박민준'))
            self.assertEqual(set(member),{'id','name','role','real_name','photo_url'})
            shared=member['photo_url']
            self.assertEqual(coworker.get(shared).content,PNG)
            self.assertEqual(self.e.get(shared).status_code,403)
        self.assertEqual(self.req(self.other,'me')['actor']['name'],'김지우')
        detail=self.req(self.lead,path,view='staff')
        self.assertEqual(detail['assignee_name'],'박민준')
        saved=next(p for p in detail['posts'] if p['body']=='이름 변경 전 메시지')
        self.assertEqual((saved['author'],saved['author_uid']),('박민준','min'))
        guest=next(p for p in self.req(self.e,path)['posts'] if p['id']==saved['id'])
        self.assertEqual(guest['author'],'박민준')
        self.assertNotIn('author_uid',guest)
        self.assertNotIn('photo_url',guest)
        self.assertNotIn('real_name',guest)
        self.assertIsNone(self.req(self.e,'me')['actor'])
        self.req(self.agent,path+'/feedback',{'action':'request','body':'같이 확인 부탁드립니다'})
        self.req(self.other,path+'/feedback',{'action':'reply','body':'내부 답변'})
        feedback=[p for p in self.req(self.lead,path,view='staff')['posts'] if p['side'].startswith('feedback-')]
        self.assertEqual([p['author_uid'] for p in feedback],['min','ji'])
        self.assertFalse(any(p['body']=='내부 답변' for p in self.req(self.e,path)['posts']))
        with TestClient(create_app(Path(self.tmp.name)/'test.sqlite',demo=True).asgi) as reboot:
            signed=self.req(reboot,'login',{'id':'min','password':'demo-ticket-1'})['actor']
            self.assertEqual(signed,actor)
            self.assertEqual(reboot.get(photo).content,PNG)
            named=reboot.post('/api/profile',headers=H,files={'name':(None,'이름만 바꿈')}).json()['actor']
            self.assertEqual(named['photo_url'],actor['photo_url'])
            removed=reboot.post('/api/profile',headers=H,files={'name':(None,'이름만 바꿈'),'remove_photo':(None,'1')})
            self.assertEqual(removed.status_code,200,removed.text)
            self.assertIsNone(removed.json()['actor']['photo_url'])
            self.assertEqual(reboot.get(photo).status_code,404)
            self.assertEqual(self.other.get(shared).status_code,404)
            self.assertIsNone(next(x for x in self.req(self.other,'team') if x['id']=='min')['photo_url'])
    def test_real_name_registration_does_not_change_nickname(self):
        self.app.make_staff('ops-temp','등록 이름','agent','long-test-password')
        initial=next(x for x in self.req(self.other,'team') if x['id']=='ops-temp')
        self.assertEqual((initial['name'],initial['real_name']),('등록 이름','등록 이름'))
        self.app.set_staff_real_name('ops-temp','확정 본명')
        updated=next(x for x in self.req(self.other,'team') if x['id']=='ops-temp')
        self.assertEqual((updated['name'],updated['real_name']),('등록 이름','확정 본명'))
        with self.assertRaises(ValueError):
            self.app.set_staff_real_name('no-such-account','이름')
    def test_operator_notifications_are_private_and_read_state_is_account_scoped(self):
        route='notifications'
        def inbox(c): return self.req(c,route)
        self.assertEqual(inbox(self.agent),{'unread':0,'items':[]})
        self.req(self.e,route,status=403)
        self.req(self.e,route+'/read',{'id':1},status=403)
        tid=self.new().json()['id']
        ticket=f'ticket/{tid}'
        for staff in (self.lead,self.agent,self.other):
            item,=inbox(staff)['items']
            self.assertEqual((item['kind'],item['tid'],item['seen']),('intake',tid,0))
        mine=inbox(self.agent)['items'][0]['id']
        other=inbox(self.other)['items'][0]['id']
        self.req(self.agent,route+'/read',{'id':other},status=404)
        self.req(self.agent,route+'/read',{'id':mine,'through':mine},status=400)
        self.req(self.lead,ticket+'/change',{'action':'assign','assignee':'min'})
        self.req(self.agent,ticket+'/change',{'action':'start'})
        self.req(self.e,ticket+'/post',{'view':'guest','body':'담당자만 확인하는 답장'})
        self.req(self.agent,ticket+'/feedback',{'action':'request','body':'동료에게 확인'})
        self.req(self.other,ticket+'/feedback',{'action':'reply','body':'답변 내용'})
        self.assertEqual([n['kind'] for n in inbox(self.agent)['items']],['feedback_reply','reply','assigned','intake'])
        self.assertEqual([n['kind'] for n in inbox(self.other)['items']],['feedback_request','intake'])
        self.assertNotIn('답변 내용',str(inbox(self.agent)))
        self.assertNotIn('담당자만 확인하는 답장',str(inbox(self.agent)))
        self.assertEqual(self.req(self.agent,route+'/read',{'id':mine})['unread'],3)
        self.assertEqual(inbox(self.other)['unread'],2)
        cutoff=inbox(self.agent)['items'][0]['id']
        self.req(self.e,ticket+'/post',{'view':'guest','body':'읽음 동작 이후 받을 답장'})
        self.assertEqual(self.req(self.agent,route+'/read',{'through':cutoff})['unread'],1)
        self.assertEqual(inbox(self.agent)['items'][0]['seen'],0)
        with TestClient(create_app(Path(self.tmp.name)/'test.sqlite',demo=True).asgi) as reboot:
            self.req(reboot,'login',{'id':'min','password':'demo-ticket-1'})
            self.assertEqual(inbox(reboot),inbox(self.agent))
    def test_end_to_end_and_exports(self):
        r=self.new(remember=True,attachment=True); t=r.json(); key='ticket/'+str(t['id'])
        self.assertIn('Max-Age=604800',r.headers['set-cookie']); self.assertIn('HttpOnly',r.headers['set-cookie'])
        guest=self.req(self.e,key); team=self.req(self.lead,key,view='staff')
        self.assertNotIn('ip',guest); self.assertNotIn('place',guest)
        self.assertEqual(team['place']['seat'],'A-01')
        self.req(self.lead,'seats',{'ip':'192.0.2.11','asset':'MOVED','building':'본관','floor':'3층','zone':'A','seat':'A-02'})
        self.assertEqual(self.req(self.lead,key,view='staff')['place']['seat'],'A-01')
        fresh=TestClient(self.app.asgi)
        self.req(fresh,key,status=404); self.req(fresh,'tickets',view='staff',status=403)
        fd=guest['files'][0]['id']
        self.assertEqual(fresh.get('/api/file/'+str(fd)).status_code,404)
        self.req(fresh,'unlock',{'id':t['id'],'code':t['code']})
        self.assertEqual(fresh.get('/api/file/'+str(fd)).content, PNG)
        denied=TestClient(self.app.asgi)
        self.assertEqual(denied.get('/api/file/'+str(fd)+'?preview=1').status_code,404)
        img=fresh.get('/api/file/'+str(fd)+'?preview=1')
        self.assertEqual(img.content,PNG)
        self.assertTrue(img.headers['content-disposition'].startswith('inline;'))
        raw=fresh.get('/api/file/'+str(fd))
        self.assertTrue(raw.headers['content-disposition'].startswith('attachment;'))
        self.req(self.e,key+'/post',{'view':'guest','body':'배정 전 채팅'},403)
        self.req(self.lead,key+'/change',{'action':'assign','assignee':'min'})
        self.req(self.other,key+'/post',{'view':'staff','body':'권한 없는 답변'},403)
        self.req(self.agent,key+'/change',{'action':'start'})
        self.req(self.agent,key+'/post',{'view':'staff','body':'내부 정보','note':True})
        self.req(self.agent,key+'/post',{'view':'staff','body':'모니터 번호를 알려 주세요.'})
        self.assertEqual(self.req(self.e,key)['unread'],1)
        self.assertNotIn('내부 정보',[p['body'] for p in self.req(self.e,key)['posts']])
        self.req(self.e,key+'/seen',{})
        self.assertEqual(self.req(self.e,key)['unread'],0)
        self.req(self.e,key+'/post',{'view':'guest','body':'A-01입니다.'})
        self.req(self.agent,key+'/change',{'action':'done','body':'케이블을 교체했습니다.'})
        self.req(self.e,key+'/change',{'action':'return','body':'화면이 또 깜빡여요.'})
        self.assertIsNone(self.req(self.e,key)['done_at'])
        self.req(self.agent,key+'/change',{'action':'done','body':'포트를 교체했습니다.'})
        self.req(self.agent,key+'/issue',{'issue':'device'})
        self.req(self.e,key+'/change',{'action':'confirm'})
        self.assertEqual(self.req(self.e,key)['closed_by'],'requester')
        self.assertEqual(self.req(self.e,key+'/post',{'view':'guest','body':'닫힌 요청'},403)['error'][:3],'배정된')
        today=datetime.now(KST).date().isoformat()
        payload={'title':'인프라 지원 내역','from':today,'to':today,'memo':'업무 요약','template':'incident',
                 'answers':{'impact':'모니터 문제','recovery':'포트를 교체했습니다.'},'ticket_ids':[t['id']]}
        rep=self.req(self.agent,'reports',payload)
        p='report/'+str(rep['id'])
        self.req(self.lead,p+'/change',{'action':'approve'},404)
        self.req(self.agent,p+'/change',{'action':'submit'})
        self.req(self.lead,p+'/change',{'action':'return','memo':'요약을 보완해 주세요.'})
        self.req(self.agent,p+'/edit',{**payload,'memo':'=보안상 수식이 아닌 문자열'})
        self.req(self.agent,p+'/change',{'action':'submit'})
        self.req(self.lead,p+'/change',{'action':'approve'})
        self.assertEqual(self.req(self.lead,'reports')[0]['state'],'final')
        r=self.lead.get('/api/'+p+'/xlsx')
        self.assertEqual(r.status_code,200,r.text[:100]); sheet=load_workbook(io.BytesIO(r.content))['처리 내역']
        self.assertEqual(sheet['A3'].data_type,'s')
        self.assertIn('포트를 교체했습니다.',[i for row in sheet.values for i in row])
        self.assertNotIn('192.0.2.11',[i for row in sheet.values for i in row])
        pdf=self.lead.get('/api/'+p+'/pdf')
        self.assertEqual(pdf.status_code,404)
        self.assertEqual([cell.value for cell in sheet[4]],['요청 번호','이슈 유형','담당자','요청 제목','조치 내용','요청 일시','처리 일시'])
        self.check_report_filter(load_workbook(io.BytesIO(r.content)))
        self.assertEqual({sheet[f'{col}{i}'].number_format for col in ('F','G') for i in range(5,sheet.max_row+1)},{'yy-mm-dd'})
        item=next(row for row in list(sheet.values)[4:] if row[0]==f"IT-{t['id']:04}")
        self.assertEqual(item[1:3],('PC·장비','박민준'))
        self.assertIsInstance(item[5],datetime)
        self.assertIsInstance(item[6],datetime)
        self.assertEqual((item[5].hour,item[5].minute,item[6].hour,item[6].minute),(0,0,0,0))
        self.assertLessEqual(item[5],item[6])
        self.req(self.e,'end',{})
        self.req(self.e,key,status=404); self.assertEqual(self.req(fresh,key)['state'],'closed')
        next_app=create_app(Path(self.tmp.name)/'test.sqlite',demo=True)
        another=TestClient(next_app.asgi)
        self.req(another,'unlock',{'id':t['id'],'code':t['code']})
        self.assertEqual(self.req(another,key)['state'],'closed')
    def test_concurrent_claim(self):
        t=self.new().json(); p='/api/ticket/'+str(t['id'])+'/change'
        with ThreadPoolExecutor() as ex:
            out=list(ex.map(lambda u:u.post(p,headers=H,json={'action':'claim'}).status_code,[self.agent,self.other]))
        self.assertEqual(sorted(out),[200,409])
    def test_unknown_ip_and_expiration(self):
        g=TestClient(self.app.asgi)
        t=self.new(g).json(); path='ticket/'+str(t['id'])
        self.assertIsNone(self.req(self.agent,path,view='staff')['place'])
        with patch('app.time.time',return_value=10**10): self.req(g,path,status=404)
    def test_intake_requires_name_and_department(self):
        for parts in [
            {'body':(None,'테스트 요청')},
            {'body':(None,'테스트 요청'),'name':(None,'가상 신청자')},
            {'body':(None,'테스트 요청'),'name':(None,'   '),'dept':(None,'운영팀')},
        ]:
            r=self.e.post('/api/tickets',headers=H,files=parts)
            self.assertEqual(r.status_code,400,r.text)
            self.assertIn('이름과 부서',r.json()['error'])
        t=self.new().json()
        raw=self.req(self.lead,'ticket/'+str(t['id']),view='staff')
        self.assertEqual((raw['name'],raw['dept'],raw['phone']),('가상 신청자','가상 부서',''))
        self.assertEqual(raw['place']['name'],'정하린')
    def test_team_feedback_in_same_timeline_is_private(self):
        t=self.new().json(); path='ticket/'+str(t['id']); fb=path+'/feedback'
        self.req(self.agent,path+'/change',{'action':'claim'})
        self.req(self.agent,fb,{'action':'request','body':'배정 상태에서 열기'},409)
        self.req(self.agent,path+'/change',{'action':'start'})
        self.req(self.e,fb,{'action':'request','body':'직원 계정 없이 시도'},404)
        self.req(self.other,fb,{'action':'request','body':'본인 티켓 아님'},403)
        self.req(self.agent,fb,{'action':'request','body':'내부 질문 42'})
        self.req(self.agent,fb,{'action':'request','body':'중복 요청'},409)
        collab=next(r for r in self.req(self.other,'tickets',view='staff') if r['id']==t['id'])
        self.assertEqual(collab['feedback']['replies'],0)
        self.req(self.other,fb,{'action':'reply','body':'내부 답변 42'})
        self.req(self.other,fb,{'action':'close'},403)
        agent=self.req(self.agent,path,view='staff')
        self.assertEqual(agent['feedback']['replies'],1)
        self.assertTrue(any(x['side']=='feedback-reply' and x['body']=='내부 답변 42' for x in agent['posts']))
        guest=self.req(self.e,path)
        self.assertNotIn('feedback',guest)
        self.assertFalse(any(x['side'].startswith('feedback') for x in guest['posts']))
        self.req(self.agent,fb,{'action':'close'})
        self.req(self.other,fb,{'action':'reply','body':'이미 닫힘'},409)
        self.req(self.agent,fb,{'action':'request','body':'두 번째 요청'})
        self.assertEqual(self.req(self.agent,path,view='staff')['feedback']['replies'],0)
        self.req(self.agent,path+'/change',{'action':'done','body':'조치를 마쳤습니다.'})
        self.assertIsNone(self.req(self.agent,path,view='staff')['feedback'])
        self.req(self.agent,'operations',status=403)
        logs=self.req(self.lead,'operations')
        groups=[x for x in logs if x['kind']=='ticket' and x['ref']==t['id']]
        self.assertEqual(len(groups),1)
        self.assertGreater(groups[0]['total'],1)
        self.assertTrue(any(x['action']=='동료 피드백 답변' for x in groups[0]['events']))
        self.assertNotIn('내부 답변 42',str(logs))
    def test_template_report_author_review_and_xlsx(self):
        date_key='2037-07-22'
        own=self.new().json()['id'];other=self.new().json()['id']
        with sqlite3.connect(Path(self.tmp.name)/'test.sqlite') as c:
            for tid,who,worker in [(own,'min','박민준'),(other,'ji','김지우')]:
                c.execute("UPDATE tickets SET state='done',done_at=?,created=?,by_done=?,assignee=?,assignee_name=?,issue='network',solution='네트워크 복구' WHERE id=?",
                    (date_key+'T12:00:00+09:00',date_key+'T11:00:00+09:00',who,who,worker,tid))
        templates=self.req(self.agent,'report-templates')
        self.assertEqual(set(templates),{'incident','recurring'})
        self.req(self.e,'report-templates',status=403)
        payload={'title':'테스트 장애 보고','from':date_key,'to':date_key,'template':'incident',
                 'answers':{'impact':'회의실 네트워크 중단','cause':'','recovery':'연결과 실제 업무 접속 확인','followup':'단말 점검'},
                 'ticket_ids':[own],'memo':'원본 메모'}
        self.req(self.agent,'reports',{**payload,'answers':{'impact':'누락'}},400)
        self.req(self.agent,'reports',{**payload,'ticket_ids':[other]},400)
        rid=self.req(self.agent,'reports',payload)['id'];path='report/'+str(rid)
        draft=self.req(self.agent,path)
        self.assertEqual((draft['template'],draft['state']),('incident','draft'))
        self.assertEqual([t['id'] for t in draft['tickets']],[own])
        self.req(self.lead,path,status=404)
        self.req(self.other,path,status=404)
        self.req(self.agent,path+'/change',{'action':'submit','memo':'양식 덮어쓰기 시도'})
        submitted=self.req(self.lead,path)
        self.assertEqual(submitted['memo'],'원본 메모')
        self.assertEqual(submitted['answers']['impact'],'회의실 네트워크 중단')
        self.req(self.agent,path+'/edit',payload,409)
        self.req(self.lead,path+'/edit',payload,409)
        self.req(self.lead,path+'/change',{'action':'return','memo':'영향 범위를 확인해 주세요.'})
        payload['answers']['impact']='=영향 범위 보완'
        self.req(self.agent,path+'/edit',payload)
        self.req(self.agent,path+'/change',{'action':'submit'})
        self.req(self.lead,path+'/change',{'action':'approve'})
        xlsx=self.lead.get('/api/'+path+'/xlsx');self.assertEqual(xlsx.status_code,200)
        book=load_workbook(io.BytesIO(xlsx.content))
        self.assertEqual(book.sheetnames,['작성 보고서','처리 내역'])
        self.assertEqual(book.active['A1'].value,'ITOC  /  장애 대응 보고')
        self.assertEqual(book.active['A2'].value,'테스트 장애 보고')
        self.assertIn('박민준 · 확정',book.active['C4'].value)
        self.assertTrue(book.active.sheet_view.tabSelected)
        self.assertIn('A1:D1',str(book.active.merged_cells))
        self.assertEqual(book.active['A7'].value,'=영향 범위 보완')
        self.assertEqual(book.active['A7'].data_type,'s')
        self.assertEqual(book['처리 내역']['A5'].value,f'IT-{own:04}')
        filtered=self.lead.get('/api/'+path+'/xlsx?issue=printer')
        w=load_workbook(io.BytesIO(filtered.content))
        self.assertEqual(w.active['A7'].value,'=영향 범위 보완')
        self.assertEqual(w['처리 내역'].auto_filter.ref,'A4:G4')
        self.check_report_filter(w)
        self.assertIn('조건에 맞는 티켓이 없습니다',w['처리 내역']['A6'].value)
        self.req(self.agent,path+'/edit',payload,409)
        other_id=self.req(self.agent,'reports',{**payload,'template':'recurring','ticket_ids':[],
            'answers':{'pattern':'같은 오류 반복','proposal':'교체 제안','decision':'승인'}})['id']
        other_export=self.agent.get(f'/api/report/{other_id}/xlsx')
        other_book=load_workbook(io.BytesIO(other_export.content))
        self.assertEqual(other_book.active['A1'].value,'ITOC  /  반복 이슈 개선 제안')
        self.assertEqual(other_book.active['A13'].value,'교체 제안')
        self.assertTrue(any(str(row[0]).endswith('관련 티켓 · 0건') for row in other_book.active.values))
        self.assertIn('선택한 관련 티켓이 없습니다',other_book['처리 내역']['A6'].value)
    def test_report_filters_before_excel_download(self):
        db_path=Path(self.tmp.name)/'test.sqlite'
        a=self.new().json()['id']; b=self.new().json()['id']; c=self.new().json()['id']
        with sqlite3.connect(db_path) as db:
            items=[(a,'min','박민준','network','2037-05-01','2037-05-02'),
                   (b,'ji','김지우','printer','2037-05-03','2037-05-04'),
                   (c,'min','박민준','printer','2037-05-01','2037-05-04')]
            for tid,who,worker,issue,created,done in items:
                db.execute("UPDATE tickets SET issue=?,created=?,done_at=?,by_done=?,assignee=?,assignee_name=?,solution='조치',state='done' WHERE id=?",
                    (issue,created+'T23:50:00+09:00',done+'T00:10:00+09:00',who,who,worker,tid))
        report=self.req(self.lead,'reports',{'title':'필터 테스트','from':'2037-05-01','to':'2037-05-04'})
        path='report/'+str(report['id'])
        opts=self.req(self.lead,path+'/xlsx-options')
        self.assertEqual({x['value'] for x in opts['issues']},{'network','printer'})
        self.req(self.agent,path+'/xlsx-options',status=404)
        self.req(self.e,path+'/xlsx-options',status=403)
        workers={x['label']:x['value'] for x in opts['workers']}
        cases=[({},[a,b,c]),({'issue':'printer'},[b,c]),({'worker':workers['박민준']},[a,c]),
               ({'request_to':'2037-05-01'},[a,c]),({'done_from':'2037-05-04'},[b,c]),
               ({'issue':'printer','worker':workers['박민준'],'request_to':'2037-05-01','done_from':'2037-05-04'},[c]),
               ({'issue':'network','done_from':'2037-05-04'},[])]
        for args,expected in cases:
            r=self.lead.get('/api/'+path+'/xlsx',params=args);self.assertEqual(r.status_code,200)
            self.assertIn('-v1416.xlsx',r.headers['Content-Disposition'])
            book=load_workbook(io.BytesIO(r.content)); sh=book['처리 내역']
            self.check_report_filter(book)
            self.assertEqual([row[0] for row in list(sh.values)[4:]],[f'IT-{n:04}' for n in expected])
        for args in ({'done_from':'2037-05-02','done_to':'2037-05-01'},{'request_to':'2037-02-30'},{'worker':'-1'}):
            self.assertEqual(self.lead.get('/api/'+path+'/xlsx',params=args).status_code,400)
    def check_report_filter(self,book):
        detail=book['처리 내역']
        self.assertNotIn('필터 조회',book.sheetnames)
        self.assertEqual(list(detail.values)[3],('요청 번호','이슈 유형','담당자','요청 제목','조치 내용','요청 일시','처리 일시'))
        records=[row for row in list(detail.values)[4:] if isinstance(row[0],str) and row[0].startswith('IT-')]
        self.assertEqual(detail.auto_filter.ref,f'A4:G{len(records)+4}')
        self.assertEqual(detail.auto_filter.filterColumn,[])
        self.assertEqual(detail.data_validations.count,0)
        self.assertNotIn('필터 데이터',book.sheetnames)
    def test_lead_team_completion_report(self):
        lo,hi='2037-04-01','2037-04-02'
        a,b,early,open_ticket=[self.new().json()['id'] for _ in range(4)]
        db_path=Path(self.tmp.name)/'test.sqlite'
        with sqlite3.connect(db_path) as db:
            for tid,who,worker,stamp,state in [
                (a,'min','박민준',lo+'T00:00:00+09:00','done'),
                (b,'ji','김지우',hi+'T23:59:59+09:00','closed'),
                (early,'ji','김지우','2037-03-31T23:59:59+09:00','closed'),
            ]:
                db.execute("UPDATE tickets SET state=?,done_at=?,by_done=?,assignee=?,assignee_name=?,solution='조치 기록' WHERE id=?",
                           (state,stamp,who,who,worker,tid))
        self.assertEqual(set(self.req(self.lead,'report-templates')),{'incident','recurring','team_summary'})
        self.assertNotIn('team_summary',self.req(self.agent,'report-templates'))
        payload={'title':'4월 팀 전체 내역','from':lo,'to':hi,'template':'team_summary','memo':'업무 요약'}
        self.req(self.agent,'reports',payload,403)
        self.req(self.agent,'reports',{**payload,'template':'legacy'},403)
        self.req(self.agent,'reports',{k:v for k,v in payload.items() if k!='template'},403)
        self.req(self.e,'reports',payload,403)
        self.req(self.lead,'reports',{**payload,'from':hi,'to':lo},400)
        rid=self.req(self.lead,'reports',payload)['id']
        path=f'report/{rid}'
        report=self.req(self.lead,path)
        self.assertEqual(report['state'],'final')
        self.assertEqual([row['id'] for row in report['tickets']],[a,b])
        self.req(self.agent,path,status=404)
        self.assertEqual(self.agent.get('/api/'+path+'/xlsx').status_code,404)
        self.assertFalse(self.req(self.agent,'reports'))
        with sqlite3.connect(db_path) as db:
            db.execute("UPDATE tickets SET done_at=?,solution='나중 조치' WHERE id=?",(hi+'T12:00:00+09:00',open_ticket))
            db.execute("UPDATE tickets SET solution='바뀐 조치' WHERE id=?",(a,))
        res=self.lead.get('/api/'+path+'/xlsx')
        self.assertIn('attachment',res.headers['content-disposition'])
        book=load_workbook(io.BytesIO(res.content))
        self.assertEqual(book.sheetnames,['처리 내역','실적 요약'])
        self.check_report_filter(book)
        self.assertEqual(book.active.title,'처리 내역')
        self.assertEqual({book.active[f'{col}{row}'].number_format for row in (5,6) for col in ('F','G')},{'yy-mm-dd'})
        self.assertIn('2건 · 처리 완료일 기준',book['실적 요약']['A7'].value)
        self.assertIn('박민준  ·  1건',book['실적 요약']['A10'].value)
        self.assertIn('김지우  ·  1건',book['실적 요약']['A10'].value)
        self.assertEqual(book['실적 요약']['A16'].value,'업무 요약')
        self.assertEqual(book['처리 내역']['A3'].value,'업무 요약')
        self.assertEqual([(row[0],row[2],row[4]) for row in list(book['처리 내역'].values)[4:]],
                         [(f'IT-{a:04}','박민준','조치 기록'),(f'IT-{b:04}','김지우','조치 기록')])
        empty=self.req(self.lead,'reports',{**payload,'from':'2037-04-03','to':'2037-04-03'})['id']
        res=self.lead.get(f'/api/report/{empty}/xlsx')
        self.assertIn('처리 완료된 티켓이 없습니다',load_workbook(io.BytesIO(res.content)).active['A6'].value)
        # Historical individual records remain readable by their original author.
        with sqlite3.connect(db_path) as db:
            db.execute("INSERT INTO reports(title,from_day,to_day,author,memo,state,snapshot,updated) VALUES(?,?,?,'min','','final','[]',?)",
                       ('기존 완료 내역',lo,hi,hi))
        self.assertEqual(self.req(self.agent,'reports')[0]['template'],'legacy')
    def test_auto_close_per_ticket_and_restart(self):
        with sqlite3.connect(Path(self.tmp.name)/'test.sqlite') as c:
            c.execute("UPDATE tickets SET state='closed',closed_at=done_at,closed_by='requester' WHERE state='done'")
        first_key='ticket/'+str(self.new().json()['id'])
        second_key='ticket/'+str(self.new().json()['id'])
        returned_key='ticket/'+str(self.new().json()['id'])
        for key,clock in [(first_key,'2037-01-05T10:00:00+09:00'),(second_key,'2037-01-05T10:10:00+09:00'),(returned_key,'2037-01-05T10:00:00+09:00')]:
            self.req(self.agent,key+'/change',{'action':'claim'})
            self.req(self.agent,key+'/change',{'action':'start'})
            with patch('app.now',return_value=clock):
                self.req(self.agent,key+'/change',{'action':'done','body':'처리 기록'})
        self.req(self.e,returned_key+'/change',{'action':'return','body':'추가 확인 필요'})
        self.assertEqual(self.req(self.e,first_key)['auto_close_at'],'2037-01-05T11:00:00+09:00')
        with patch('app.now',return_value='2037-01-05T10:59:59+09:00'):
            self.app.auto_close_due()
        self.assertEqual(self.req(self.e,first_key)['state'],'done')
        with patch('app.now',return_value='2037-01-05T11:00:00+09:00'):
            self.app.auto_close_due()
            self.app.auto_close_due()
        first=self.req(self.e,first_key)
        self.assertEqual((first['state'],first['closed_by'],first['done_at'],first['closed_at']),
                         ('closed','auto','2037-01-05T10:00:00+09:00','2037-01-05T11:00:00+09:00'))
        self.assertEqual(sum('자동 종결' in p['body'] for p in first['posts']),1)
        self.assertEqual(self.req(self.e,second_key)['state'],'done')
        self.assertEqual(self.req(self.e,returned_key)['state'],'active')
        info=self.req(self.lead,'metrics?from=2037-01-05&to=2037-01-05')
        self.assertEqual((info['completed'],info['closed'],info['auto_closed']),(2,1,1))
        # The startup sweep also catches tickets already overdue on restart.
        with patch('app.now',return_value='2037-01-05T11:11:00+09:00'):
            with TestClient(create_app(Path(self.tmp.name)/'test.sqlite',demo=True).asgi):
                self.assertEqual(self.req(self.e,second_key)['closed_by'],'auto')
    def test_auto_close_background_lifespan(self):
        import time
        t=self.new().json(); key='ticket/'+str(t['id'])
        self.req(self.agent,key+'/change',{'action':'claim'})
        self.req(self.agent,key+'/change',{'action':'start'})
        stamp=['2037-05-04T16:00:00+09:00']
        with patch('app.now',side_effect=lambda:stamp[0]),patch('app.AUTO_CLOSE_CHECK_SECONDS',.025):
            self.req(self.agent,key+'/change',{'action':'done','body':'처리 기록'})
            with TestClient(self.app.asgi):
                self.assertEqual(self.req(self.e,key)['state'],'done')
                stamp[0]='2037-05-04T17:00:00+09:00'
                for _ in range(40):
                    if self.req(self.e,key).get('closed_by')=='auto': break
                    time.sleep(.015)
                else: self.fail('background sweep did not close the due ticket')
    def test_assignment_load_and_ticket_snapshots(self):
        first=self.new().json()
        second=self.e.post('/api/tickets',headers=H,files={
            'name':(None,'다른 신청자'),'dept':(None,'다른 부서'),'body':(None,'동일 IP 새 요청')}).json()
        first_key='ticket/'+str(first['id'])
        second_key='ticket/'+str(second['id'])
        self.req(self.lead,first_key+'/change',{'action':'assign','assignee':'min'})
        self.req(self.agent,first_key+'/change',{'action':'start'})
        self.req(self.other,second_key+'/change',{'action':'claim'})
        self.req(self.other,second_key+'/change',{'action':'start'})
        self.req(self.other,second_key+'/change',{'action':'done','body':'완료 확인'})
        topic='assignment-load?assignee='
        a=self.req(self.lead,topic+'min')
        b=self.req(self.lead,topic+'ji')
        self.assertTrue(any(x['id']==first['id'] and x['state']=='active' for x in a['work']))
        self.assertNotIn(second['id'],[x['id'] for x in b['work']])
        self.assertGreaterEqual(a['active'],1)
        self.req(self.lead,first_key+'/change',{'action':'assign','assignee':'ji'},status=409)
        self.req(self.agent,first_key+'/change',{'action':'wait'})
        self.assertGreaterEqual(self.req(self.lead,topic+'min')['waiting'],1)
        self.assertGreaterEqual(b['completed'],1)
        self.req(self.e,topic+'min',status=403)
        self.req(self.agent,topic+'min',status=403)
        self.req(self.lead,topic+'missing',status=404)
        with sqlite3.connect(Path(self.tmp.name)/'test.sqlite') as c:
            c.execute("UPDATE staff SET name='이름 변경 테스트' WHERE id='min'")
        original=self.req(self.lead,first_key,view='staff')
        newer=self.req(self.lead,second_key,view='staff')
        self.assertEqual(original['ip'],newer['ip'])
        self.assertEqual((original['name'],original['dept'],original['assignee_name']),('가상 신청자','가상 부서','박민준'))
        self.assertEqual(newer['name'],'다른 신청자')
        self.req(self.lead,first_key+'/change',{'action':'assign','assignee':'ji'})
        reassigned=self.req(self.lead,first_key,view='staff')
        self.assertEqual((reassigned['name'],reassigned['assignee_name']),('가상 신청자','김지우'))
        self.assertIn(first['id'],[x['id'] for x in self.req(self.lead,topic+'ji')['work']])
    def test_private_feedback_history_and_sender_only_removal(self):
        tid=self.new().json()['id']
        path=f'ticket/{tid}'
        self.req(self.agent,path+'/change',{'action':'claim'})
        waiting=self.req(self.lead,'assignment-load?assignee=min')
        self.assertGreaterEqual(waiting['waiting'],1)
        self.req(self.agent,path+'/change',{'action':'start'})
        self.req(self.agent,path+'/post',{'view':'staff','body':'공개 메시지'})
        self.req(self.agent,path+'/post',{'view':'staff','note':True,'body':'개인 내부 메모'})
        posts=self.req(self.agent,path,view='staff')['posts']
        for key in ('공개 메시지','개인 내부 메모'):
            p=next(p for p in posts if p['body']==key)['id']
            self.req(self.lead,path+'/remove-post',{'post_id':p},status=403)
            self.req(self.e,path+'/remove-post',{'post_id':p},status=404)
            self.req(self.agent,path+'/remove-post',{'post_id':p})
            self.req(self.agent,path+'/remove-post',{'post_id':p})
            removed=next(x for x in self.req(self.agent,path,view='staff')['posts'] if x['id']==p)
            self.assertEqual(removed['body'],'')
            self.assertTrue(removed['deleted_at'])
            self.assertNotIn(p,[x['id'] for x in self.req(self.e,path)['posts']])
        self.req(self.agent,path+'/feedback',{'action':'request','body':'모니터 점검'})
        fid=self.req(self.other,path,view='staff')['feedback']['id']
        self.req(self.other,path+'/feedback',{'action':'reply','feedback_id':fid+1,'body':'잘못된 요청'},status=409)
        self.req(self.other,path+'/feedback',{'action':'reply','feedback_id':fid,'body':'=1+1'})
        self.req(self.agent,path+'/change',{'action':'done','body':'조치 완료'})
        self.assertIsNone(self.req(self.agent,path,view='staff')['feedback'])
        self.req(self.e,'feedback-history',status=403)
        record=next(x for x in self.req(self.agent,'feedback-history') if x['tid']==tid)
        self.assertEqual((record['uid'],record['body']),('ji','=1+1'))
        self.assertFalse(any(x['side'].startswith('feedback') for x in self.req(self.e,path)['posts']))
        today=datetime.now(KST).date().isoformat()
        dates=f'?from={today}&to={today}'
        m=self.req(self.other,'metrics'+dates)
        member=next(x for x in m['team'] if x['id']=='ji')
        self.assertTrue(any(t['id']==tid and t['feedback_count']==1 for t in member['tickets']))
        book=load_workbook(io.BytesIO(self.agent.get('/api/metrics/export'+dates).content))
        result=[row for row in book['피드백 상세'].iter_rows(min_row=2) if row[2].value==f'IT-{tid:04}'][0]
        self.assertEqual((result[4].value,result[4].data_type),('=1+1','s'))
    def test_kst_periods_and_matching_excel(self):
        t=self.new().json()
        with sqlite3.connect(Path(self.tmp.name)/'test.sqlite') as c:
            c.execute("UPDATE tickets SET created=?,done_at=?,closed_at=?,state='closed',by_done='min' WHERE id=?",
                      ('2035-12-30T04:00:00+09:00','2035-12-31T22:00:00+09:00','2036-01-01T01:00:00+09:00',t['id']))
        cases=[
            ('day','2035-12-31','2035-12-31','2035-12-31',1,0),
            ('week','2036-01-01','2035-12-31','2036-01-06',1,1),
            ('month','2036-01-01','2036-01-01','2036-01-31',0,1),
            ('year','2036-10-01','2036-01-01','2036-12-31',0,1),
        ]
        for period,anchor,first,last,done,closed in cases:
            suffix='?period='+period+'&date='+anchor
            info=self.req(self.lead,'metrics'+suffix)
            self.assertEqual((info['from_day'],info['to_day'],info['completed'],info['closed']),(first,last,done,closed))
            r=self.lead.get('/api/metrics/export'+suffix)
            self.assertEqual(r.status_code,200,r.text[:150])
            book=load_workbook(io.BytesIO(r.content))
            self.assertEqual(book.sheetnames,['팀 실적','업무 처리 상세','피드백 상세'])
            self.assertEqual(book['업무 처리 상세']['A4'].value,'담당자')
            self.assertTrue(book['업무 처리 상세'].auto_filter.ref.startswith('A4:D'))
            ws=book.active
            self.assertEqual((ws['D3'].value,ws['F3'].value),(done,closed))
            self.assertEqual(ws['A2'].value,first+' ~ '+last+' (KST)')
        for first,last,done,closed in [
            ('2035-12-31','2036-01-01',1,1),
            ('2035-12-31','2035-12-31',1,0),
            ('2036-01-01','2036-01-01',0,1),
        ]:
            suffix='?from='+first+'&to='+last
            info=self.req(self.lead,'metrics'+suffix)
            self.assertEqual((info['period'],info['from_day'],info['to_day'],info['completed'],info['closed']),
                             ('range',first,last,done,closed))
            r=self.lead.get('/api/metrics/export'+suffix)
            self.assertEqual(r.status_code,200)
            book=load_workbook(io.BytesIO(r.content))
            self.assertEqual(book.sheetnames,['팀 실적','업무 처리 상세','피드백 상세'])
            self.assertEqual(book.active['A2'].value,first+' ~ '+last+' (KST)')
            self.assertEqual((book.active['D3'].value,book.active['F3'].value),(done,closed))
            self.assertEqual(book['업무 처리 상세'].max_row,4+done)
        for suffix in ('?from=2036-01-02&to=2036-01-01','?from=2036-01-02','?from=2036-02-30&to=2036-03-01'):
            self.req(self.lead,'metrics'+suffix,status=400)
            self.assertEqual(self.lead.get('/api/metrics/export'+suffix).status_code,400)
        self.req(self.lead,'metrics?period=no',status=400)
        self.req(self.lead,'metrics?period=week&date=2036-02-31',status=400)
        self.req(self.e,'metrics',status=403)
        self.assertEqual(self.e.get('/api/metrics/export').status_code,403)
    def test_issue_and_work_detail(self):
        with patch('app.now',return_value='2037-01-02T08:00:00+09:00'):
            t=self.new().json()
        path='ticket/'+str(t['id'])
        with patch('app.now',return_value='2037-01-02T08:15:00+09:00'):
            self.req(self.agent,path+'/change',{'action':'claim'})
        with patch('app.now',return_value='2037-01-02T08:30:00+09:00'):
            self.req(self.lead,path+'/change',{'action':'assign','assignee':'ji'})
        self.req(self.agent,path+'/issue',{'issue':'device'},403)
        self.req(self.e,path+'/issue',{'issue':'device'},404)
        self.req(self.other,path+'/issue',{'issue':'unknown'},400)
        self.req(self.other,path+'/issue',{'issue':'device'})
        detail=self.req(self.lead,path,view='staff')
        self.assertEqual(detail['issue_label'],'PC·장비')
        self.assertEqual(detail['assigned_at'],'2037-01-02T08:30:00+09:00')
        self.assertNotIn('issue',self.req(self.e,path))
        counts=self.req(self.lead,'metrics?period=day&date=2037-01-02')
        self.assertEqual(counts['issues'],[{'issue':'device','n':1,'label':'PC·장비'}])
        with patch('app.now',return_value='2037-01-02T09:00:00+09:00'):
            self.req(self.other,path+'/change',{'action':'start'})
            self.req(self.other,path+'/change',{'action':'done','body':'=모델 변경 안내'})
        url='/api/metrics/work-detail?period=day&date=2037-01-02'
        r=self.lead.get(url)
        self.assertEqual(r.status_code,200)
        sheet=load_workbook(io.BytesIO(r.content)).active
        self.assertEqual([sheet.cell(4,i).value for i in range(1,7)],['담당자','요청 일시','배정 일시','업무 처리 시간','요청 내용','처리 내용'])
        self.assertEqual(sheet['A5'].value,'김지우')
        self.assertEqual(sheet['B5'].value.hour,8)
        self.assertEqual(sheet['C5'].value.minute,30)
        self.assertEqual(sheet['D5'].value.total_seconds(),1800)
        self.assertIn('모니터 연결',sheet['E5'].value)
        self.assertEqual(sheet['F5'].data_type,'s')
        self.assertEqual(sheet['F5'].value,'=모델 변경 안내')
        self.assertEqual(self.e.get(url).status_code,403)
        self.req(self.e,path+'/change',{'action':'return','body':'추가 확인'})
        r=self.lead.get(url)
        self.assertIsNone(load_workbook(io.BytesIO(r.content)).active['A5'].value)
    def test_demo_three_floors_and_private_events(self):
        items=self.req(self.agent,'seats')
        self.assertEqual({x['floor'] for x in items},{'1층','2층','3층'})
        for floor in ('1층','2층','3층'):
            self.assertEqual(len({x['dept'] for x in items if x['floor']==floor}),3)
        self.assertEqual(self.e.get('/api/events?view=staff').status_code,403)
        self.new()
        self.assertEqual(self.e.get('/api/events?view=staff').status_code,403)
    def test_versioned_screen_cannot_reuse_old_urls(self):
        for path in ('/?v=142','/staff?v=142'):
            page=self.e.get(path)
            self.assertEqual(page.status_code,200)
            self.assertIn('1.4.30',page.text)
            self.assertIn('src="/ui/app.v1-4-30.js"',page.text)
            self.assertIn('href="/ui/style.v1-4-30.css"',page.text)
            self.assertNotIn('src="/ui/app.js"',page.text)
            self.assertIn('no-store',page.headers['cache-control'])
        script=self.e.get('/ui/app.v1-4-30.js')
        self.assertEqual(script.status_code,200)
        self.assertIn("const BUILD='1.4.30'",script.text)
        self.assertIn('IT 지원 요청',script.text)
        self.assertEqual(script.headers['cache-control'],'public, max-age=31536000, immutable')
        self.assertEqual(script.headers['vary'],'Accept-Encoding')
        self.assertEqual(script.headers['content-encoding'],'gzip')
        self.assertEqual(self.e.get('/ui/app.v1-4-30.js',headers={'Accept-Encoding':'gzip;q=0, *;q=1'}).headers.get('content-encoding'),None)
        self.assertEqual(self.e.get('/ui/app.js').headers['cache-control'],'no-store')
        self.assertEqual(self.e.get('/ui/app.v1-4-29.js').headers['cache-control'],'no-store')
        css=self.e.get('/ui/style.v1-4-30.css')
        self.assertEqual(css.status_code,200)
        self.assertIn('.floating-photo',css.text)
        self.assertEqual(self.req(self.e,'me')['build'],'1.4.30')
    def test_staff_incremental_chat_is_scoped_and_ordered(self):
        t=self.new().json()
        path='ticket/'+str(t['id'])
        self.req(self.agent,path+'/change',{'action':'claim'})
        self.req(self.e,path+'/post',{'view':'guest','body':'직원 메시지'})
        detail=self.req(self.agent,path,view='staff')
        latest=detail['posts'][-1]['id']
        url='staff-chat/'+str(t['id'])+'/new?after='+str(latest)
        self.assertEqual(self.req(self.agent,url),[])
        self.req(self.e,url,status=404)
        self.req(self.agent,path+'/post',{'view':'staff','body':'담당자 회신'})
        self.req(self.agent,path+'/post',{'view':'staff','body':'내부 메모','note':True})
        posts=self.req(self.agent,url)
        self.assertEqual([x['side'] for x in posts],['agent','note'])
        self.assertTrue(latest<posts[0]['id']<posts[1]['id'])
        self.assertEqual(self.e.get('/api/staff-chat/'+str(t['id'])+'/events').status_code,403)
    def test_staff_chat_unread_only_counts_requester_and_is_not_the_bell(self):
        t=self.new().json()['id']
        path=f'ticket/{t}'
        read=f'staff-chat/{t}/read'
        self.req(self.agent,path+'/change',{'action':'claim'})
        self.req(self.e,path+'/post',{'view':'guest','body':'새 메시지 하나'})
        first=self.req(self.agent,path,view='staff')['posts'][-1]['id']
        self.req(self.e,path+'/post',{'view':'guest','body':'새 메시지 둘'})
        second=self.req(self.agent,path,view='staff')['posts'][-1]['id']
        self.req(self.agent,path+'/post',{'view':'staff','body':'내부 메모','note':True})
        internal=self.req(self.agent,path,view='staff')['posts'][-1]['id']
        self.assertEqual(self.req(self.agent,path,view='staff')['unread'],2)
        self.assertEqual(self.req(self.other,path,view='staff')['unread'],0)
        self.assertNotIn('chat_read',self.req(self.e,path,view='guest'))
        self.req(self.e,read,{'through':second},status=404)
        self.req(self.other,read,{'through':second},status=403)
        self.req(self.agent,read,{'through':internal},status=404)
        newest=self.req(self.agent,'notifications')['items'][0]['id']
        self.req(self.agent,'notifications/read',{'through':newest})
        self.assertEqual(self.req(self.agent,path,view='staff')['unread'],2)
        self.assertEqual(self.req(self.agent,read,{'through':first})['chat_read'],first)
        self.assertEqual(next(x for x in self.req(self.agent,'tickets',view='staff') if x['id']==t)['unread'],1)
        self.req(self.agent,read,{'through':second})
        self.assertEqual(self.req(self.agent,read,{'through':first})['chat_read'],second)
        self.assertEqual(self.req(self.agent,path,view='staff')['unread'],0)
        self.req(self.e,path+'/post',{'view':'guest','body':'읽은 뒤 새 메시지'})
        self.assertEqual(self.req(self.agent,path,view='staff')['unread'],1)
    def test_entry_and_invalid_input(self):
        self.assertIn('ITOC',self.e.get('/').text)
        self.assertIn('addEventListener', self.e.get('/ui/app.js').text)
        r=self.e.post('/api/tickets',files={'body':(None,'1')},headers={'Origin':'http://elsewhere','X-ITOC':'1'})
        self.assertEqual(r.status_code,403)
        self.assertEqual(self.e.post('/api/tickets',headers=H,files={'body':(None,'1'),'name':(None,'테스트'),'dept':(None,'부서'),'files':('pic.svg',b'<svg/>','image/svg+xml')}).status_code,400)
        self.assertEqual(self.e.post('/api/login',headers=H,json={'id':'lead','password':'wrong'}).status_code,401)
        self.assertEqual(self.lead.post('/api/logout',headers=H,json={}).status_code,200)
        self.req(self.lead,'tickets',view='staff',status=403)
if __name__=='__main__': unittest.main()
