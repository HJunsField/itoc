from platform_api import App, request, session, jsonify, send_file, abort, generate_password_hash, check_password_hash
from fastapi import HTTPException, Query, Request as StreamRequest
from starlette.responses import JSONResponse, StreamingResponse
from starlette.concurrency import run_in_threadpool
import asyncio, re, logging, unicodedata, struct, zlib, threading
from urllib.parse import quote
from collections import Counter
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from datetime import date, datetime, timedelta, timezone
import sqlite3, secrets, hashlib, hmac, os, io, json, time, ipaddress, sys

ROOT=Path(__file__).resolve().parent
KST=timezone(timedelta(hours=9))
AUTO_CLOSE_AFTER=timedelta(hours=1)
AUTO_CLOSE_CHECK_SECONDS=5
LOG=logging.getLogger('itoc')
BUILD='1.4.30'
DEMO_STAFF=(('lead','이서윤','lead'),('min','박민준','agent'),('ji','김지우','agent'))
STATES=dict(new='미배정',assigned='배정',active='처리 중',waiting='대기',done='확인 대기',closed='종결')
ISSUES={
    'network':'네트워크·인터넷','account':'계정·로그인','permission':'권한·접근','device':'PC·장비',
    'printer':'프린터·스캔','software':'프로그램·업데이트','server':'서버·공유 폴더','other':'기타'
}
REPORT_TEMPLATES={
    'incident':dict(title='장애 대응 보고',description='어디까지 영향이 있었고, 어떻게 복구했는지 남깁니다.',fields=[
        dict(key='impact',label='장애 현상과 영향 범위',required=True),
        dict(key='cause',label='원인과 확인 근거',required=False),
        dict(key='recovery',label='조치 내용과 복구 확인',required=True),
        dict(key='followup',label='재발 방지와 후속 조치',required=False)]),
    'recurring':dict(title='반복 이슈 개선 제안',description='반복 사례를 정리하고 필요한 개선 결정을 요청합니다.',fields=[
        dict(key='pattern',label='반복되는 현상과 영향',required=True),
        dict(key='evidence',label='반복 사례와 공통점',required=False),
        dict(key='proposal',label='개선안과 기대 효과',required=True),
        dict(key='decision',label='팀장에게 필요한 결정',required=False)]),
}
TEAM_REPORT=dict(title='전체 실적 보고서', description='선택한 기간에 팀 전체가 처리 완료한 티켓을 자동으로 담습니다. 팀장 전용 양식입니다.', fields=[])
def now(): return datetime.now(KST).isoformat(timespec='seconds')
def digest(v): return hashlib.sha256(v.encode()).hexdigest()
def token(): return secrets.token_urlsafe(24)

class ClosingConnection(sqlite3.Connection):
    def __exit__(self,*args):
        try: return super().__exit__(*args)
        finally: self.close()

def create_app(dbfile=None, demo=False):
    dbfile=Path(dbfile or os.environ.get('ITOC_DB', ROOT/'data'/'itoc.sqlite3'))
    dbfile.parent.mkdir(parents=True,exist_ok=True)
    def db():
        c=sqlite3.connect(dbfile,timeout=10,factory=ClosingConnection)
        c.row_factory=sqlite3.Row
        c.execute('PRAGMA foreign_keys=ON')
        return c
    def rows(c,q,*p): return [dict(r) for r in c.execute(q,p).fetchall()]
    def one(c,q,*p):
        r=c.execute(q,p).fetchone()
        return dict(r) if r else None
    # Watch SQLite commits once per application process instead of opening
    # a new connection and querying per client when the DB is unchanged.
    # Each subscriber still has its own SID, cursor and authorization query.
    # data_version also sees writes by another process. If the watch cannot
    # run (missing lifespan/SQLite error), original periodic reads recover.
    class ChangeSignal:
        def __init__(self):
            self.generation=0
            self.ready=False
            self.active=0
            self.event=asyncio.Event()
            self.activity=asyncio.Event()
            self.conn=None
            self.lock=threading.Lock()
        def subscribe(self):
            self.active+=1
            self.activity.set()
        def unsubscribe(self):
            self.active-=1
        def sample(self):
            with self.lock:
                if self.conn is None:
                    self.conn=sqlite3.connect(dbfile,timeout=0.05,check_same_thread=False)
                    self.conn.execute('PRAGMA query_only=ON')
                return self.conn.execute('PRAGMA data_version').fetchone()[0]
        def close(self):
            with self.lock:
                if self.conn is not None:
                    self.conn.close()
                    self.conn=None
        def signal(self):
            self.generation+=1
            self.event.set()
            self.event=asyncio.Event()
        async def wait(self,marker,interval):
            if not self.ready:
                await asyncio.sleep(interval)
            elif marker==self.generation:
                try: await asyncio.wait_for(self.event.wait(),timeout=interval)
                except asyncio.TimeoutError: pass
        async def monitor(self):
            previous=None
            try:
                while True:
                    if not self.active:
                        if self.ready or self.conn is not None:
                            self.ready=False
                            previous=None
                            await run_in_threadpool(self.close)
                        # No periodic wakeups or DB reads with no SSE clients.
                        self.activity.clear()
                        if not self.active: await self.activity.wait()
                        continue
                    else:
                        try:
                            value=await run_in_threadpool(self.sample)
                            if not self.ready or value!=previous:
                                self.ready=True
                                self.signal()
                            previous=value
                        except sqlite3.Error:
                            if self.ready:
                                LOG.warning('SQLite event watch unavailable; reverting to request polling',exc_info=True)
                                self.ready=False
                                self.signal()
                            previous=None
                            await run_in_threadpool(self.close)
                    await asyncio.sleep(0.14)
            finally:
                self.ready=False
                self.signal()
                await run_in_threadpool(self.close)
    changes=ChangeSignal()
    @asynccontextmanager
    async def lifespan(_):
        await run_in_threadpool(auto_close_due)
        async def worker():
            while True:
                await asyncio.sleep(AUTO_CLOSE_CHECK_SECONDS)
                try: await run_in_threadpool(auto_close_due)
                except Exception: LOG.exception('Automatic ticket closure failed; will retry')
        task=asyncio.create_task(worker())
        changes.activity=asyncio.Event()
        watcher=asyncio.create_task(changes.monitor())
        try: yield
        finally:
            watcher.cancel()
            task.cancel()
            with suppress(asyncio.CancelledError): await watcher
            with suppress(asyncio.CancelledError): await task
    app=App(__name__,static_folder='web',static_url_path='/ui',lifespan=lifespan)
    app.config.update(MAX_CONTENT_LENGTH=11*1024*1024,SESSION_COOKIE_HTTPONLY=True,
                      SESSION_COOKIE_SAMESITE='Strict',SESSION_COOKIE_SECURE=os.environ.get('ITOC_HTTPS')=='1',
                      SESSION_COOKIE_NAME='itoc_session',PERMANENT_SESSION_LIFETIME=timedelta(days=7),
                      SESSION_REFRESH_EACH_REQUEST=False)
    with db() as c:
        c.execute('PRAGMA journal_mode=WAL')
        c.executescript("""
          CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,v TEXT);
          CREATE TABLE IF NOT EXISTS staff(id TEXT PRIMARY KEY,name TEXT,role TEXT,pw TEXT);
          CREATE TABLE IF NOT EXISTS staff_photos(uid TEXT PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,
           photo BLOB NOT NULL, revision TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS seats(id INTEGER PRIMARY KEY, ip TEXT UNIQUE, asset TEXT, name TEXT, dept TEXT,
           building TEXT,floor TEXT,zone TEXT,seat TEXT);
          CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, codehash TEXT,title TEXT,body TEXT,
           name TEXT,dept TEXT,phone TEXT,state TEXT DEFAULT 'new',assignee TEXT REFERENCES staff(id),
           created TEXT,updated TEXT,done_at TEXT,closed_at TEXT,by_done TEXT,solution TEXT,place TEXT,ip TEXT);
          CREATE TABLE IF NOT EXISTS grants(sid TEXT,tid INTEGER REFERENCES tickets(id),PRIMARY KEY(sid,tid));
          CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,expires INTEGER NOT NULL,actor TEXT REFERENCES staff(id));
          CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY,tid INTEGER REFERENCES tickets(id),side TEXT,author TEXT,
           body TEXT,created TEXT);
          CREATE TABLE IF NOT EXISTS seen(sid TEXT,tid INTEGER,last INTEGER,PRIMARY KEY(sid,tid));
          CREATE TABLE IF NOT EXISTS staff_chat_reads(
           uid TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
           tid INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
           last INTEGER NOT NULL,PRIMARY KEY(uid,tid));
          CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY,tid INTEGER REFERENCES tickets(id),name TEXT,mime TEXT,data BLOB);
          CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,title TEXT,from_day TEXT,to_day TEXT,author TEXT,
           memo TEXT,state TEXT,snapshot TEXT,updated TEXT,review TEXT);
          CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,n INTEGER,until INTEGER);
          CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY,tid INTEGER NOT NULL REFERENCES tickets(id),
           requester TEXT NOT NULL REFERENCES staff(id),question TEXT NOT NULL,created TEXT NOT NULL,closed TEXT);
          CREATE UNIQUE INDEX IF NOT EXISTS feedback_one_open ON feedback(tid) WHERE closed IS NULL;
          CREATE TABLE IF NOT EXISTS operations(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,
           ref INTEGER NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,created TEXT NOT NULL);
          CREATE INDEX IF NOT EXISTS operations_ref ON operations(kind,ref,id);
          CREATE INDEX IF NOT EXISTS posts_tid_side ON posts(tid,side,id);
          CREATE TABLE IF NOT EXISTS staff_notifications(
            id INTEGER PRIMARY KEY AUTOINCREMENT, recipient TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
            tid INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, kind TEXT NOT NULL, created TEXT NOT NULL,
            seen INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0,1)));
          CREATE INDEX IF NOT EXISTS notifications_recipient_id ON staff_notifications(recipient,id);
          CREATE INDEX IF NOT EXISTS notifications_unread ON staff_notifications(recipient,id) WHERE seen=0;
        """)
        c.execute('BEGIN IMMEDIATE')
        if 'real_name' not in {row['name'] for row in c.execute('PRAGMA table_info(staff)')}:
            # Old releases replaced the only name field. Do not infer a person's legal name from a nickname.
            c.execute('ALTER TABLE staff ADD COLUMN real_name TEXT')
            if demo and one(c,"SELECT v FROM config WHERE k='seed'"):
                for uid,name,role in DEMO_STAFF:
                    c.execute('UPDATE staff SET real_name=? WHERE id=? AND role=?',(name,uid,role))
        if 'author_uid' not in {row['name'] for row in c.execute('PRAGMA table_info(posts)')}:
            c.execute('ALTER TABLE posts ADD COLUMN author_uid TEXT REFERENCES staff(id) ON DELETE SET NULL')
        if 'deleted_at' not in {row['name'] for row in c.execute('PRAGMA table_info(posts)')}:
            c.execute('ALTER TABLE posts ADD COLUMN deleted_at TEXT')
        cols={row['name'] for row in c.execute('PRAGMA table_info(tickets)')}
        if 'issue' not in cols:
            c.execute('ALTER TABLE tickets ADD COLUMN issue TEXT')
        if 'assigned_at' not in cols:
            c.execute('ALTER TABLE tickets ADD COLUMN assigned_at TEXT')
            c.execute("""UPDATE tickets SET assigned_at=(SELECT p.created FROM posts p
                     JOIN staff s ON s.id=tickets.assignee
                     WHERE p.tid=tickets.id AND p.side='event' AND p.body=s.name||' 담당자 배정'
                     ORDER BY p.id DESC LIMIT 1) WHERE assignee IS NOT NULL""")
        if 'assignee_name' not in cols:
            c.execute('ALTER TABLE tickets ADD COLUMN assignee_name TEXT')
            c.execute("""UPDATE tickets SET assignee_name=COALESCE((
                SELECT substr(p.body,1,length(p.body)-length(' 담당자 배정')) FROM posts p
                WHERE p.tid=tickets.id AND p.side='event' AND p.created=tickets.assigned_at
                AND p.body LIKE '% 담당자 배정' ORDER BY p.id DESC LIMIT 1
            ),(SELECT name FROM staff WHERE id=tickets.assignee)) WHERE assignee IS NOT NULL""")
        if 'closed_by' not in cols:
            c.execute('ALTER TABLE tickets ADD COLUMN closed_by TEXT')
            # In prior releases the requester was the only way to close a ticket.
            c.execute("UPDATE tickets SET closed_by='requester' WHERE state='closed' AND closed_at IS NOT NULL")
        c.execute("CREATE INDEX IF NOT EXISTS tickets_auto_deadline ON tickets(done_at) WHERE state='done'")
        if not one(c,"SELECT v FROM config WHERE k='report-xlsx-v145'"):
            for rep in rows(c,'SELECT id,snapshot FROM reports'):
                snap=json.loads(rep['snapshot'])
                for item in snap:
                    t=one(c,'SELECT created,done_at,issue FROM tickets WHERE id=?',item['id'])
                    if t:
                        item.setdefault('created',t['created'])
                        # Do not copy a new issue from a ticket that was reopened and completed again.
                        if item.get('done_at')==t['done_at']: item.setdefault('issue',t['issue'])
                c.execute('UPDATE reports SET snapshot=? WHERE id=?',(json.dumps(snap,ensure_ascii=False),rep['id']))
            c.execute("INSERT INTO config VALUES('report-xlsx-v145','1')")
        c.execute('CREATE INDEX IF NOT EXISTS posts_tid_id ON posts(tid,id)')
        c.execute('CREATE INDEX IF NOT EXISTS files_tid_id ON files(tid,id)')
        c.execute("CREATE INDEX IF NOT EXISTS feedback_history_created ON posts(created DESC,id DESC) WHERE side='feedback-reply' AND deleted_at IS NULL")
        c.execute('CREATE INDEX IF NOT EXISTS tickets_received_issue ON tickets(created,issue)')
        c.execute('CREATE INDEX IF NOT EXISTS tickets_assignee_state ON tickets(assignee,state)')
        c.execute('CREATE INDEX IF NOT EXISTS tickets_completions ON tickets(by_done,done_at)')
        report_cols={row['name'] for row in c.execute('PRAGMA table_info(reports)')}
        if 'template' not in report_cols:
            c.execute("ALTER TABLE reports ADD COLUMN template TEXT NOT NULL DEFAULT 'legacy'")
        if 'answers' not in report_cols:
            c.execute("ALTER TABLE reports ADD COLUMN answers TEXT NOT NULL DEFAULT '{}'")
        c.commit()
        if demo and not one(c,"SELECT v FROM config WHERE k='seed'"):
            for u,n,r in DEMO_STAFF:
                c.execute('INSERT OR IGNORE INTO staff(id,name,role,pw,real_name) VALUES(?,?,?,?,?)',(u,n,r,generate_password_hash('demo-ticket-1'),n))
            for ip,asset,n,d,z,s in [('192.0.2.11','PC-FIN-11','정하린','재무팀','A','A-01'),('192.0.2.12','PC-FIN-12','한유진','재무팀','A','A-02'),('192.0.2.21','PC-OPS-21','김도윤','운영팀','B','B-01'),('192.0.2.22','PR-OPS-22','','운영팀','B','B-02'),('192.0.2.31','PC-DS-31','이채원','디자인팀','C','C-01'),('192.0.2.32','PC-DS-32','최서아','디자인팀','C','C-02')]:
                c.execute('INSERT INTO seats(ip,asset,name,dept,building,floor,zone,seat) VALUES(?,?,?,?,?,?,?,?)',(ip,asset,n,d,'본관','3층',z,s))
            sample=[
                ('회의실 화면 공유가 안 돼요','HDMI를 연결해도 회의실 화면에 신호 없음이 표시됩니다.','운영팀','new',None,3),
                ('문서 공유 폴더에 접속이 안 됩니다','재무팀 공용 폴더가 오전부터 열리지 않습니다. 확인 부탁드립니다.','재무팀','new',None,1),
                ('업무용 프린터 인쇄가 멈춰요','대기열에는 들어가는데 출력이 되지 않습니다.','운영팀','active','min',4),
                ('새 프로젝트 공유 폴더가 필요합니다','디자인 프로젝트 자료용 폴더를 만들어 주세요.','디자인팀','assigned','ji',5),
                ('모니터가 가끔 깜빡입니다','외장 모니터 케이블을 교체한 뒤 정상 작동을 확인했습니다.','디자인팀','done','min',6),
                ('회의실 와이파이 연결 문의','무선 설정을 갱신하고 연결을 확인했습니다.','운영팀','closed','ji',3),
                ('업무 PC 재부팅 후 로그인 불가','계정 상태를 확인하고 로그인 방법을 안내했습니다.','재무팀','closed','ji',2)]
            for ix,(t,b,d,s,a,seat) in enumerate(sample):
                placed=one(c,'SELECT * FROM seats WHERE id=?',seat)
                ts=(datetime.now(KST)-timedelta(minutes=12+ix*43)).isoformat(timespec='seconds')
                completed=ts if s in ('done','closed') else None
                tid=c.execute('INSERT INTO tickets(codehash,title,body,name,dept,phone,state,assignee,created,updated,done_at,closed_at,by_done,solution,place,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                    (digest(token()),t,b,placed['name'],d,'',s,a,ts,ts,completed,ts if s=='closed' else None,a if completed else None,b if completed else None,json.dumps(placed),placed['ip'])).lastrowid
                c.execute("INSERT INTO posts(tid,side,author,body,created) VALUES(?,'event','시스템','요청이 접수되었습니다.',?)",(tid,ts))
            c.execute('UPDATE tickets SET assignee_name=(SELECT name FROM staff WHERE id=tickets.assignee) WHERE assignee IS NOT NULL AND assignee_name IS NULL')
            c.execute("INSERT INTO config VALUES('seed','1')")
        if demo and not one(c,"SELECT v FROM config WHERE k='demo-floor-layout-v14'"):
            extra=[
                ('1층','A','안내팀','강다은','RECEPTION'),
                ('1층','B','총무팀','윤서연','GENERAL'),
                ('1층','C','고객지원팀','문지안','SUPPORT'),
                ('2층','A','인사팀','서현우','HR'),
                ('2층','B','영업팀','송유나','SALES'),
                ('2층','C','보안팀','조민재','SECURITY'),
            ]
            for i,(floor,zone,dept,owner,tag) in enumerate(extra):
                for n in (1,2):
                    ip=f'198.51.100.{101+i*3+n}'
                    c.execute('INSERT OR IGNORE INTO seats(ip,asset,name,dept,building,floor,zone,seat) VALUES(?,?,?,?,?,?,?,?)',
                              (ip,f'{tag}-PC-{n:02}',owner if n==1 else '',dept,'본관',floor,zone,f'{zone}-{n:02}'))
            c.execute("INSERT INTO config VALUES('demo-floor-layout-v14','1')")
    def fail(message,status=400): abort(status,description=message)
    def data(): return request.get_json() or {}
    def value(d,k,n=200,required=False):
        v=d.get(k,'')
        if not isinstance(v,str): fail('입력 형식이 올바르지 않습니다.')
        v=v.strip()
        if len(v)>n or (required and not v): fail('필수 입력 또는 입력 길이를 확인해 주세요.')
        return v
    def current(c):
        return one(c,'SELECT * FROM sessions WHERE sid=? AND expires>?',session.get('sid',''),int(time.time()))
    def grant(c,tid): return current(c) and one(c,'SELECT 1 FROM grants WHERE sid=? AND tid=?',session.get('sid',''),tid)
    def create_session(c,actor=None,persist=False):
        sid=token()
        old=current(c)
        if old:
            c.execute('UPDATE grants SET sid=? WHERE sid=?',(sid,old['sid']))
            c.execute('UPDATE seen SET sid=? WHERE sid=?',(sid,old['sid']))
            c.execute('DELETE FROM sessions WHERE sid=?',(old['sid'],))
        c.execute('INSERT INTO sessions VALUES(?,?,?)',(sid,int(time.time())+(604800 if persist and not actor else 43200),actor))
        session['sid']=sid
        session.permanent=bool(persist and not actor)
        return sid
    def staff(c,lead=False,required=True):
        ss=current(c)
        a=one(c,'SELECT id,name,role,real_name FROM staff WHERE id=?',ss['actor']) if ss and ss['actor'] else None
        if (required and not a) or (lead and (not a or a['role']!='lead')): fail('이 작업은 권한이 있는 인프라팀 계정만 가능합니다.',403)
        return a
    def throttle(c,key,limit,seconds):
        t=int(time.time())
        c.execute('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=CASE WHEN until<=? THEN 1 ELSE n+1 END,until=CASE WHEN until<=? THEN ? ELSE until END',
                  (key,t+seconds,t,t,t+seconds))
        hit=one(c,'SELECT n FROM limits WHERE bucket=?',key)['n']>limit
        c.commit()
        if hit: fail('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',429)
    def access(c,tid,view):
        a=staff(c,required=False) if view=='staff' else None
        if a or (view=='guest' and grant(c,tid)):
            t=one(c,'SELECT * FROM tickets WHERE id=?',tid)
            if t: return t,a
        fail('요청을 찾을 수 없거나 조회 권한이 없습니다.',404)
    def audit(c,kind,ref,action,actor):
        c.execute('INSERT INTO operations(kind,ref,action,actor,created) VALUES(?,?,?,?,?)',
                  (kind,ref,action,actor,now()))
    def open_feedback(c,tid):
        return one(c,"""SELECT f.id,f.question,f.created,f.requester,s.name AS requester_name
                 FROM feedback f JOIN staff s ON s.id=f.requester WHERE f.tid=? AND f.closed IS NULL""",tid)
    def close_feedback(c,t,a,why):
        item=open_feedback(c,t['id'])
        if item:
            c.execute('UPDATE feedback SET closed=? WHERE id=?',(now(),item['id']))
            post(c,t['id'],'feedback',a['name'],why,a['id'])
            audit(c,'ticket',t['id'],'피드백 요청 종료',a['name'])
        return bool(item)
    def pack_list_item(t,a):
        # The list owns each row; mutate in place to avoid retaining a second
        # list of full ticket dicts. SQL-only fields are always removed.
        t.pop('codehash',None)
        t['status']=STATES[t['state']]
        unread=t.pop('__unread')
        if a:
            read=t.pop('__read')
            fid=t.pop('__fid')
            question=t.pop('__question')
            created=t.pop('__created')
            requester=t.pop('__requester')
            requester_name=t.pop('__requester_name')
            replies=t.pop('__replies')
            t['place']=json.loads(t['place']) if t['place'] else None
            t['unread']=unread
            if a['id']==t['assignee']: t['chat_read']=read
            t['issue_label']=ISSUES.get(t['issue'],'미분류')
            t['feedback']=dict(id=fid,question=question,created=created,requester=requester,
                               requester_name=requester_name,replies=replies) if fid is not None else None
        else:
            for k in ('ip','place','phone','name','dept','assignee','by_done','assigned_at','issue'):
                t.pop(k,None)
            t['unread']=unread
        return t
    def pack(c,t,a=None,detail=False):
        # Detail query already returns the raw ticket, no second SELECT.
        raw={k:t[k] for k in ('ip','place','name','dept','phone')} if a else None
        t={k:v for k,v in t.items() if k not in ('codehash','ip','place','phone','name','dept')}
        t['status']=STATES[t['state']]
        if detail and t['state']=='done' and t.get('done_at'):
            t['auto_close_at']=(datetime.fromisoformat(t['done_at'])+AUTO_CLOSE_AFTER).isoformat(timespec='seconds')
        if a:
            t.update(raw)
            t['place']=json.loads(raw['place']) if raw['place'] else None
            t['unread']=0
            if a['id']==t['assignee']:
                t['chat_read']=staff_chat_read(c,a['id'],t['id'])
                t['unread']=one(c,"SELECT count(*) n FROM posts WHERE tid=? AND side='guest' AND id>?",t['id'],t['chat_read'])['n']
            t['issue_label']=ISSUES.get(t['issue'],'미분류')
            t['feedback']=open_feedback(c,t['id'])
            if t['feedback']:
                t['feedback']['replies']=one(c,"SELECT count(*) AS n FROM posts WHERE tid=? AND side='feedback-reply' AND id>coalesce((SELECT max(id) FROM posts WHERE tid=? AND side='feedback-request'),0)",t['id'],t['id'])['n']
        else:
            t.pop('assignee',None)
            t.pop('by_done',None)
            t.pop('assigned_at',None)
            t.pop('issue',None)
            t['unread']=one(c,"SELECT count(*) n FROM posts WHERE tid=? AND side='agent' AND deleted_at IS NULL AND id>coalesce((SELECT last FROM seen WHERE sid=? AND tid=?),0)",t['id'],session.get('sid',''),t['id'])['n']
        if detail:
            vis='' if a else " AND side IN ('event','guest','agent') AND deleted_at IS NULL"
            t['posts']=rows(c,'SELECT id,side,author,body,created'+(',author_uid,deleted_at' if a else '')+' FROM posts WHERE tid=?'+vis+' ORDER BY id',t['id'])
            t['files']=rows(c,'SELECT id,name,mime FROM files WHERE tid=? ORDER BY id',t['id'])
        return t
    def post(c,tid,side,author,body,author_uid=None):
        ts=now()
        c.execute('INSERT INTO posts(tid,side,author,body,created,author_uid) VALUES(?,?,?,?,?,?)',(tid,side,author,body,ts,author_uid))
        c.execute('UPDATE tickets SET updated=? WHERE id=?',(ts,tid))
    def staff_notice(c,tid,kind,recipient=None,skip=None):
        if recipient:
            if recipient!=skip:
                c.execute('INSERT INTO staff_notifications(recipient,tid,kind,created) VALUES(?,?,?,?)',
                          (recipient,tid,kind,now()))
        else:
            c.execute('''INSERT INTO staff_notifications(recipient,tid,kind,created)
                         SELECT id,?,?,? FROM staff WHERE id IS NOT ?''',(tid,kind,now(),skip))
    def notice_snapshot(c,uid):
        unread=one(c,'SELECT count(*) AS n FROM staff_notifications WHERE recipient=? AND seen=0',uid)['n']
        items=rows(c,'''SELECT n.id,n.tid,n.kind,n.created,n.seen,t.title
                        FROM staff_notifications n JOIN tickets t ON t.id=n.tid
                        WHERE n.recipient=? ORDER BY n.id DESC LIMIT 40''',uid)
        return dict(unread=unread,items=items)
    @app.get('/api/notifications')
    def notifications():
        with db() as c:
            a=staff(c)
            c.execute('BEGIN')
            return jsonify(notice_snapshot(c,a['id']))
    @app.post('/api/notifications/read')
    def notifications_read():
        d=data()
        nid,through=d.get('id'),d.get('through')
        if (nid is None)==(through is None): fail('읽을 알림을 선택해 주세요.')
        target=nid if nid is not None else through
        if type(target) is not int or not 0<target<=2**53-1: fail('알림 번호가 올바르지 않습니다.')
        with db() as c:
            a=staff(c)
            c.execute('BEGIN IMMEDIATE')
            if not one(c,'SELECT id FROM staff_notifications WHERE recipient=? AND id=?',a['id'],target):
                fail('내 알림에서 찾을 수 없습니다.',404)
            if nid is not None:
                c.execute('UPDATE staff_notifications SET seen=1 WHERE recipient=? AND id=? AND seen=0',(a['id'],target))
            else:
                c.execute('UPDATE staff_notifications SET seen=1 WHERE recipient=? AND id<=? AND seen=0',(a['id'],target))
            return jsonify(notice_snapshot(c,a['id']))
    def auto_close_due():
        ts=now()
        cutoff=(datetime.fromisoformat(ts)-AUTO_CLOSE_AFTER).isoformat(timespec='seconds')
        sql="SELECT id FROM tickets WHERE state='done' AND done_at<=? ORDER BY done_at LIMIT 500"
        with db() as c:
            if not one(c,"SELECT 1 FROM tickets WHERE state='done' AND done_at<=? LIMIT 1",cutoff):
                return 0
            c.execute('BEGIN IMMEDIATE')
            due=rows(c,sql,cutoff)
            for row in due:
                tid=row['id']
                c.execute("UPDATE tickets SET state='closed',closed_at=?,closed_by='auto' WHERE id=?",(ts,tid))
                post(c,tid,'event','시스템','확인 대기 1시간이 지나 티켓이 자동 종결되었습니다.')
                audit(c,'ticket',tid,'자동 종결','시스템')
            return len(due)
    @app.before_request
    def protect():
        if request.method in ('POST','PUT','DELETE'):
            origin=request.headers.get('Origin')
            if (origin and origin.rstrip('/')!=request.host_url.rstrip('/')) or request.headers.get('Sec-Fetch-Site')=='cross-site' or request.headers.get('X-ITOC')!='1':
                fail('이 요청의 출처를 확인할 수 없습니다.',403)
    @app.after_request
    def headers(r):
        r.headers['Cache-Control']='no-store'
        r.headers['X-Content-Type-Options']='nosniff'
        r.headers['Referrer-Policy']='no-referrer'
        r.headers['Content-Security-Policy']="default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        return r
    @app.errorhandler(HTTPException)
    def err(e): return jsonify(error=e.detail),e.status_code
    @app.get('/staff')
    @app.get('/')
    def ui(): return app.send_static_file('index.html')
    def profile_actor(c,a):
        if not a: return None
        photo=one(c,'SELECT revision FROM staff_photos WHERE uid=?',a['id'])
        return {**a,'photo_url':'/api/profile/photo?v='+photo['revision'] if photo else None}
    @app.get('/api/me')
    def me():
        with db() as c: return jsonify(actor=profile_actor(c,staff(c,required=False)),demo=demo,issues=ISSUES,build=BUILD)
    def profile_png(raw):
        if len(raw)<57 or len(raw)>1024*1024 or not raw.startswith(b'\x89PNG\r\n\x1a\n'): return False
        p=8
        first=True
        found_data=False
        clean=bytearray(raw[:8])
        while p+12<=len(raw):
            size=int.from_bytes(raw[p:p+4],'big')
            next_pos=p+12+size
            if next_pos>len(raw): return False
            code=raw[p+4:p+8]
            if zlib.crc32(raw[p+4:next_pos-4])!=int.from_bytes(raw[next_pos-4:next_pos],'big'): return False
            if first:
                if code!=b'IHDR' or size!=13: return False
                w,h,depth,color,comp,flt,interlace=struct.unpack('>IIBBBBB',raw[p+8:next_pos-4])
                if not (1<=w<=512 and 1<=h<=512 and depth==8 and color in (0,2,3,4,6) and comp==flt==0 and interlace in (0,1)): return False
                first=False
            elif code==b'IDAT': found_data=True
            elif code==b'IEND':
                return bytes(clean)+raw[p:next_pos] if size==0 and next_pos==len(raw) and found_data else False
            elif code!=b'PLTE' and not (97<=code[0]<=122): return False
            if code in (b'IHDR',b'PLTE',b'tRNS',b'IDAT'): clean.extend(raw[p:next_pos])
            p=next_pos
        return False
    def bump_staff_profile(c):
        c.execute("INSERT INTO config(k,v) VALUES('profile-revision',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",(token(),))
    @app.post('/api/profile')
    def save_profile():
        with db() as c:
            a=staff(c)
            d=request.form
            name=value(d,'name',80,True)
            if any(unicodedata.category(ch) in ('Cc','Cf','Cs') for ch in name):
                fail('표시 이름에 줄바꿈이나 제어 문자를 넣을 수 없습니다.')
            files=request.files.getlist('photo')
            remove=d.get('remove_photo')=='1'
            if len(files)>1 or (files and remove): fail('새 사진 등록 또는 사진 삭제 중 하나를 선택해 주세요.')
            raw=files[0].read(1024*1024+1) if files else None
            if raw is not None:
                raw=profile_png(raw)
                if not raw: fail('1 MB 이하, 512px 이하의 프로필 PNG만 저장할 수 있습니다.')
            c.execute('UPDATE staff SET name=? WHERE id=?',(name,a['id']))
            if remove: c.execute('DELETE FROM staff_photos WHERE uid=?',(a['id'],))
            elif raw:
                c.execute("""INSERT INTO staff_photos(uid,photo,revision) VALUES(?,?,?)
                          ON CONFLICT(uid) DO UPDATE SET photo=excluded.photo,revision=excluded.revision""",(a['id'],raw,token()))
            bump_staff_profile(c)
            result=profile_actor(c,{**a,'name':name})
        return jsonify(actor=result)
    @app.get('/api/profile/photo')
    @app.get('/api/profile/photo/<uid>')
    def get_profile_photo(uid=None):
        with db() as c:
            a=staff(c)
            photo=one(c,'SELECT photo FROM staff_photos WHERE uid=?',uid if uid is not None else a['id'])
            if not photo: fail('등록된 프로필 사진이 없습니다.',404)
            return send_file(io.BytesIO(photo['photo']),mimetype='image/png',as_attachment=False,download_name='profile.png')
    def stream_revision(sid,view):
        with db() as c:
            c.execute('BEGIN')
            ss=one(c,'SELECT actor,expires FROM sessions WHERE sid=? AND expires>?',sid,int(time.time()))
            if not ss or (view=='staff' and not ss['actor']): return None
            if view=='staff':
                row=one(c,"""SELECT coalesce((SELECT max(id) FROM operations),0) AS action,
                  coalesce((SELECT max(id) FROM tickets),0) AS ticket,
                  (SELECT v FROM config WHERE k='profile-revision') AS profile,
                  (SELECT max(id) FROM staff_notifications WHERE recipient=?) AS newest,
                  (SELECT count(*) FROM staff_notifications WHERE recipient=? AND seen=0) AS unread,
                  (SELECT coalesce(total(last),0) FROM staff_chat_reads WHERE uid=?) AS chat_seen""",ss['actor'],ss['actor'],ss['actor'])
                return (tuple(row.values()),ss['expires'])
            row=one(c,"""SELECT (SELECT count(*) FROM grants WHERE sid=?) AS grants,
                 coalesce((SELECT max(p.id) FROM grants g JOIN posts p ON p.tid=g.tid
                 WHERE g.sid=? AND p.side IN ('guest','agent','event')),0) AS post,
                 (SELECT count(*) FROM grants g JOIN posts p ON p.tid=g.tid
                 WHERE g.sid=? AND p.side='agent' AND p.deleted_at IS NOT NULL) AS removed""",sid,sid,sid)
            return (tuple(row.values()),ss['expires'])
    @app.asgi.get('/api/events')
    async def live_events(req:StreamRequest):
        view=req.query_params.get('view','guest')
        sid=req.cookies.get(app.config['SESSION_COOKIE_NAME'],'')
        if view not in ('guest','staff') or not re.fullmatch(r'[A-Za-z0-9_-]{32}',sid):
            return headers(JSONResponse({'error':'세션을 확인할 수 없습니다.'},status_code=403))
        initial_marker=changes.generation
        state=await run_in_threadpool(stream_revision,sid,view)
        if state is None:
            return headers(JSONResponse({'error':'세션을 확인할 수 없습니다.'},status_code=403))
        async def stream():
            changes.subscribe()
            try:
                yield 'retry: 1000\nevent: ready\ndata: 1\n\n'
                cursor,expires=state
                marker=initial_marker
                began=time.monotonic()
                heartbeat=began
                while time.monotonic()-began<90:
                    await changes.wait(marker,0.28)
                    if await req.is_disconnected(): return
                    if not changes.ready or marker!=changes.generation or int(time.time())>=expires:
                        # Capture before SELECT: a commit during the read forces
                        # another read, even if the previous snapshot was old.
                        marker=changes.generation
                        current_state=await run_in_threadpool(stream_revision,sid,view)
                        if current_state is None: return
                        current,expires=current_state
                        if current!=cursor:
                            cursor=current
                            yield 'event: changed\ndata: 1\n\n'
                            continue
                    if time.monotonic()-heartbeat>16:
                        heartbeat=time.monotonic()
                        yield ': keepalive\n\n'
            finally:
                changes.unsubscribe()
        return headers(StreamingResponse(stream(),media_type='text/event-stream',
                       headers={'X-Accel-Buffering':'no','Cache-Control':'no-cache, no-store'}))
    def staff_chat_rows(sid,tid,after,with_expiry=False):
        with db() as c:
            c.execute('BEGIN')
            ss=one(c,'SELECT actor,expires FROM sessions WHERE sid=? AND expires>?',sid,int(time.time()))
            if not ss or not ss['actor'] or not one(c,'SELECT id FROM tickets WHERE id=?',tid):
                return None
            items=rows(c,'SELECT id,side,author,body,created,author_uid,deleted_at FROM posts WHERE tid=? AND id>? ORDER BY id LIMIT 64',tid,after)
            return (items,ss['expires']) if with_expiry else items
    @app.asgi.get('/api/staff-chat/{tid}/events')
    async def staff_chat_events(req:StreamRequest,tid:int,after:int=Query(default=0,ge=0,le=2**63-1)):
        sid=req.cookies.get(app.config['SESSION_COOKIE_NAME'],'')
        if not re.fullmatch(r'[A-Za-z0-9_-]{32}',sid):
            return headers(JSONResponse({'error':'인프라팀 세션이 필요합니다.'},status_code=403))
        last=req.headers.get('last-event-id','')
        if re.fullmatch(r'[0-9]{1,19}',last):
            after=max(after,min(int(last),2**63-1))
        initial_marker=changes.generation
        initial=await run_in_threadpool(staff_chat_rows,sid,tid,after,True)
        if initial is None:
            return headers(JSONResponse({'error':'대화를 열 수 없습니다.'},status_code=403))
        async def stream():
            changes.subscribe()
            try:
                yield 'retry: 750\nevent: ready\ndata: 1\n\n'
                cursor=after
                marker=initial_marker
                began=heartbeat=time.monotonic()
                items,expires=initial
                while time.monotonic()-began<90:
                    full=len(items)==64
                    if items:
                        cursor=items[-1]['id']
                        payload=json.dumps(items,ensure_ascii=False,separators=(',',':'))
                        yield f'id: {cursor}\nevent: posts\ndata: {payload}\n\n'
                    elif time.monotonic()-heartbeat>16:
                        heartbeat=time.monotonic()
                        yield ': keepalive\n\n'
                    # Drain a full page even when there are no more writes,
                    # preserving last-event-id reconnect and ordering.
                    if not full: await changes.wait(marker,0.14)
                    if await req.is_disconnected(): return
                    if full or not changes.ready or marker!=changes.generation or int(time.time())>=expires:
                        marker=changes.generation
                        result=await run_in_threadpool(staff_chat_rows,sid,tid,cursor,True)
                        if result is None: return
                        items,expires=result
                    else: items=[]
            finally:
                changes.unsubscribe()
        return headers(StreamingResponse(stream(),media_type='text/event-stream',
                       headers={'X-Accel-Buffering':'no'}))
    @app.get('/api/staff-chat/<int:tid>/new')
    def staff_chat_fallback(tid):
        raw=request.args.get('after','0')
        if not re.fullmatch(r'[0-9]{1,19}',raw) or int(raw)>2**63-1:
            fail('올바른 대화 시점이 아닙니다.')
        with db() as c: access(c,tid,'staff')
        result=staff_chat_rows(session.get('sid',''),tid,int(raw))
        if result is None: fail('대화를 열 수 없습니다.',403)
        return jsonify(result)
    def staff_chat_read(c,uid,tid):
        row=one(c,'SELECT last FROM staff_chat_reads WHERE uid=? AND tid=?',uid,tid)
        return row['last'] if row else 0
    @app.post('/api/staff-chat/<int:tid>/read')
    def mark_staff_chat_read(tid):
        through=data().get('through')
        if type(through) is not int or not 0<through<=2**53-1:
            fail('올바른 메시지 번호가 아닙니다.')
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            t,a=access(c,tid,'staff')
            if t['assignee']!=a['id']: fail('현재 담당자만 대화를 읽음 처리할 수 있습니다.',403)
            if not one(c,"SELECT id FROM posts WHERE tid=? AND id=? AND side='guest'",tid,through):
                fail('해당 요청의 메시지가 아닙니다.',404)
            c.execute('''INSERT INTO staff_chat_reads(uid,tid,last) VALUES(?,?,?)
                       ON CONFLICT(uid,tid) DO UPDATE SET last=max(last,excluded.last)''',(a['id'],tid,through))
            return jsonify(chat_read=staff_chat_read(c,a['id'],tid))
    @app.post('/api/login')
    def login():
        d=data()
        with db() as c:
            throttle(c,'login:'+str(request.remote_addr),12,300)
            a=one(c,'SELECT * FROM staff WHERE id=?',value(d,'id',40,True).lower())
            if not a or not check_password_hash(a['pw'], value(d,'password',256,True)):
                fail('계정 또는 비밀번호를 확인해 주세요.',401)
            create_session(c,a['id'])
            return jsonify(actor=profile_actor(c,{k:a[k] for k in ('id','name','role','real_name')}))
    @app.post('/api/logout')
    def logout():
        with db() as c:
            ss=current(c)
            if ss: create_session(c)
            else: session.clear()
        return jsonify(ok=True)
    @app.get('/api/assignment-load')
    def assignment_load():
        who=request.args.get('assignee','')
        with db() as c:
            staff(c,lead=True)
            c.execute('BEGIN')
            if not one(c,'SELECT 1 FROM staff WHERE id=?',who):
                fail('담당자 계정을 확인해 주세요.',404)
            today=datetime.now(KST).date()
            completed=one(c,"SELECT count(*) n FROM tickets WHERE by_done=? AND done_at>=? AND done_at<?",
                who,today.isoformat(),(today+timedelta(days=1)).isoformat())['n']
            work=rows(c,"""SELECT id,title,state FROM tickets WHERE assignee=?
                 AND state IN ('active','waiting','assigned')
                 ORDER BY CASE state WHEN 'active' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END,updated DESC,id DESC""",who)
            return jsonify(day=today.isoformat(),active=sum(x['state']=='active' for x in work),
                           waiting=sum(x['state'] in ('waiting','assigned') for x in work),completed=completed,work=work)
    @app.get('/api/tickets')
    def listing():
        with db() as c:
            c.execute('BEGIN')
            if request.args.get('view')=='staff':
                a=staff(c)
                rr=rows(c,"""SELECT t.*,coalesce(r.last,0) AS __read,
                      CASE WHEN t.assignee=? THEN
                        (SELECT count(*) FROM posts p WHERE p.tid=t.id AND p.side='guest' AND p.id>coalesce(r.last,0))
                      ELSE 0 END AS __unread,
                      CASE WHEN s.id IS NOT NULL THEN f.id END AS __fid,f.question AS __question,f.created AS __created,
                      f.requester AS __requester,s.name AS __requester_name,
                      CASE WHEN s.id IS NOT NULL THEN
                        (SELECT count(*) FROM posts p WHERE p.tid=t.id AND p.side='feedback-reply'
                         AND p.id>coalesce((SELECT max(q.id) FROM posts q WHERE q.tid=t.id AND q.side='feedback-request'),0))
                      END AS __replies
                    FROM tickets t
                    LEFT JOIN staff_chat_reads r ON r.uid=? AND r.tid=t.id
                    LEFT JOIN feedback f ON f.tid=t.id AND f.closed IS NULL
                    LEFT JOIN staff s ON s.id=f.requester
                    ORDER BY t.id DESC""",a['id'],a['id'])
            else:
                a=None
                rr=rows(c,"""SELECT t.*,
                      (SELECT count(*) FROM posts p WHERE p.tid=t.id AND p.side='agent'
                       AND p.deleted_at IS NULL AND p.id>coalesce(r.last,0)) AS __unread
                    FROM tickets t JOIN grants g ON t.id=g.tid
                    LEFT JOIN seen r ON r.sid=g.sid AND r.tid=t.id
                    WHERE g.sid=? ORDER BY t.id DESC""",session.get('sid','')) if current(c) else []
            for t in rr: pack_list_item(t,a)
            return jsonify(rr)
    @app.post('/api/tickets')
    def create_ticket():
        d=request.form
        body=value(d,'body',4000,True)
        images=[]
        for f in request.files.getlist('files'):
            b=f.read(3*1024*1024+1)
            if len(b)>3*1024*1024: fail('이미지는 파일당 3 MB까지 첨부할 수 있습니다.')
            if b.startswith(b'\x89PNG\r\n\x1a\n'): mime='image/png'
            elif b.startswith(b'\xff\xd8\xff'): mime='image/jpeg'
            elif b[:4]==b'RIFF' and b[8:12]==b'WEBP': mime='image/webp'
            else: fail('PNG, JPEG, WebP 이미지만 첨부할 수 있습니다.')
            images.append((Path(f.filename or '첨부 이미지').name[:120],mime,b))
        if len(images)>3: fail('이미지는 최대 3개까지 첨부할 수 있습니다.')
        name=value(d,'name',80); dept=value(d,'dept',80); phone=value(d,'phone',40)
        if not name or not dept: fail('이름과 부서를 입력해 주세요. 전화번호는 선택입니다.')
        code=token()
        ts=now()
        address=str(request.remote_addr or '')
        with db() as c:
            throttle(c,'create:'+address,25,3600)
            place=one(c,'SELECT * FROM seats WHERE ip=?',address)
            ss=current(c)
            sid=create_session(c,ss['actor'] if ss else None,True) if d.get('remember')=='1' and not (ss and ss['actor']) else (ss['sid'] if ss else create_session(c))
            title=body.splitlines()[0][:86]
            tid=c.execute('INSERT INTO tickets(codehash,title,body,name,dept,phone,created,updated,place,ip) VALUES(?,?,?,?,?,?,?,?,?,?)',
                 (digest(code),title,body,name,dept,phone,ts,ts,json.dumps(place) if place else None,address)).lastrowid
            c.execute('INSERT INTO grants VALUES(?,?)',(sid,tid))
            c.executemany('INSERT INTO files(tid,name,mime,data) VALUES(?,?,?,?)',[(tid,*f) for f in images])
            post(c,tid,'event','시스템','요청이 접수되었습니다.')
            audit(c,'ticket',tid,'접수','요청자')
            staff_notice(c,tid,'intake')
        return jsonify(id=tid,code=code),201
    @app.post('/api/unlock')
    def unlock():
        d=data()
        tid=d.get('id')
        code=value(d,'code',80,True)
        if type(tid) is not int or tid<=0: fail('요청번호를 확인해 주세요.')
        with db() as c:
            throttle(c,'unlock:'+str(request.remote_addr),16,300)
            t=one(c,'SELECT codehash FROM tickets WHERE id=?',tid)
            if not t or not hmac.compare_digest(digest(code),t['codehash']): fail('요청번호 또는 확인코드를 확인해 주세요.',404)
            ss=current(c)
            sid=ss['sid'] if ss else create_session(c)
            c.execute('INSERT OR IGNORE INTO grants VALUES(?,?)',(sid,tid))
        return jsonify(id=tid)
    @app.post('/api/end')
    def end():
        with db() as c:
            ss=current(c)
            if ss:
                c.execute('DELETE FROM grants WHERE sid=?',(ss['sid'],))
                c.execute('DELETE FROM seen WHERE sid=?',(ss['sid'],))
                if not ss['actor']:
                    c.execute('DELETE FROM sessions WHERE sid=?',(ss['sid'],))
                    session.clear()
        return jsonify(ok=True)
    @app.get('/api/ticket/<int:tid>')
    def ticket(tid):
        with db() as c:
            c.execute('BEGIN')
            t,a=access(c,tid,request.args.get('view','guest'))
            return jsonify(pack(c,t,a,True))
    @app.get('/api/file/<int:fid>')
    def download(fid):
        with db() as c:
            f=one(c,'SELECT * FROM files WHERE id=?',fid)
            if not f: fail('첨부파일을 찾을 수 없습니다.',404)
            access(c,f['tid'],request.args.get('view','guest'))
            return send_file(io.BytesIO(f['data']),mimetype=f['mime'],as_attachment=request.args.get('preview')!='1',download_name=f['name'])
    @app.post('/api/ticket/<int:tid>/seen')
    def seen(tid):
        with db() as c:
            access(c,tid,'guest')
            k=one(c,'SELECT coalesce(max(id),0) n FROM posts WHERE tid=?',tid)['n']
            c.execute('INSERT INTO seen VALUES(?,?,?) ON CONFLICT(sid,tid) DO UPDATE SET last=excluded.last',(session['sid'],tid,k))
        return jsonify(ok=True)
    @app.post('/api/ticket/<int:tid>/change')
    def change(tid):
        d=data()
        op=value(d,'action',20,True)
        guest=op in ('confirm','return')
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            t,a=access(c,tid,'guest' if guest else 'staff')
            s=t['state']; owner=a and a['id']==t['assignee']
            ts=now()
            if op=='claim' and s=='new':
                c.execute("UPDATE tickets SET assignee=?,assignee_name=?,assigned_at=?,state='assigned' WHERE id=?",(a['id'],a['name'],ts,tid))
                event=a['name']+' 담당자 배정'
            elif op=='assign' and a and a['role']=='lead' and s in ('new','assigned','waiting'):
                new=one(c,'SELECT id,name FROM staff WHERE id=?',value(d,'assignee',40,True))
                if not new: fail('담당자 계정을 확인해 주세요.')
                if new['id']==t['assignee']: fail('이미 이 티켓의 담당자입니다.',409)
                c.execute("UPDATE tickets SET assignee=?,assignee_name=?,assigned_at=?,state=CASE WHEN state='new' THEN 'assigned' ELSE state END WHERE id=?",(new['id'],new['name'],ts,tid))
                event=new['name']+' 담당자 배정'
                staff_notice(c,tid,'assigned',new['id'],a['id'])
            elif op in ('start','wait') and owner and s in (('assigned','waiting') if op=='start' else ('active',)):
                next_state='active' if op=='start' else 'waiting'
                c.execute('UPDATE tickets SET state=? WHERE id=?',(next_state,tid))
                event=STATES[next_state]
            elif op=='done' and owner and s=='active':
                solution=value(d,'body',4000,True)
                c.execute("UPDATE tickets SET state='done',solution=?,done_at=?,by_done=? WHERE id=?",(solution,ts,a['id'],tid))
                close_feedback(c,t,a,'처리 완료와 함께 피드백 요청을 닫았습니다.')
                event='처리 완료 · 직원 확인 대기'
            elif op=='confirm' and s=='done':
                c.execute("UPDATE tickets SET state='closed',closed_at=?,closed_by='requester' WHERE id=?",(ts,tid))
                event='요청자가 확인했습니다. 티켓이 종결되었습니다.'
            elif (op=='return' and s=='done') or (op=='reopen' and a and a['role']=='lead' and s=='closed'):
                reason=value(d,'body',4000,True)
                c.execute("UPDATE tickets SET state='active',solution=NULL,done_at=NULL,by_done=NULL,closed_at=NULL,closed_by=NULL WHERE id=?",(tid,))
                event='추가 확인 요청: '+reason if guest else '관리자가 다시 열었습니다.'
                if not guest: post(c,tid,'note',a['name'],'다시 연 사유: '+reason,a['id'])
                if guest and t['assignee']: staff_notice(c,tid,'returned',t['assignee'])
            else: fail('현재 상태나 권한으로는 이 작업을 할 수 없습니다.',409)
            post(c,tid,'event','시스템',event)
            action_labels={'claim':'담당 확보','assign':'담당 배정','start':'처리 시작','wait':'대기 전환','done':'처리 완료','confirm':'직원 확인 종결','return':'직원 추가 확인 요청','reopen':'티켓 다시 열기'}
            audit(c,'ticket',tid,action_labels[op],a['name'] if a else '요청자')
        return jsonify(ok=True)
    @app.post('/api/ticket/<int:tid>/issue')
    def classify(tid):
        d=data()
        issue=value(d,'issue',24)
        if issue and issue not in ISSUES: fail('지원하지 않는 이슈 유형입니다.')
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            t,a=access(c,tid,'staff')
            if t['assignee']!=a['id'] and a['role']!='lead':
                fail('현재 담당자 또는 팀장만 이슈 유형을 변경할 수 있습니다.',403)
            if (t['issue'] or '')!=issue:
                c.execute('UPDATE tickets SET issue=?,updated=? WHERE id=?',(issue or None,now(),tid))
                audit(c,'ticket',tid,'이슈 유형 변경',a['name'])
        return jsonify(ok=True)
    @app.post('/api/ticket/<int:tid>/feedback')
    def feedback(tid):
        d=data()
        op=value(d,'action',16,True)
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            t,a=access(c,tid,'staff')
            item=open_feedback(c,tid)
            assigned=t['assignee']==a['id']
            if op=='request':
                if not assigned: fail('현재 담당자만 피드백을 요청할 수 있습니다.',403)
                if t['state'] not in ('active','waiting'): fail('처리 중이거나 대기 중인 요청에서만 사용할 수 있습니다.',409)
                if item: fail('이미 답변을 받고 있는 요청입니다.',409)
                q=value(d,'body',1000,True)
                c.execute('INSERT INTO feedback(tid,requester,question,created) VALUES(?,?,?,?)',(tid,a['id'],q,now()))
                post(c,tid,'feedback-request',a['name'],q,a['id'])
                audit(c,'ticket',tid,'동료 피드백 요청',a['name'])
                staff_notice(c,tid,'feedback_request',skip=a['id'])
            elif op=='reply':
                if not item: fail('이미 종료됐거나 아직 열리지 않은 피드백 요청입니다.',409)
                if assigned: fail('현재 담당자는 내부 메모로 답변을 남겨 주세요.',403)
                if t['state'] not in ('active','waiting') or ('feedback_id' in d and d['feedback_id']!=item['id']):
                    fail('현재 피드백 요청이 변경되었거나 종료됐습니다.',409)
                post(c,tid,'feedback-reply',a['name'],value(d,'body',4000,True),a['id'])
                audit(c,'ticket',tid,'동료 피드백 답변',a['name'])
                staff_notice(c,tid,'feedback_reply',item['requester'],a['id'])
            elif op=='close':
                if not (assigned or a['role']=='lead'): fail('현재 담당자 또는 팀장만 요청을 닫을 수 있습니다.',403)
                if not close_feedback(c,t,a,'피드백 요청을 닫았습니다.'): fail('열린 피드백 요청이 없습니다.',409)
            else: fail('지원하지 않는 피드백 작업입니다.')
        return jsonify(ok=True)
    @app.get('/api/operations')
    def operations():
        with db() as c:
            staff(c,lead=True)
            rec=rows(c,"""SELECT o.kind,o.ref,o.action,o.actor,o.created,o.id,b.total
                  FROM (SELECT kind,ref,max(id) AS last,count(*) AS total FROM operations
                        GROUP BY kind,ref ORDER BY last DESC LIMIT 30) b JOIN operations o ON o.id=b.last
                  ORDER BY o.id DESC""")
            for item in rec:
                item['events']=rows(c,"""SELECT action,actor,created FROM operations
                    WHERE kind=? AND ref=? ORDER BY id DESC LIMIT 30""",item['kind'],item['ref'])
            return jsonify(rec)
    @app.post('/api/ticket/<int:tid>/post')
    def chat(tid):
        d=data()
        view=value(d,'view',12,True)
        note=d.get('note') is True
        body=value(d,'body',4000,True)
        with db() as c:
            throttle(c,'chat:'+str(request.remote_addr),90,300)
            c.execute('BEGIN IMMEDIATE')
            t,a=access(c,tid,view)
            if t['state']=='closed' or not t['assignee'] or (not a and note) or (a and not note and a['id']!=t['assignee']):
                fail('배정된 담당자와 요청자만 1:1 대화를 보낼 수 있습니다.',403)
            post(c,tid,'note' if note else ('agent' if a else 'guest'),a['name'] if a else '요청자',body,a['id'] if a else None)
            if not a: staff_notice(c,tid,'reply',t['assignee'])
        return jsonify(ok=True)
    @app.post('/api/ticket/<int:tid>/remove-post')
    def remove_post(tid):
        post_id=data().get('post_id')
        if type(post_id) is not int or not 0<post_id<=2**63-1: fail('메시지를 확인해 주세요.',400)
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            _,a=access(c,tid,'staff')
            p=one(c,'SELECT side,author_uid,deleted_at FROM posts WHERE id=? AND tid=?',post_id,tid)
            if not p or p['author_uid']!=a['id'] or p['side'] not in ('agent','note'):
                fail('본인이 보낸 메시지나 내부 메모만 삭제할 수 있습니다.',403)
            if not p['deleted_at']:
                ts=now()
                c.execute("UPDATE posts SET body='',deleted_at=? WHERE id=?",(ts,post_id))
                c.execute('UPDATE tickets SET updated=? WHERE id=?',(ts,tid))
                audit(c,'ticket',tid,'내부 메모 삭제' if p['side']=='note' else '보낸 메시지 삭제',a['name'])
        return jsonify(ok=True)
    @app.get('/api/team')
    def team():
        with db() as c:
            staff(c)
            members=rows(c,"""SELECT s.id,s.name,s.role,s.real_name,p.revision FROM staff s
                              LEFT JOIN staff_photos p ON p.uid=s.id ORDER BY s.id""")
            for member in members:
                revision=member.pop('revision')
                member['photo_url']='/api/profile/photo/'+quote(member['id'],safe='')+'?v='+revision if revision else None
            return jsonify(members)
    @app.route('/api/seats',methods=['GET','POST'])
    def seats():
        with db() as c:
            staff(c,lead=request.method=='POST')
            if request.method=='GET': return jsonify(rows(c,'SELECT * FROM seats ORDER BY building,floor,zone,seat'))
            d=data()
            try: ip=str(ipaddress.ip_address(value(d,'ip',64,True)))
            except ValueError: fail('올바른 IP 주소를 입력해 주세요.')
            fields=[value(d,k,80,k in ('asset','building','floor','zone')) for k in ('asset','name','dept','building','floor','zone','seat')]
            try:
                c.execute('INSERT INTO seats(ip,asset,name,dept,building,floor,zone,seat) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(ip) DO UPDATE SET asset=excluded.asset,name=excluded.name,dept=excluded.dept,building=excluded.building,floor=excluded.floor,zone=excluded.zone,seat=excluded.seat',(ip,*fields))
            except sqlite3.IntegrityError: fail('이 IP는 이미 등록되어 있습니다.',409)
        return jsonify(ok=True)
    def feedback_rows(c,start=None,stop=None):
        condition=" AND p.created>=? AND p.created<?" if start is not None else ""
        suffix=" LIMIT 100" if start is None else ""
        return rows(c,"""SELECT p.id,p.tid,t.title,p.author_uid AS uid,p.created,p.body,
               CASE WHEN s.id IS NULL THEN p.author
                    WHEN s.real_name IS NOT NULL AND s.name!=s.real_name THEN s.name||' ('||s.real_name||')'
                    ELSE s.name END AS author
               FROM posts p JOIN tickets t ON t.id=p.tid LEFT JOIN staff s ON s.id=p.author_uid
               WHERE p.side='feedback-reply' AND p.deleted_at IS NULL"""+condition+
               ' ORDER BY p.created DESC,p.id DESC'+suffix,*((start,stop) if start is not None else ()))
    @app.get('/api/feedback-history')
    def feedback_history():
        with db() as c:
            staff(c)
            return jsonify(feedback_rows(c))
    PERIOD_NAMES={'day':'일별','week':'주간','month':'월별','year':'연간'}
    def metric_data(c):
        def metric_day(raw):
            d=date.fromisoformat(raw)
            if raw!=d.isoformat() or not 1900<=d.year<=9998: raise ValueError()
            return d
        if 'from' in request.args or 'to' in request.args:
            period='range'; raw=None
            try:
                start=metric_day(request.args.get('from',''))
                end=metric_day(request.args.get('to',''))
            except ValueError: fail('시작일과 종료일을 확인해 주세요.')
            if start>end: fail('종료일은 시작일보다 빠를 수 없습니다.')
            stop=end+timedelta(days=1)
        else:
            period=request.args.get('period','week')
            if period not in PERIOD_NAMES: fail('일별·주간·월별·연간 중 하나를 선택해 주세요.')
            raw=request.args.get('date',datetime.now(KST).date().isoformat())
            try:
                anchor=date.fromisoformat(raw)
                if raw!=anchor.isoformat() or not 1900<=anchor.year<=9998: raise ValueError()
            except ValueError: fail('조회 기준일을 확인해 주세요.')
            if period=='day': start=anchor; stop=start+timedelta(days=1)
            elif period=='week': start=anchor-timedelta(days=anchor.weekday()); stop=start+timedelta(days=7)
            elif period=='month':
                start=anchor.replace(day=1); stop=date(start.year+int(start.month==12),start.month%12+1,1)
            else: start=date(anchor.year,1,1); stop=date(anchor.year+1,1,1)
        start_s=start.isoformat(); stop_s=stop.isoformat()
        team_rows=rows(c,"""SELECT s.id,s.name,
           count(CASE WHEN substr(t.done_at,1,10)>=? AND substr(t.done_at,1,10)<? THEN 1 END) AS completed,
           count(CASE WHEN substr(t.closed_at,1,10)>=? AND substr(t.closed_at,1,10)<? THEN 1 END) AS closed,
           count(CASE WHEN t.closed_by='auto' AND substr(t.closed_at,1,10)>=? AND substr(t.closed_at,1,10)<? THEN 1 END) AS auto_closed,
           avg(CASE WHEN substr(t.done_at,1,10)>=? AND substr(t.done_at,1,10)<?
              THEN (julianday(t.done_at)-julianday(t.created))*24*60 END) AS minutes
           FROM staff s LEFT JOIN tickets t ON t.by_done=s.id AND t.done_at IS NOT NULL
           GROUP BY s.id ORDER BY completed DESC,closed DESC,s.name""",start_s,stop_s,start_s,stop_s,start_s,stop_s,start_s,stop_s)
        feedback=feedback_rows(c,start_s,stop_s)
        by_uid={x['id']:x for x in team_rows}
        per_user={uid:{} for uid in by_uid}
        for person in team_rows: person['feedback_count']=0
        def credit(uid,tid,title,stamp,kind,auto=False):
            if uid not in per_user: return
            ticket=per_user[uid].setdefault(tid,dict(id=tid,title=title,completed=False,closed=False,auto_closed=False,feedback_count=0,latest=''))
            ticket['latest']=max(ticket['latest'],stamp)
            if kind=='feedback':
                ticket['feedback_count']+=1
                by_uid[uid]['feedback_count']+=1
            else:
                ticket[kind]=True
                if auto: ticket['auto_closed']=True
        selected=rows(c,"""SELECT id,title,by_done,done_at,closed_at,closed_by FROM tickets WHERE by_done IS NOT NULL
               AND ((done_at>=? AND done_at<?) OR (closed_at>=? AND closed_at<?))""",start_s,stop_s,start_s,stop_s)
        for t in selected:
            if t['done_at'] and start_s<=t['done_at'][:10]<stop_s:
                credit(t['by_done'],t['id'],t['title'],t['done_at'],'completed')
            if t['closed_at'] and start_s<=t['closed_at'][:10]<stop_s:
                credit(t['by_done'],t['id'],t['title'],t['closed_at'],'closed',t['closed_by']=='auto')
        for f in feedback: credit(f['uid'],f['tid'],f['title'],f['created'],'feedback')
        for person in team_rows:
            person['tickets']=sorted(per_user[person['id']].values(),key=lambda t:(t['latest'],t['id']),reverse=True)
        received=one(c,'SELECT count(*) n FROM tickets WHERE created>=? AND created<?',start_s,stop_s)['n']
        types=rows(c,"""SELECT issue,count(*) n FROM tickets WHERE created>=?
                  AND created<? GROUP BY issue ORDER BY n DESC,issue""",start_s,stop_s)
        return dict(period=period,date=raw,from_day=start_s,to_day=(stop-timedelta(days=1)).isoformat(),stop_day=stop_s,
                    received=received,team=team_rows,feedback_history=feedback, completed=sum(x['completed'] for x in team_rows),
                    closed=sum(x['closed'] for x in team_rows), auto_closed=sum(x['auto_closed'] for x in team_rows),
                    issues=[dict(issue=x['issue'],n=x['n'],label=ISSUES.get(x['issue'],'미분류')) for x in types])
    @app.get('/api/metrics')
    def metrics():
        with db() as c:
            staff(c)
            return jsonify(metric_data(c))
    @app.get('/api/metrics/export')
    def metrics_export():
        with db() as c:
            staff(c)
            c.execute('BEGIN')
            m=metric_data(c)
            details=work_detail_rows(c,m)
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        w=Workbook(); sh=w.active; sh.title='팀 실적'
        sh.append(['ITOC '+PERIOD_NAMES.get(m['period'],'기간별')+' 실적표'])
        sh.append([m['from_day']+' ~ '+m['to_day']+' (KST)'])
        sh.append(['접수 (전체)',m['received'],'처리 완료 (전체)',m['completed'],'종결 (전체)',m['closed'],'자동 종결',m['auto_closed']])
        sh.append(['담당자','처리 완료','종결 합계','평균 완료 소요 (분)','자동 종결','피드백 답변'])
        for r in m['team']:
            sh.append([r['name'],r['completed'],r['closed'],round(r['minutes'],1) if r['minutes'] is not None else None,r['auto_closed'],r['feedback_count']])
            sh.cell(sh.max_row,1).data_type='s'
        for cell in sh[4]:
            cell.font=Font(color='FFFFFF',bold=True); cell.fill=PatternFill('solid',fgColor='173B89')
        for col,width in zip('ABCDEFGH',(24,17,23,28,20,13,15,13)): sh.column_dimensions[col].width=width
        sh.freeze_panes='A5'; sh.auto_filter.ref=f'A4:F{sh.max_row}'
        detail_sheet(w,m,details)
        history=w.create_sheet('피드백 상세')
        history.append(['작성자','답변 일시 (KST)','요청 번호','요청 제목','피드백 답변'])
        for f in m['feedback_history']:
            history.append([f['author'],datetime.fromisoformat(f['created']).astimezone(KST).replace(tzinfo=None),
                            f"IT-{f['tid']:04}",f['title'],f['body']])
            for col in (1,3,4,5): history.cell(history.max_row,col).data_type='s'
            history.cell(history.max_row,2).number_format='yyyy-mm-dd hh:mm'
        for cell in history[1]:
            cell.font=Font(color='FFFFFF',bold=True); cell.fill=PatternFill('solid',fgColor='173B89')
        for col,width in zip('ABCDE',(24,24,16,32,55)): history.column_dimensions[col].width=width
        history.freeze_panes='A2'
        buf=io.BytesIO(); w.save(buf)
        return send_file(buf,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                         True,f'itoc-metrics-{m["period"]}-{m["from_day"]}.xlsx')
    def work_detail_rows(c,m):
        return rows(c,"""SELECT s.name AS worker,t.created,t.assigned_at,t.done_at,t.body,t.solution
                 FROM tickets t JOIN staff s ON s.id=t.by_done
                 WHERE substr(t.done_at,1,10)>=? AND substr(t.done_at,1,10)<?
                 ORDER BY t.done_at DESC,t.id DESC""",m['from_day'],m['stop_day'])
    def filter_only(sh,ref):
        sh.auto_filter.ref=ref
        sh.protection.sheet=True
        sh.protection.autoFilter=False
        sh.protection.sort=True
    def detail_sheet(w,m,tickets):
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
        def as_kst(x):
            return datetime.fromisoformat(x).astimezone(KST).replace(tzinfo=None) if x else None
        sh=w.create_sheet('업무 처리 상세')
        sh.append(['업무 처리 상세 · 처리 완료일 기준'])
        sh.append([m['from_day']+' ~ '+m['to_day']+' (한국시간)'])
        sh.append(['업무 처리 시간 = 배정 → 완료 (대기 포함). 배정 기록이 없으면 해당 칸은 비워 둡니다.'])
        sh.append(['담당자','요청 일시','배정 일시','업무 처리 시간','요청 내용','처리 내용'])
        for t in tickets:
            assigned=as_kst(t['assigned_at']); done=as_kst(t['done_at'])
            sh.append([t['worker'],as_kst(t['created']),assigned,done-assigned if assigned and done and done>=assigned else None,t['body'],t['solution'] or ''])
            row=sh.max_row
            for col in (1,5,6): sh.cell(row,col).data_type='s'
            for col in (2,3): sh.cell(row,col).number_format='yyyy-mm-dd hh:mm'
            sh.cell(row,4).number_format='[h]"시간 "mm"분"'
            for col in range(1,7): sh.cell(row,col).alignment=Alignment(vertical='top',wrap_text=True)
            sh.row_dimensions[row].height=37
        for i,width in enumerate((20,23,23,22,51,51),1): sh.column_dimensions[get_column_letter(i)].width=width
        for cell in sh[4]:
            cell.font=Font(color='FFFFFF',bold=True); cell.fill=PatternFill('solid',fgColor='173B89')
        sh.freeze_panes='A5'; filter_only(sh,f'A4:D{sh.max_row}')
    @app.get('/api/metrics/work-detail')
    def metrics_work_detail():
        with db() as c:
            staff(c)
            m=metric_data(c)
            tickets=work_detail_rows(c,m)
        from openpyxl import Workbook
        w=Workbook(); w.remove(w.active)
        detail_sheet(w,m,tickets)
        out=io.BytesIO(); w.save(out)
        return send_file(out,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                         True,f'itoc-work-detail-{m["period"]}-{m["from_day"]}.xlsx')
    @app.get('/api/report-templates')
    def report_templates():
        with db() as c:
            a=staff(c)
        return jsonify({**REPORT_TEMPLATES, 'team_summary': TEAM_REPORT} if a['role']=='lead' else REPORT_TEMPLATES)
    def report_fields(d,a,c,previous=None):
        start=value(d,'from',10,True); end=value(d,'to',10,True)
        title=value(d,'title',100,True)
        try:
            lo,hi=date.fromisoformat(start),date.fromisoformat(end)
            if start!=lo.isoformat() or end!=hi.isoformat() or lo>hi: raise ValueError()
        except ValueError: fail('보고서 기간을 확인해 주세요.')
        template=value(d,'template',24) or 'legacy'
        if previous and template!=previous['template']: fail('저장된 보고서의 양식은 변경할 수 없습니다.')
        if template not in (*REPORT_TEMPLATES,'legacy','team_summary'): fail('지원하지 않는 보고서 양식입니다.')
        q="""SELECT t.id,t.title,t.issue,t.created,t.done_at,t.solution,COALESCE(t.assignee_name,s.name) AS worker
             FROM tickets t LEFT JOIN staff s ON t.by_done=s.id WHERE substr(t.done_at,1,10) BETWEEN ? AND ?"""
        args=[start,end]
        if a['role']!='lead': q+=' AND t.by_done=?';args.append(a['id'])
        answers={}
        if template in ('legacy','team_summary'):
            if a['role']!='lead': fail('팀장만 완료 내역 보고서를 만들 수 있습니다.',403)
            snap=rows(c,q+' ORDER BY t.id',*args)
        else:
            payload=d.get('answers')
            if not isinstance(payload,dict): fail('보고서 작성 내용을 확인해 주세요.')
            for field in REPORT_TEMPLATES[template]['fields']:
                key=field['key']
                if field['required'] and not str(payload.get(key) or '').strip(): fail(field['label']+' 항목을 입력해 주세요.')
                answers[key]=value(payload,key,2000)
            ids=d.get('ticket_ids',[])
            if not isinstance(ids,list) or len(ids)>30 or any(type(i) is not int or not 0<i<=2**63-1 for i in ids):
                fail('완료된 관련 티켓을 최대 30건까지 선택해 주세요.')
            originals={t['id']:t for t in json.loads(previous['snapshot'])} if previous else {}
            chosen=sorted(set(ids))
            found={}
            if chosen:
                found={t['id']:t for t in rows(c,q+' AND t.id IN ('+','.join('?' for _ in chosen)+')',*args,*chosen)}
            snap=[]
            for tid in chosen:
                saved=originals.get(tid)
                if saved and start<=saved['done_at'][:10]<=end: snap.append(saved)
                elif tid in found: snap.append(found[tid])
                else: fail('선택한 티켓 중 기간 또는 조회 권한이 맞지 않는 건이 있습니다.')
        return title,start,end,value(d,'memo',2000),template,json.dumps(answers,ensure_ascii=False),json.dumps(snap,ensure_ascii=False)
    @app.route('/api/reports',methods=['GET','POST'])
    def reports():
        with db() as c:
            a=staff(c)
            if request.method=='GET':
                clause="(state!='draft' OR author=?)" if a['role']=='lead' else "author=? AND template!='team_summary'"
                return jsonify(rows(c,'SELECT id,title,from_day,to_day,author,state,updated,memo,review,template FROM reports WHERE '+clause+' ORDER BY id DESC',a['id']))
            title,start,end,memo,template,answers,snap=report_fields(data(),a,c)
            state='final' if template=='team_summary' else 'draft'
            rid=c.execute("""INSERT INTO reports(title,from_day,to_day,author,memo,state,snapshot,updated,review,template,answers)
                          VALUES(?,?,?,?,?,?,?,?,'',?,?)""",(title,start,end,a['id'],memo,state,snap,now(),template,answers)).lastrowid
            if template=='team_summary': audit(c,'report',rid,'전체 실적 보고서 생성',a['name'])
        return jsonify(id=rid)
    def report_access(c,rid,a):
        r=one(c,'SELECT * FROM reports WHERE id=?',rid)
        if not r or (r['template']=='team_summary' and a['role']!='lead') or (r['author']!=a['id'] and not (a['role']=='lead' and r['state']!='draft')): fail('보고서를 찾을 수 없습니다.',404)
        return r
    @app.get('/api/report/<int:rid>')
    def report_detail(rid):
        with db() as c:
            r=report_access(c,rid,staff(c))
        r['answers']=json.loads(r['answers'])
        r['tickets']=[dict(id=t['id'],title=t['title'],done_at=t.get('done_at')) for t in json.loads(r.pop('snapshot'))]
        return jsonify(r)
    @app.post('/api/report/<int:rid>/edit')
    def report_edit(rid):
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            a=staff(c);r=report_access(c,rid,a)
            if r['author']!=a['id'] or r['state'] not in ('draft','returned') or r['template']=='legacy':
                fail('작성자의 초안 또는 반려된 보고서만 수정할 수 있습니다.',409)
            title,start,end,memo,template,answers,snap=report_fields(data(),a,c,r)
            c.execute('UPDATE reports SET title=?,from_day=?,to_day=?,memo=?,answers=?,snapshot=?,updated=? WHERE id=?',
                      (title,start,end,memo,answers,snap,now(),rid))
        return jsonify(ok=True)
    @app.post('/api/report/<int:rid>/change')
    def report_change(rid):
        d=data()
        op=value(d,'action',20,True)
        with db() as c:
            c.execute('BEGIN IMMEDIATE')
            a=staff(c)
            r=report_access(c,rid,a)
            if op=='submit' and r['author']==a['id'] and r['state'] in ('draft','returned'):
                target='submitted'
                memo=value(d,'memo',2000) if r['template']=='legacy' and 'memo' in d else r['memo']
                review=''
            elif op in ('approve','return') and r['state']=='submitted' and a['role']=='lead':
                target='final' if op=='approve' else 'returned'
                memo=r['memo']
                review=value(d,'memo',2000,op=='return')
            else: fail('현재 상태에서 보고서를 변경할 수 없습니다.',409)
            c.execute('UPDATE reports SET state=?,memo=?,updated=?,review=? WHERE id=?',(target,memo,now(),review,rid))
            audit(c,'report',rid,{'submitted':'보고서 검토 요청','final':'보고서 확정','returned':'보고서 반려'}[target],a['name'])
        return jsonify(ok=True)
    def report_day(raw):
        if not raw: return None
        dt=datetime.fromisoformat(raw)
        return (dt.astimezone(KST) if dt.tzinfo else dt).date()
    def report_issue_key(row):
        if 'issue' not in row: return 'missing'
        return row['issue'] if row.get('issue') in ISSUES else 'unclassified'
    def report_issue_label(key):
        return ISSUES.get(key,'기록 없음' if key=='missing' else '미분류')
    def report_workers(snap):
        return sorted({row['worker'] or '' for row in snap})
    @app.get('/api/report/<int:rid>/xlsx-options')
    def report_xlsx_options(rid):
        with db() as c:
            r=report_access(c,rid,staff(c))
        snap=json.loads(r['snapshot'])
        issues=sorted({report_issue_key(row) for row in snap})
        return jsonify(issues=[dict(value=k,label=report_issue_label(k)) for k in issues],
                       workers=[dict(value=str(i),label=x or '기록 없음') for i,x in enumerate(report_workers(snap))])
    def report_filter(snap,args):
        wanted_issue=args.get('issue','')
        if wanted_issue and wanted_issue not in (*ISSUES,'unclassified','missing'):
            fail('이슈 유형을 확인해 주세요.')
        wanted_worker=args.get('worker','')
        worker=None
        if wanted_worker:
            workers=report_workers(snap)
            if not re.fullmatch(r'[0-9]{1,9}',wanted_worker) or int(wanted_worker)>=len(workers):
                fail('담당자를 확인해 주세요.')
            worker=workers[int(wanted_worker)]
        def bound(key):
            raw=args.get(key,'')
            if not raw: return None
            try:
                d=date.fromisoformat(raw)
                if d.isoformat()!=raw or not 1900<=d.year<=9998: raise ValueError()
                return d
            except ValueError: fail('날짜를 확인해 주세요.')
        limits=[]
        for prefix,field in [('request','created'),('done','done_at')]:
            lo,hi=bound(prefix+'_from'),bound(prefix+'_to')
            if lo and hi and hi<lo: fail('종료일은 시작일보다 빠를 수 없습니다.')
            if lo or hi: limits.append((field,lo,hi))
        def matches(row):
            if wanted_issue and report_issue_key(row)!=wanted_issue: return False
            if worker is not None and (row['worker'] or '')!=worker: return False
            for field,lo,hi in limits:
                day=report_day(row.get(field))
                if not day or (lo and day<lo) or (hi and day>hi): return False
            return True
        return [row for row in snap if matches(row)]
    def report_cover(w,r,template,author,snap,*,team=False):
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from openpyxl.worksheet.pagebreak import Break
        cover=w.create_sheet('실적 요약' if team else '작성 보고서', None if team else 0)
        w.active=0
        cover.sheet_view.tabSelected=not team
        cover.sheet_view.showGridLines=False
        cover.sheet_view.zoomScale=95
        for col in 'ABCD': cover.column_dimensions[col].width=21
        ink,navy,muted='203247','183951','496276'
        def panel(row,left,right,text,bg='FFFFFF',fg=ink,size=11,bold=False,wrap=False,height=24):
            if left!=right: cover.merge_cells(start_row=row,start_column=left,end_row=row,end_column=right)
            cell=cover.cell(row,left,text)
            cell.data_type='s'
            cell.fill=PatternFill('solid',fgColor=bg)
            cell.font=Font(name='맑은 고딕',size=size,color=fg,bold=bold)
            cell.alignment=Alignment(vertical='center' if not wrap else 'top',wrap_text=wrap,indent=1)
            cell.border=Border(bottom=Side(style='thin',color='DCE5EB'))
            cover.row_dimensions[row].height=height
        panel(1,1,4,'ITOC  /  '+template['title'],navy,'D5E3EC',10,True,height=24)
        panel(2,1,4,r['title'],navy,'FFFFFF',19,True,True,min(105,max(37,24*((len(r['title'])+26)//27)+9)))
        panel(3,1,2,'보고 기간', 'EAF0F4',muted,10,True)
        panel(3,3,4,'작성자 · 상태','EAF0F4',muted,10,True)
        panel(4,1,2,f"{r['from_day']} ~ {r['to_day']} (KST)",wrap=True,height=29)
        state={'draft':'초안','submitted':'검토 대기','returned':'반려','final':'확정'}.get(r['state'],r['state'])
        panel(4,3,4,f"{author} · {state}",wrap=True,height=29)
        if team:
            workers=Counter(row.get('worker') or '이름 미기록' for row in snap)
            issues=Counter(report_issue_label(report_issue_key(row)) for row in snap)
            def tally(counts):
                return '\n'.join(f'{label}  ·  {n}건' for label,n in sorted(counts.items(),key=lambda item:(-item[1],item[0]))) or '집계할 내역이 없습니다.'
            blocks=[
                ('처리 완료 합계',f'{len(snap)}건 · 처리 완료일 기준'),
                ('담당자별 처리 완료',tally(workers)),
                ('이슈 유형별 처리 완료',tally(issues)),
            ]
            if r['memo']: blocks.append(('업무 요약',r['memo']))
        else:
            answers=json.loads(r['answers'])
            blocks=[(f['label'],answers.get(f['key']) or '미기재') for f in template['fields']]
            if r['memo']: blocks.append(('추가 메모',r['memo']))
            if r['review']: blocks.append(('검토 의견',r['review']))
            if snap:
                summary='\n'.join(f"IT-{item['id']:04}  {item['title']}" for item in snap)
            else: summary='선택한 관련 티켓이 없습니다. 위에 작성한 보고서 본문은 그대로 포함되어 있습니다.'
            blocks.append((f'관련 티켓 · {len(snap)}건',summary))
        pos=6
        page_height=sum(cover.row_dimensions[i].height or 9 for i in range(1,6))
        def text_chunks(text):
            # Estimate wrapped lines without changing the original text stored in the cells.
            start=0;units=0;lines=1
            for i,ch in enumerate(text):
                width=2 if unicodedata.east_asian_width(ch) in ('W','F') else 1
                consumed=ch=='\n'
                if consumed or units+width>60:
                    lines+=1;units=0
                    if lines>10:
                        stop=i+1 if consumed else i
                        yield text[start:stop],10
                        start=stop;lines=1
                if not consumed: units+=width
            if start<len(text): yield text[start:],lines
        for i,(label,body) in enumerate(blocks,1):
            for part,(chunk,line_count) in enumerate(text_chunks(body)):
                height=max(26,16*(line_count+1))
                if page_height+height+34>680:
                    cover.row_breaks.append(Break(id=pos-1));page_height=sum(cover.row_dimensions[i].height or 9 for i in range(1,5))
                suffix=' (계속)' if part else ''
                color=muted if body=='미기재' else ink
                panel(pos,1,4,f"{i:02d}  {label}{suffix}",'EAF0F4',navy,10,True,height=24)
                panel(pos+1,1,4,chunk,'FFFFFF',color,11,wrap=True,height=height)
                pos+=3
                cover.row_dimensions[pos-1].height=9
                page_height+=height+33
        cover.freeze_panes='A5'
        cover.print_area=f'A1:D{pos-2}'
        cover.print_title_rows='1:4'
        cover.page_setup.orientation='portrait';cover.page_setup.paperSize=cover.PAPERSIZE_A4
        cover.sheet_properties.pageSetUpPr.fitToPage=True
        cover.page_setup.fitToWidth=1;cover.page_setup.fitToHeight=0
        cover.page_margins.left=.25;cover.page_margins.right=.25
        cover.oddFooter.center.text='&P / &N'
    def report_detail_sheet(sh,r,snap):
        from openpyxl.styles import Font, PatternFill, Alignment
        headings=['요청 번호','이슈 유형','담당자','요청 제목','조치 내용','요청 일시','처리 일시']
        widths=(15,23,18,38,66,14,14)
        headers=[r['title'],r['from_day']+' ~ '+r['to_day']+' (KST)',r['memo']]
        for value in headers:
            sh.append([value]); sh.cell(sh.max_row,1).data_type='s'
            sh.merge_cells(start_row=sh.max_row,start_column=1,end_row=sh.max_row,end_column=7)
        sh['A1'].font=Font(name='맑은 고딕',bold=True,size=14,color='173B89')
        sh.row_dimensions[1].height=23
        sh.append(headings)
        for t in snap:
            values=[f"IT-{t['id']:04}", report_issue_label(report_issue_key(t)), t['worker'] or '',
                    t['title'],t['solution'] or '',report_day(t.get('created')),report_day(t.get('done_at'))]
            sh.append(values)
            for i,cell in enumerate(sh[sh.max_row]):
                if i<5: cell.data_type='s'
                else: cell.number_format='yy-mm-dd'
                if i in (3,4): cell.alignment=Alignment(wrap_text=True,vertical='top')
        for col,width in zip('ABCDEFG',widths): sh.column_dimensions[col].width=width
        for cell in sh[4]:
            cell.font=Font(color='FFFFFF',bold=True)
            cell.fill=PatternFill('solid',fgColor='173B89')
        sh.freeze_panes='A5'
        sh.auto_filter.ref=f'A4:G{sh.max_row}'
        sh.print_options.horizontalCentered=True
        sh.print_title_rows='1:4'
        sh.page_setup.orientation='landscape'
        sh.page_setup.paperSize=sh.PAPERSIZE_A4
        sh.sheet_properties.pageSetUpPr.fitToPage=True
        sh.page_setup.fitToWidth=1;sh.page_setup.fitToHeight=0
    @app.get('/api/report/<int:rid>/<fmt>')
    def export(rid,fmt):
        with db() as c:
            a=staff(c); r=report_access(c,rid,a)
            author=(one(c,'SELECT name FROM staff WHERE id=?',r['author']) or {}).get('name') or r['author']
        if fmt!='xlsx': fail('지원하지 않는 파일 형식입니다.',404)
        from openpyxl import Workbook
        from openpyxl.styles import Font
        original=json.loads(r['snapshot'])
        snap=report_filter(original,request.args)
        w=Workbook()
        sh=w.active; sh.title='처리 내역'
        report_detail_sheet(sh,r,snap)
        template=REPORT_TEMPLATES.get(r['template'])
        if not snap and (template or r['template']=='team_summary'):
            sh.merge_cells('A6:G6')
            sh['A6']='선택한 조건에 맞는 티켓이 없습니다.' if original else ('선택한 기간에 처리 완료된 티켓이 없습니다.' if r['template']=='team_summary' else '선택한 관련 티켓이 없습니다.')
            sh['A6'].font=Font(color='52687A',italic=True)
        sh.print_area=f'A1:G{sh.max_row}'
        if r['template']=='team_summary':
            report_cover(w,r,TEAM_REPORT,author,original,team=True)
            sh.sheet_view.tabSelected=True
        elif template:
            sh.sheet_view.tabSelected=False
            report_cover(w,r,template,author,original)
        out=io.BytesIO();w.save(out)
        return send_file(out,as_attachment=True,download_name=f'itoc-report-{rid}-v1416.xlsx',
                         mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    def make_staff(uid,name,role,pw):
        if not uid or role not in ('lead','agent') or len(pw)<12: raise ValueError('비밀번호는 12자 이상, 역할은 lead 또는 agent여야 합니다.')
        name=checked_real_name(name)
        with db() as c:
            c.execute('INSERT INTO staff(id,name,role,pw,real_name) VALUES(?,?,?,?,?)',(uid.lower(),name,role,generate_password_hash(pw),name))
    def checked_real_name(name):
        name=name.strip()
        if not name or len(name)>80 or any(unicodedata.category(ch) in ('Cc','Cf','Cs') for ch in name):
            raise ValueError('본명은 제어 문자 없이 1~80자로 입력해 주세요.')
        return name
    def set_staff_real_name(uid,name):
        with db() as c:
            changed=c.execute('UPDATE staff SET real_name=? WHERE id=?',(checked_real_name(name),uid.strip().lower()))
            if not changed.rowcount:
                raise ValueError('해당 운영자 계정을 찾을 수 없습니다.')
            bump_staff_profile(c)
    app.make_staff=make_staff
    app.set_staff_real_name=set_staff_real_name
    app.auto_close_due=auto_close_due
    return app

if __name__=='__main__':
    demo='--demo' in sys.argv
    if demo and 'ITOC_DB' not in os.environ:
        os.environ['ITOC_DB']=str(ROOT/'data'/'demo.sqlite3')
    app=create_app(demo=demo)
    args=[arg for arg in sys.argv[1:] if arg!='--demo']
    if args and args[0]=='set-real-name':
        if len(args)!=3: sys.exit('사용법: python app.py set-real-name 계정ID "본명" [--demo]')
        try: app.set_staff_real_name(*args[1:])
        except ValueError as err: sys.exit(str(err))
        print('운영자 본명을 저장했습니다.',flush=True)
    elif len(sys.argv)==5 and sys.argv[1]=='add-user':
        from getpass import getpass
        app.make_staff(*sys.argv[2:],getpass('Password (12+ characters): '))
    else:
        print(f'ITOC {BUILD} | '+('DEMO' if demo else 'LOCAL'),flush=True)
        app.run(host='127.0.0.1',port=int(os.environ.get('PORT','8765')),debug=False)

