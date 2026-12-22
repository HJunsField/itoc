"""Isolated additive migration and index/query-plan check, before/after exact assets."""
import argparse, json, sqlite3, subprocess, sys, tempfile
from pathlib import Path
from test_performance import seed, SID, GSID
PROGRAM="""import sys
from pathlib import Path
from app import create_app
from fastapi.testclient import TestClient
a=create_app(Path(sys.argv[1]),demo=False)
with TestClient(a.asgi,cookies={'itoc_session':'a'*32}) as c:
 r=c.get('/api/tickets?view=staff')
 assert r.status_code==200
"""
TABLES=('tickets','posts','files','feedback','sessions','grants','seen','staff_chat_reads')
QUERIES={
 'chat':'SELECT id,side,author,body,created,author_uid,deleted_at FROM posts WHERE tid=1 AND id>0 ORDER BY id LIMIT 64',
 'files':'SELECT id,name,mime FROM files WHERE tid=1 ORDER BY id',
 'feedback':"SELECT p.id,p.tid,t.title FROM posts p JOIN tickets t ON t.id=p.tid WHERE p.side='feedback-reply' AND p.deleted_at IS NULL ORDER BY p.created DESC,p.id DESC LIMIT 100",
 'received_before':"SELECT count(*) FROM tickets WHERE substr(created,1,10)>='2026-12-22' AND substr(created,1,10)<'2026-12-23'",
 'received_after':"SELECT count(*) FROM tickets WHERE created>='2026-12-22' AND created<'2026-12-23'"
}
def snapshot(db):
    with sqlite3.connect(db) as c:
        return {t:c.execute(f'SELECT * FROM {t} ORDER BY rowid').fetchall() for t in TABLES}
def plans(db):
    with sqlite3.connect(db) as c:
        return {k:[r[3] for r in c.execute('EXPLAIN QUERY PLAN '+q)] for k,q in QUERIES.items()}
def run(baseline,candidate):
    with tempfile.TemporaryDirectory(prefix='itoc-migrate-') as tmp:
        db=Path(tmp)/'old.sqlite'
        # Create the old schema without a staff-authenticated request yet.
        subprocess.run([sys.executable,'-c','from app import create_app; import sys; create_app(sys.argv[1],demo=False)',str(db)],cwd=baseline,check=True)
        seed(db,50,True)
        with sqlite3.connect(db) as c:
            c.execute("INSERT INTO files(tid,name,mime,data) VALUES(1,'fixture.png','image/png',?)",(b'fixture-original-byte-string',))
        before=snapshot(db);before_plans=plans(db)
        subprocess.run([sys.executable,'-c',PROGRAM,str(db)],cwd=candidate,check=True)
        after=snapshot(db);assert before==after,'Migration changed existing rows'
        after_plans=plans(db)
        with sqlite3.connect(db) as c:
            assert c.execute('PRAGMA integrity_check').fetchone()==('ok',)
            assert c.execute(QUERIES['received_before']).fetchone()==c.execute(QUERIES['received_after']).fetchone()
        return {'rows_unchanged':{k:len(v) for k,v in before.items()},'integrity':'ok','before':before_plans,'after':after_plans}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--baseline',required=True,type=Path);p.add_argument('--candidate',type=Path,default=Path.cwd());args=p.parse_args()
    print(json.dumps(run(args.baseline.resolve(),args.candidate.resolve()),indent=2))
