"""HTTP bridge for the application's synchronous SQLite handlers."""
import contextvars
from io import BytesIO
from pathlib import Path
import re
import secrets
import hashlib
import hmac
import gzip

from fastapi import FastAPI, Request as ASGIRequest, HTTPException
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import FormData, UploadFile
from starlette.responses import JSONResponse, FileResponse, Response

state=contextvars.ContextVar('itoc_request')
class Proxy:
    def __init__(self,key): self.key=key
    def __getattr__(self,name): return getattr(state.get()[self.key],name)
    def __setattr__(self,name,val):
        if name=="key": object.__setattr__(self,name,val)
        else: setattr(state.get()[self.key],name,val)
    def __getitem__(self,key): return state.get()[self.key][key]
    def __setitem__(self,key,value): state.get()[self.key][key]=value
request=Proxy('request')
session=Proxy('session')

class Session(dict):
    permanent=False

def generate_password_hash(password):
    salt=secrets.token_hex(16)
    key=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1).hex()
    return salt+':'+key
def check_password_hash(saved,password):
    salt,_,_=saved.partition(':')
    key=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1).hex()
    return hmac.compare_digest(saved,salt+':'+key)
def abort(status,description): raise HTTPException(status,description)
def jsonify(*args,**kwargs): return JSONResponse(args[0] if args else kwargs)
def send_file(buf,mimetype,as_attachment,download_name):
    from urllib.parse import quote
    cd=("attachment" if as_attachment else "inline")+"; filename*=UTF-8''"+quote(download_name,safe='')
    return Response(buf.getvalue(),media_type=mimetype,headers={'Content-Disposition':cd})

class App:
    def __init__(self, name, static_folder, static_url_path, lifespan=None):
        self.config={}
        self.asgi=FastAPI(docs_url=None,redoc_url=None,openapi_url=None,lifespan=lifespan)
        self.root=Path(__file__).resolve().parent/static_folder
        self.before=lambda:None
        self.after=lambda r:r
        self.handler=lambda e: (jsonify(error=e.detail),e.status_code)
        mime={'.css':'text/css','.js':'text/javascript','.html':'text/html'}
        assets={'app.js':'app.js','style.css':'style.css',
                'app.v1-4-29.js':'app.js','style.v1-4-29.css':'style.css','hsf.v1-4-29.js':'hsf.js'}
        # Only the newly released, versioned public files are immutable. Old URLs
        # are legacy aliases and must remain no-store. Compress once, not on
        # every request; do not apply gzip or caching to private/API/SSE data.
        immutable={'app.v1-4-30.js':'app.js','style.v1-4-30.css':'style.css','hsf.v1-4-30.js':'hsf.js'}
        assets.update(immutable)
        compressed={name:gzip.compress((self.root/file).read_bytes(),compresslevel=6,mtime=0)
                    for name,file in immutable.items()}
        def accepts_gzip(value):
            qualities={}
            for item in value.split(','):
                parts=item.strip().lower().split(';')
                q=1.0
                for opt in parts[1:]:
                    k,sep,v=opt.strip().partition('=')
                    if k=='q' and sep:
                        try: q=float(v)
                        except ValueError: q=0
                qualities[parts[0].strip()]=q if 0<=q<=1 else 0
            return qualities.get('gzip',qualities.get('*',0))>0
        @self.asgi.get(static_url_path+'/{name}')
        async def static(name:str, req:ASGIRequest):
            if name not in assets:
                return JSONResponse({'error':'파일 없음'},status_code=404)
            f=self.root/assets[name]
            if name in immutable:
                use_gzip=accepts_gzip(req.headers.get('accept-encoding',''))
                response=(Response(compressed[name],media_type=mime[f.suffix],headers={'Content-Encoding':'gzip'})
                          if use_gzip else FileResponse(f,media_type=mime[f.suffix]))
                response=self.after(response)
                response.headers['Cache-Control']='public, max-age=31536000, immutable'
                response.headers['Vary']='Accept-Encoding'
                return response
            return self.after(FileResponse(f, media_type=mime[f.suffix]))
    def before_request(self,f): self.before=f; return f
    def after_request(self,f): self.after=f; return f
    def errorhandler(self,typ):
        def reg(f): self.handler=f; return f
        return reg
    def get(self,path): return self.route(path,['GET'])
    def post(self,path): return self.route(path,['POST'])
    def send_static_file(self,name): return FileResponse(self.root/name,media_type='text/html')
    def route(self,path,methods):
        path=re.sub(r'<int:(\w+)>',r'{\1:int}',path)
        path=re.sub(r'<(\w+)>',r'{\1}',path)
        def reg(f):
            async def endpoint(req:ASGIRequest):
                config=self.config
                r=type('RequestView',(),{})()
                r.method=req.method
                r.headers=req.headers
                r.host_url=str(req.base_url)
                r.args=req.query_params
                r.remote_addr=req.client.host if req.client else None
                r.form=FormData([])
                r.files=FormData([])
                r.get_json=lambda: None
                cookie=config['SESSION_COOKIE_NAME']
                sid=req.cookies.get(cookie,'')
                sid=sid if re.fullmatch(r'[A-Za-z0-9_-]{32}',sid) else ''
                sess=Session(sid=sid) if sid else Session()
                handle=state.set({'request':r,'session':sess})
                try:
                    try:
                        self.before()
                        if req.method in ('POST','PUT','DELETE'):
                            import json
                            from python_multipart.exceptions import MultipartParseError
                            data=bytearray()
                            async for chunk in req.stream():
                                data.extend(chunk)
                                if len(data)>config['MAX_CONTENT_LENGTH']:
                                    abort(413,'첨부가 허용된 전체 크기를 초과했습니다.')
                            req._body=bytes(data)
                            typ=req.headers.get('content-type','')
                            if typ.startswith('multipart/form-data'):
                                try:
                                    async with req.form(max_files=3,max_fields=12,max_part_size=16384) as form:
                                        fields=[]; files=[]
                                        for key,item in form.multi_items():
                                            if isinstance(item,UploadFile):
                                                file=BytesIO(await item.read(3*1024*1024+1))
                                                file.filename=item.filename
                                                files.append((key,file))
                                            else: fields.append((key,item))
                                        r.form=FormData(fields); r.files=FormData(files)
                                except MultipartParseError: abort(400,'첨부 입력 형식이 올바르지 않습니다.')
                            elif typ.startswith('application/json'):
                                try:
                                    payload=json.loads(data)
                                    if not isinstance(payload,dict): raise ValueError()
                                except (ValueError,UnicodeError): abort(400,'요청 형식이 올바르지 않습니다.')
                                r.get_json=lambda:payload
                        resp=await run_in_threadpool(f,**req.path_params)
                    except HTTPException as e: resp=self.handler(e)
                    if isinstance(resp,tuple): resp,status=resp; resp.status_code=status
                    if sess.get('sid','')!=sid:
                        options=dict(httponly=True,secure=config['SESSION_COOKIE_SECURE'],samesite='strict',path='/')
                        if sess.get('sid'): resp.set_cookie(cookie,sess['sid'],max_age=604800 if sess.permanent else None,**options)
                        else: resp.delete_cookie(cookie,**options)
                    return self.after(resp)
                finally: state.reset(handle)
            self.asgi.add_api_route(path,endpoint,methods=methods,name=f.__name__)
            return f
        return reg
    def run(self,host,port,debug):
        import uvicorn
        uvicorn.run(self.asgi,host=host,port=port,proxy_headers=False,access_log=False)
