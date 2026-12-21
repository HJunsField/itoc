'use strict';
const BUILD='1.4.29';
const q=(s,r=document)=>r.querySelector(s);
const itPhone=()=>window.matchMedia?.('(max-width:640px), (max-width:860px) and (max-height:520px) and (pointer:coarse)')?.matches===true;
function scrollPhoneDetail(){
 if(!itPhone()||S.mode!=='staff'||!S.ticket)return;
 const panel=q('#staff-detail');if(!panel)return;
 panel.scrollIntoView({block:'start'});q('h2',panel)?.focus({preventScroll:true});
}
function syncPhoneViewport(){
 const vv=window.visualViewport, style=document.documentElement.style;
 if(!itPhone()||!vv||Math.abs(vv.scale-1)>.02){
  style.removeProperty('--it-phone-h');style.removeProperty('--it-phone-y');style.removeProperty('--it-phone-bottom');return;
 }
 const h=Math.round(vv.height), y=Math.round(vv.offsetTop);
 if(style.getPropertyValue('--it-phone-h')!==h+'px')style.setProperty('--it-phone-h',h+'px');
 if(style.getPropertyValue('--it-phone-y')!==y+'px')style.setProperty('--it-phone-y',y+'px');
 const bottom=Math.max(0,Math.round(window.innerHeight-vv.height-vv.offsetTop))+'px';
 if(style.getPropertyValue('--it-phone-bottom')!==bottom)style.setProperty('--it-phone-bottom',bottom);
}
window.addEventListener('resize',syncPhoneViewport,{passive:true});
window.visualViewport?.addEventListener('resize',syncPhoneViewport,{passive:true});
window.visualViewport?.addEventListener('scroll',syncPhoneViewport,{passive:true});
syncPhoneViewport();

const A=q('#app'), D=q('#dialog'), R=q('#request-dialog'), P=q('#floating-photo'), W=q('#staff-chat-window'), toast=q('#toast');
const fileURLs=new Map();
const offline=location.protocol==='file:';
const STAFF_ENTRY=location.pathname.replace(/\/$/,'')==='/staff'||(offline&&location.hash==='#staff');
if(!STAFF_ENTRY)document.documentElement.dataset.itocView='employee';
const glyph={
 sun:'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2m10-10 2-2',
 moon:'M20 15.4A8.5 8.5 0 0 1 8.6 4 8.5 8.5 0 1 0 20 15.4z',
 pencil:'m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4',
 lock:'M7 11V8a5 5 0 1 1 10 0v3M5 11h14v10H5z M12 15v2',

 brand:'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z M12 8v2m0 2v1m0 2v1',
 inbox:'M4 4h16v15H4z M4 13h5l2 3h2l2-3h5', map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
 chart:'M4 20h16 M7 16v-5 M12 16V7 M17 16V4', file:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
 plus:'M12 5v14 M5 12h14', send:'m3 4 18 8-18 8 4-8-4-8z M7 12h14', clip:'M20 11l-7 8a5 5 0 0 1-7-7l8-8a3 3 0 0 1 4 4l-8 9a1 1 0 0 1-2-2l7-7',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M12 7v5l3 2', check:'m5 12 4 4L19 6',
 arrow:'M5 12h14m-6-6 6 6-6 6', bell:'M5 17h14l-2-4V9a5 5 0 1 0-10 0v4z M10 20h4',
 home:'m3 10 9-7 9 7m-16 0v10h14V10', feedback:'M4 4h16v12H9l-5 4z M8 8h8m-8 4h5', history:'M4 4h16v16H4z M8 8h8m-8 4h8m-8 4h5',
 copy:'M8 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2 M6 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
 expand:'M6 6h12v12H6z', download:'M12 3v12m-4-4 4 4 4-4M5 20h14', zoom:'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M16 16l5 5 M6 10h8m-4-4v8', minus:'M5 12h14',
 close:'m6 6 12 12M6 18 18 6', dock:'M4 5h16v14H4z M14 5v14', restore:'M8 5h12v11 M4 8h12v11H4z',
 prev:'m15 5-7 7 7 7', next:'m9 5 7 7-7 7',
 logout:'M12 5H5v14h7 M10 12h11m-4-4 4 4-4 4'
};
const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyph[n]+'"/></svg>';
const h=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const code=n=>'IT-'+String(n).padStart(4,'0');
const when=t=>t?t.slice(5,16).replace('T',' '):'';
const dueLabel=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
const states={new:'미배정',assigned:'배정',active:'처리 중',waiting:'대기',done:'확인 대기',closed:'종결'};
const reportStates={draft:'초안',submitted:'검토 대기',returned:'반려',final:'확정'};
const chip=(s,m=states)=>'<span class="chip '+h(s)+'">'+h(m[s])+'</span>';
const btn=(action,label,cls='',ico='')=>'<button type="button" class="btn '+cls+'" data-act="'+action+'">'+(ico?icon(ico):'')+label+'</button>';
const iconBtn=(action,label,ico,cls='',pressed=null)=>'<button type="button" class="'+cls+'" data-act="'+action+'" title="'+h(label)+'" aria-label="'+h(label)+'"'+(pressed===null?'':' aria-pressed="'+pressed+'"')+'>'+icon(ico)+'</button>';
const title=(a,b)=>'<div class="panelhead"><h2>'+a+'</h2>'+(b?'<p class="muted sm">'+b+'</p>':'')+'</div>';
const empty=x=>'<p class="empty">'+x+'</p>';
const brand=()=>'<button class="brand" data-act="brand"><span class="mark">'+icon('brand')+'</span><span><b>ITOC</b><small>INFRA SUPPORT</small></span></button>';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const field=(label,name,ph='',opts='')=>'<label class="field">'+label+'<input name="'+name+'" placeholder="'+h(ph)+'" '+opts+'></label>';
let S={actor:null,demo:false,mode:STAFF_ENTRY?'staff':'guest',page:'queue',list:[],team:[],ticket:null,id:null,query:'',filter:'',mine:false,seats:[],seat:null,floor:'',reports:[],metrics:null,metricFrom:'',metricTo:'',metricPerson:null,feedbackHistory:[],operations:[],issues:{},issueFilter:'',seatQuery:''};
let navigation=0,files=[],toastTimer,polling=false,gallery=null;
let guestTrigger=null,live=null,liveView='',streamReady=false,pendingSync=false;
const panelPos={x:null,y:null,w:null,h:null,drag:null,mode:'dock',max:false};
let photoPan=null;
const staffChat={source:null,id:null,ready:false,pulling:false,newCount:0,readPending:new Map()};
const staffWindow={id:null,key:'',drafts:new Map(),rect:null,drag:null,space:null,free:false};

function notify(t){toast.textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.textContent='',4700)}
async function api(path,body){
 const options={credentials:'same-origin',cache:'no-store'};
 if(body!==undefined){options.method='POST';options.headers={'X-ITOC':'1'};if(!(body instanceof FormData)){options.headers['Content-Type']='application/json';body=JSON.stringify(body)}options.body=body}
 const res=await fetch('/api/'+path,options);
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'요청을 처리하지 못했습니다.');
 return result
}
function demoBadge(){return '<span class="build-badge" aria-label="실행 버전 '+BUILD+'">v'+BUILD+'</span>'+
 (S.demo?'<span class="demo">DEMO · 가상 데이터</span>':'')}
function ticketRow(t){
 return '<button type="button" class="ticketrow '+(t.id===S.id?'selected':'')+'" data-act="ticket:'+t.id+'"><span class="row between"><span class="mono sm muted">'+code(t.id)+'</span>'+chip(t.state)+'</span><strong>'+h(t.title)+'</strong><span class="row between muted sm"><span>'+h([operatorName(t.assignee,t.assignee_name)||t.dept||'담당자 배정 전',t.issue_label].filter(Boolean).join(' · '))+'</span><span>'+(t.unread?'새 메시지 '+t.unread:when(t.updated))+'</span></span></button>'
}
const queueStates=[
 ['all','전체',null],['new','미배정',['new']],['work','처리 중·대기',['assigned','active','waiting']],
 ['done','직원 확인 대기',['done']],['closed','종결',['closed']]
];
function matchesQueueState(t,key){
 if(!key||key==='all')return true;
 const states=queueStates.find(([id])=>id===key)?.[2];
 return states?states.includes(t.state):t.state===key;
}
function queueStatusCount(list,key){return list.filter(t=>matchesQueueState(t,key)).length}
function paintQueueStatus(){
 for(const button of document.querySelectorAll('[data-queue-status]')){
  const key=button.dataset.queueStatus;
  const value=String(queueStatusCount(S.list,key));
  if(button.lastElementChild?.textContent!==value)button.lastElementChild.textContent=value;
  button.setAttribute('aria-pressed',String((S.filter||'all')===key));
 }
}
function subset(list){const key=S.query.trim().toLowerCase();return list.filter(t=>matchesQueueState(t,S.filter)&&(!S.issueFilter||(S.issueFilter==='unclassified'?!t.issue:t.issue===S.issueFilter))&&(!S.mine||t.assignee===S.actor?.id)&&(!key||[t.title,t.dept,t.name,t.issue_label,operatorName(t.assignee,t.assignee_name),code(t.id)].some(x=>String(x||'').toLowerCase().includes(key))))}
function renderList(){
 const el=q('#ticket-list');if(!el)return;
 const list=S.mode==='staff'?(S.page==='collab'?openRequests():subset(S.list)):S.list;
 el.innerHTML=list.map(S.mode==='staff'&&S.page==='collab'?collabRow:ticketRow).join('')||empty(S.page==='collab'?'열려 있는 피드백 요청이 없습니다.':S.mode==='staff'?'조건에 맞는 요청이 없습니다.':'이 브라우저에서 열어 본 요청이 없습니다.');
 if(S.mode==='staff'&&S.page==='collab')paintCollabHistory();
}
const wire='<svg class="wire" viewBox="0 0 560 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="g" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0v22" fill="none" stroke="#94b0ff" stroke-opacity=".16"/></pattern><linearGradient id="f"><stop stop-color="#3d6aff" stop-opacity="0"/><stop offset="1" stop-color="#3d6aff" stop-opacity=".38"/></linearGradient></defs><path fill="url(#g)" d="M0 0h560v260H0z"/><path fill="url(#f)" d="M0 0h560v260H0z"/><g fill="none" stroke="#a8c4ff" stroke-width="1.6"><path opacity=".55" d="M70 202h98l54-56h110m80-28h56l46-46h46m-148 90h44l42 42h62M94 87h114l28 28h96"/><path d="M326 97h113v23a12 12 0 1 0 0 24v23H326v-23a12 12 0 1 0 0-24z" fill="#2e56b1"/><path opacity=".8" stroke-dasharray="4 5" d="M401 101v61"/><path d="m349 132 10 10 19-21"/></g><g fill="#bdd2ff"><circle cx="168" cy="202" r="4"/><circle cx="208" cy="87" r="4"/><circle cx="514" cy="72" r="4"/><circle cx="498" cy="204" r="4"/></g></svg>';
function portal(){
 return '<header class="portalbar"><button type="button" class="brand" data-act="brand" aria-label="IT 지원 센터 홈"><span class="mark">'+icon('brand')+'</span><span><b>ITOC</b><small>IT 지원</small></span></button><div class="row">'+demoBadge()+'</div></header><main class="portal employee-portal" id="main">'+
 '<section class="employee-intro"><h1>IT 지원 요청</h1></section>'+
 '<div class="portalgrid"><section class="panel">'+title('새 요청')+
 '<form class="stack newform compact-intake" id="intake"><div class="formgrid">'+field('이름 *','name','홍길동','required maxlength="80" autocomplete="name"')+field('부서 *','dept','운영팀','required maxlength="80"')+field('전화번호 (선택)','phone','내선 204','maxlength="40" inputmode="tel"')+'</div>'+
 '<label class="field">요청 내용 *<textarea name="body" required maxlength="4000" placeholder="예: 3층 회의실 모니터가 연결되지 않아요."></textarea></label>'+
 '<div class="row between"><label class="upload">'+icon('clip')+' 사진 첨부<input type="file" id="files" multiple accept="image/png,image/jpeg,image/webp"></label><small class="sm">3장 · 장당 3 MB · 붙여넣기 가능</small></div><div class="filelist" id="filelist"></div>'+
 '<details class="contact-options"><summary>개인 브라우저 저장 옵션</summary><div class="stack"><label class="check"><input name="contactSave" type="checkbox">신청자 정보 기억하기</label><label class="check"><input name="remember" type="checkbox" value="1">7일간 이 브라우저에서 내 요청 조회하기</label><button class="plain" type="button" data-act="forget">저장한 정보 지우기</button></div></details>'+
 '<div class="row between"><small>비밀번호와 인증코드는 입력하지 마세요.</small><button class="btn primary" type="submit">'+icon('send')+' 요청 보내기</button></div></form></section>'+
 '<aside class="panel employee-requests">'+title('내 요청')+
 '<div id="ticket-list" class="ticketlist employee-ticketlist"></div><hr class="divider"><div class="row between">'+btn('recover','요청번호로 조회','','arrow')+
 (S.list.length?'<button type="button" class="plain" data-act="end">조회 종료</button>':'')+'</div></aside></div>'+
 '<p class="foot">ITOC / 인프라 지원 센터'+(S.demo?' · 가상 데이터 환경':'')+'</p></main>'
}
function guestDetail(){
 return '<div class="request-title row between"><h2 id="request-title">내 요청 '+(S.ticket?code(S.ticket.id):'')+'</h2>'+btn('close-request','닫기')+'</div><section id="guest-detail">'+(S.ticket?detail(S.ticket,false):'')+'</section>'
}
function showGuestTicket(trigger=null){
 if(S.mode!=='guest'||!S.ticket)return;
 if(trigger)guestTrigger=trigger;
 R.innerHTML=guestDetail();
 if(!R.open)R.showModal();
 const tl=q('#timeline',R);if(tl)tl.scrollTop=tl.scrollHeight;
}
R.addEventListener('close',()=>{
 ++navigation;S.id=null;S.ticket=null;R.innerHTML='';
 if(guestTrigger?.isConnected)guestTrigger.focus();guestTrigger=null;renderList();
});
const pages=[['queue','요청 센터','inbox'],['collab','협업 센터','feedback'],['seats','IP 대장 · 위치맵','map'],['metrics','팀 실적','chart'],['reports','보고서','file'],['operations','운영 이력','history']];
let staffTheme='light',profilePreviewUrl='';
try{if(localStorage.getItem('itoc-staff-theme')==='dark')staffTheme='dark'}catch(_){}
function syncStaffTheme(){
 document.body.setAttribute('data-staff-theme',S.mode==='staff'?staffTheme:'light');
}
function themeControl(){
 const dark=staffTheme==='dark';
 return iconBtn('staff-theme',dark?'라이트 모드로 전환':'다크 모드로 전환',dark?'moon':'sun','staff-theme-toggle',dark);
}
function staffAvatar(src,name){
 return '<span class="avatar staff-avatar">'+(src?'<img src="'+h(src)+'" alt="">':h(Array.from(name||'?')[0]))+'</span>';
}
const operatorProfile=id=>id?S.team.find(person=>person.id===id):null;
const profileLabel=person=>person?.name?(person.real_name&&person.real_name!==person.name?person.name+' ('+person.real_name+')':person.name):'';
const operatorName=(id,fallback='')=>profileLabel(operatorProfile(id))||fallback;
const assignmentLabel=person=>profileLabel(person)+(S.team.some(x=>x.id!==person.id&&profileLabel(x)===profileLabel(person))?' · '+person.id:'');
function operatorBadge(id,fallback=''){
 const profile=operatorProfile(id),name=profile?.name||fallback;
 return '<span class="operator-badge">'+(profile?staffAvatar(profile.photo_url,name):'')+
     '<span class="operator-name">'+h(profileLabel(profile)||name)+'</span></span>';
}
function applyTeam(team){
 const changed=JSON.stringify(S.team)!==JSON.stringify(team);
 if(!changed)return false;
 S.team=team;
 const self=operatorProfile(S.actor?.id);
 if(self&&JSON.stringify(S.actor)!==JSON.stringify(self)){
  S.actor=self;
  const rail=q('.railfoot');if(rail)rail.innerHTML=profileButton();paintHsfProfile();
 }
 if(D.open){
  const select=q('#assign-person',D);
  if(select?.options)for(const option of select.options){
   const person=operatorProfile(option.value);if(person)option.textContent=assignmentLabel(person);
  }
  const profile=q('#assign-profile',D);
  if(profile&&select)profile.innerHTML=operatorBadge(select.value);
 }
 if(S.page==='reports')for(const label of document.querySelectorAll('[data-report-author]')){
  label.textContent=operatorName(label.dataset.reportAuthor,label.dataset.reportAuthor);
 }
 return true;
}
function profileButton(){
 return '<div class="hsf-profile-row"><button type="button" class="hsf-profile-id hsf-profile-edit" data-act="profile" aria-label="'+h(profileLabel(S.actor))+' · 내 프로필 편집" title="'+h(profileLabel(S.actor))+' · 프로필 편집">'+
        staffAvatar(S.actor.photo_url,S.actor.name)+'<span class="profile-identity"><b>'+h(profileLabel(S.actor))+'</b><small>'+
        (S.actor.role==='lead'?'인프라 팀장':'인프라 담당자')+'</small></span></button></div>';
}
function profileDialog(){
 if(!S.actor)return;
 formDialog('내 프로필 편집','<div class="profile-preview row" id="profile-preview">'+staffAvatar(S.actor.photo_url,S.actor.name)+'</div>'+
  field('닉네임','name','','required maxlength="80" id="profile-name" value="'+h(S.actor.name)+'"')+
  '<p class="profile-legal sm"><b>본명</b> '+h(S.actor.real_name||'미등록 · 서버 관리자에게 등록을 요청하세요.')+'</p>'+
  '<label class="field">프로필 사진<input id="profile-photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
  '<p class="sm muted">PNG, JPG, WebP · 최대 8 MB</p>'+
  (S.actor.photo_url?'<label class="check"><input id="profile-remove" type="checkbox" name="remove_photo" value="1">현재 사진 지우기</label>':'')+
  '<p class="sm muted">운영자에게는 닉네임과 본명이 함께 보입니다. 이 화면에서는 본명을 변경할 수 없어요.</p>','profile-form','저장',btn('logout','로그아웃','','logout'));
 (itPhone()?q('[data-act="close-dialog"]',D):q('#profile-name',D))?.focus({preventScroll:true});
}
function clearProfilePreview(){
 if(profilePreviewUrl){URL.revokeObjectURL(profilePreviewUrl);profilePreviewUrl=''}
}
D.addEventListener('close',clearProfilePreview);
function paintProfilePreview(){
 const box=q('#profile-preview',D);
 if(box)box.innerHTML=staffAvatar(q('#profile-remove',D)?.checked?'':(profilePreviewUrl||S.actor?.photo_url),q('#profile-name',D)?.value||S.actor?.name);
}
async function prepareAvatar(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('8 MB 이하 PNG, JPG, WebP만 선택해 주세요.');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;
  try{await image.decode()}catch(_){throw Error('사진을 읽을 수 없습니다. 다른 파일을 선택해 주세요.')}
  const size=Math.min(image.naturalWidth,image.naturalHeight);
  if(!size)throw Error('사진 크기를 확인할 수 없습니다.');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  canvas.getContext('2d').drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,256,256);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('사진을 변환하지 못했습니다.');
  return blob;
 }finally{URL.revokeObjectURL(url)}
}
const noticeLabels={intake:'새 요청 접수',assigned:'내게 배정된 요청',reply:'직원 답장',returned:'직원 추가 확인 요청',
 feedback_request:'동료 피드백 요청',feedback_reply:'동료 피드백 답변'};
const noticeGlyphs={intake:'inbox',assigned:'check',reply:'feedback',returned:'history',feedback_request:'feedback',feedback_reply:'feedback'};
let inbox=null,inboxRevision=0,inboxOpen=false;
function notificationLabel(){return inbox?.unread?'알림, 읽지 않은 알림 '+inbox.unread+'건':'알림'}
function notificationButtonBody(){
 const count=inbox?.unread||0;
 const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14l-2-4V9a5 5 0 1 0-10 0v4z"/><path class="bell-clapper" d="M10 20h4"/></svg>';
 return '<span class="notice-emblem" aria-hidden="true"><span class="notice-glyph">'+bell+
  '</span><svg class="notice-vibration" viewBox="0 0 22 8" fill="none"><path d="M6 1.3Q11 4.7 16 1.3"/>'+
  '<path d="M2 3.2Q11 9.2 20 3.2"/></svg></span>'+
  (count?'<span class="notice-count" aria-hidden="true">'+(count>99?'99+':count)+'</span>':'');
}
function notificationButton(){
 return '<button type="button" class="notice-toggle" data-act="notifications" data-unread="'+Boolean(inbox?.unread)+
  '" aria-label="'+h(notificationLabel())+'" title="알림" aria-haspopup="dialog">'+notificationButtonBody()+'</button>';
}
function paintNoticeBell(){
 const bell=q('[data-act="notifications"]');if(!bell)return;
 bell.setAttribute('aria-label',notificationLabel());
 bell.setAttribute('data-unread',String(Boolean(inbox?.unread)));
 bell.innerHTML=notificationButtonBody();
}
function inboxRows(){
 const rows=inbox?.items||[];
 return rows.length?'<ul class="notice-list">'+rows.map(n=>'<li><button type="button" class="notice-row" data-act="notice:'+n.id+'" data-unread="'+(!n.seen)+'">'+
  '<span class="notice-kind-icon">'+icon(noticeGlyphs[n.kind]||'bell')+'</span><span class="notice-copy"><strong>'+h(noticeLabels[n.kind]||'티켓 알림')+
  '</strong><span>'+h(code(n.tid)+' · '+n.title)+'</span></span><span class="notice-time"><time datetime="'+h(n.created)+'">'+when(n.created)+'</time>'+
  (!n.seen?'<span class="notice-unseen">미확인</span>':'')+'</span></button></li>').join('')+'</ul>':
  empty('아직 받은 알림이 없습니다.');
}
function paintInbox(){
 if(!inboxOpen||!D.open)return;
 const list=q('#notice-rows',D),summary=q('#notice-total',D),readAll=q('[data-act="notice-read-all"]',D);
 if(!list||!summary||!readAll)return;
 const scroll=list.scrollTop,focus=document.activeElement?.getAttribute('data-act');
 summary.textContent=inbox?.unread?'읽지 않은 알림 '+inbox.unread+'건':'읽지 않은 알림 없음';
 readAll.disabled=!inbox?.unread;
 list.innerHTML=inboxRows();
 list.scrollTop=scroll;
 if(focus?.startsWith('notice:')&&/^notice:[0-9]+$/.test(focus))q('[data-act="'+focus+'"]',list)?.focus({preventScroll:true});
}
function applyInbox(next){
 if(!next||!Array.isArray(next.items)||!Number.isInteger(next.unread))return;
 const previous=inbox,last=previous?.items[0]?.id||0,latest=next.items[0]?.id||0;
 if(latest<last||(previous&&latest===last&&next.unread>previous.unread))return;
 const incoming=previous&&next.items.find(n=>!n.seen&&n.id>last);
 if(previous&&JSON.stringify(previous)===JSON.stringify(next))return;
 inbox=next;
 if(incoming){
  if(!inboxOpen)notify(noticeLabels[incoming.kind]||'새 알림이 도착했습니다.');
 }
 paintNoticeBell();paintInbox();
}
function openInbox(){
 if(S.mode!=='staff'||!S.actor)return;
 inboxOpen=true;
 D.classList.add('notice-dialog');D.setAttribute('aria-label','알림');
 D.innerHTML='<section class="stack"><div class="row between"><h2>알림</h2>'+iconBtn('close-dialog','알림 닫기','close','btn notice-close')+
  '</div><div class="row between notice-summary"><span id="notice-total" class="sm muted" role="status"></span>'+
  btn('notice-read-all','모두 읽음','notice-read-all')+'</div><div id="notice-rows" tabindex="0" aria-label="최근 알림 40건"></div></section>';
 D.showModal();paintInbox();q('[data-act="close-dialog"]',D)?.focus();
}
async function readNotice(payload){
 const revision=++inboxRevision;
 const next=await api('notifications/read',payload);
 if(revision===inboxRevision&&S.actor){applyInbox(next);void syncData()}
}
function legacyStaffPage(){
 const page=pages.find(p=>p[0]===S.page);
 const nav=pages.filter(p=>p[0]!=='operations'||S.actor.role==='lead').map(([key,label,ic])=>'<button class="nav '+(S.page===key?'current':'')+'" '+(S.page===key?'aria-current="page"':'')+' data-act="page:'+key+'">'+icon(ic)+label+(key==='collab'?'<span id="collab-count" class="nav-count">'+openRequests().length+'</span>':'')+'</button>').join('');
 return '<div class="frame"><aside class="rail">'+brand()+'<nav aria-label="운영 메뉴" class="navgroup"><div class="navcaption">운영 메뉴</div>'+nav+'</nav><div class="grow"></div><div class="railfoot">'+profileButton()+'</div></aside><div class="mainarea"><header class="headbar row between"><span>인프라팀 <b> / </b> '+page[1]+'</span><div class="row">'+demoBadge()+themeControl()+notificationButton()+btn('logout','로그아웃','','logout')+'</div></header><main class="workspace" id="main"><div class="eyebrow">OPERATIONS / 0'+(pages.indexOf(page)+1)+'</div><h1>'+page[1]+'</h1>'+({queue,collab,seats,metrics,reports,operations}[S.page])()+'</main></div></div>'
}
let phonePane='list';
function emberPhone(){return itPhone()&&document.documentElement.dataset.design==='ember'}
function paintPhonePane(pane){
 phonePane=pane;
 const flow=q('.it-mobile-flow');
 if(flow)flow.dataset.phonePane=pane;
}
function emberTabs(){
 const groups=[[['queue','요청','inbox'],['collab','협업','feedback']],[['seats','위치맵','map']],[['metrics','실적','chart'],['reports','보고서','file']]];
 return '<nav class="it-mobile-tabs" aria-label="Ember 빠른 메뉴">'+groups.map(group=>{
  const current=group.find(p=>p[0]===S.page), [id,label,ico]=current||group[0];
  const other=current&&group.find(p=>p[0]!==id);
  return '<a href="#/'+(other?other[0]:id)+'"'+(current?' aria-current="page"':'')+
   (other?' aria-label="'+label+' · 한 번 더 눌러 '+other[1]+'으로 전환"':'')+
   '>'+icon(ico)+'<span>'+label+'</span></a>';
 }).join('')+
  '<button type="button" class="it-more" aria-haspopup="dialog" data-act="phone-more"'+(S.page==='operations'?' aria-current="page"':'')+'>'+
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg><span>더보기</span></button></nav>';
}
function openPhoneMore(){
 if(!emberPhone()||!S.actor||D.open)return;
 const who=profileLabel(S.actor), role=S.actor.role==='lead'?'인프라 팀장':'인프라 담당자';
 const option=(act,body,text,sub='')=>'<button class="it-account-option" type="button" data-act="'+act+'">'+body+'<span><b>'+h(text)+'</b>'+(sub?'<small>'+h(sub)+'</small>':'')+'</span></button>';
 D.innerHTML='<section class="stack it-phone-more"><header class="row between"><h2>더보기</h2>'+iconBtn('close-dialog','닫기','close','btn')+'</header>'+
   option('profile',staffAvatar(S.actor.photo_url,S.actor.name),who,role+' · 프로필 편집')+
   (S.actor.role==='lead'?option('phone-operations',icon('history'),'운영 이력'):'')+'</section>';
 D.setAttribute('aria-label','더보기');D.showModal();
}
function staffPage(){
 if(!window.HN)return legacyStaffPage();
 const page=pages.find(p=>p[0]===S.page);
 return '<div class="frame hsf-app-frame"><main class="workspace'+(S.page==='queue'?' queue-screen':'')+'" id="main"><div class="hsf-pagehead">'+
 '<div><h1>'+page[1]+'</h1></div>'+
 '<div class="row hsf-product-actions">'+demoBadge()+'</div></div>'+
 ({queue,collab,seats,metrics,reports,operations}[S.page])()+'</main>'+emberTabs()+'</div>';
}

function issueChoices(selected,all=false){
 return (all?'<option value="">전체 이슈 유형</option><option value="unclassified" '+(selected==='unclassified'?'selected':'')+'>미분류</option>':'<option value="">미분류</option>')+Object.entries(S.issues).map(([id,label])=>'<option value="'+h(id)+'" '+(id===selected?'selected':'')+'>'+h(label)+'</option>').join('');
}
function issuePanel(t){
 const matches=t.issue?S.list.filter(x=>x.id!==t.id&&x.issue===t.issue&&x.done_at&&x.solution).sort((a,b)=>b.done_at.localeCompare(a.done_at)).slice(0,3):[];
 return matches.length?'<details class="related related-collapsible"><summary>비슷한 처리 사례 '+matches.length+'건</summary>'+matches.map(x=>'<button type="button" class="related-item" data-act="jump-ticket:'+x.id+'"><span class="row between"><strong>'+h(x.title)+'</strong><small class="mono">'+code(x.id)+'</small></span><span>'+h(x.solution.length>130?x.solution.slice(0,130)+'…':x.solution)+'</span></button>').join('')+'</details>':'';
}
function queue(){
 const statuses=queueStates.map(([id,label])=>'<button type="button" class="metric" data-act="queue-status:'+id+
  '" data-queue-status="'+id+'" aria-controls="ticket-list" aria-pressed="'+((S.filter||'all')===id)+'">'+
  '<span class="metric-label">'+label+'</span><strong>'+queueStatusCount(S.list,id)+'</strong></button>').join('');
 return '<div class="kpis queue-kpis" role="group" aria-label="요청 상태 필터">'+statuses+'</div>'+
  '<div class="console it-mobile-flow" data-phone-pane="'+phonePane+'"><section class="panel queue-panel">'+
  '<div class="queue-panel-head"><h2>요청 목록</h2></div>'+
  '<div class="queue-list-filters"><div class="issue-filter"><select id="issue-filter" aria-label="이슈 유형">'+issueChoices(S.issueFilter,true)+'</select></div>'+
  '<div class="queue-search-tools"><input type="search" id="query" aria-label="요청 검색" placeholder="제목, 부서, 번호" value="'+h(S.query)+'">'+
  '<label class="check queue-mine"><input type="checkbox" id="mine" '+(S.mine?'checked':'')+'>내 담당 요청만</label></div></div>'+
  '<div class="ticketlist" id="ticket-list"></div></section><section id="staff-detail">'+btn('phone-ticket-list','목록으로','it-phone-back')+
  (S.ticket?detail(S.ticket,true):'<div class="panel">'+empty('요청 목록에서 티켓을 선택해 주세요.')+'</div>')+'</section></div>'
}
function openRequests(){return S.list.filter(t=>t.feedback&&['active','waiting'].includes(t.state)).sort((a,b)=>b.feedback.created.localeCompare(a.feedback.created)||b.feedback.id-a.feedback.id)}
function collabRow(t){
 const info=t.feedback;
 return '<button type="button" class="ticketrow '+(t.id===S.id?'selected':'')+'" data-act="ticket:'+t.id+'"><span class="row between"><span class="mono sm muted">'+code(t.id)+'</span><span class="chip active">답변 '+info.replies+'</span></span><strong>'+h(t.title)+'</strong><span class="collab-excerpt">'+h(info.question)+'</span><span class="row between sm muted"><span>'+operatorBadge(info.requester,info.requester_name)+'</span><span>'+when(info.created)+'</span></span></button>'
}
function collabFeedbackRows(){
 if(S.mode!=='staff'||!S.actor)return [];
 return S.feedbackHistory.map(p=>({...p,author:operatorName(p.uid,p.author)}));
}
function paintCollabHistory(){
 const panel=q('#collab-feedback-history');
 if(!panel)return;
 const rows=collabFeedbackRows(), signature=JSON.stringify(rows);
 if(panel.dataset.rows===signature)return;
 panel.dataset.rows=signature;
 q('summary',panel).textContent='피드백 내역 ('+rows.length+'건)';
 q('.it-history-rows',panel).innerHTML=rows.length?'<ul class="phone-feedback-items">'+rows.map(x=>
  '<li><div class="row between it-history-meta"><b>'+h(x.author)+'</b><time class="sm muted" datetime="'+h(x.created)+'">'+h(metricLocalTime(x.created))+'</time></div>'+
  '<p class="metric-feedback-body">'+h(x.body)+'</p>'+btn('collab-history-ticket:'+x.tid,h(code(x.tid)+' · '+x.title))+'</li>').join('')+
  '</ul>':empty('등록된 피드백 답변이 없습니다.');
}
function collab(){
 return '<div class="console it-mobile-flow" data-phone-pane="'+phonePane+'"><section class="panel">'+title('피드백 요청')+'<div id="ticket-list" class="ticketlist"></div><details class="it-collab-history" id="collab-feedback-history" open><summary>피드백 내역</summary><div class="it-history-rows"></div></details></section><section id="staff-detail">'+btn('phone-ticket-list','목록으로','it-phone-back')+(S.ticket?detail(S.ticket,true):'<div class="panel">'+empty('왼쪽에서 협업 요청을 선택하세요.')+'</div>')+'</section></div>'
}
function operations(){
 const rows=S.operations||[];
 return '<div class="panel hsf-operations">'+title('최근 활동','팀장 전용 · '+rows.length+'건')+
 (rows.length?'<div class="stack history-stack">'+rows.map(x=>'<details class="history-item"><summary><span><b>'+(x.kind==='ticket'?code(x.ref):'보고서 #'+x.ref)+'</b> · '+h(x.action)+'</span><small>'+h(x.created.slice(5,16).replace('T',' '))+' · 기록 '+x.total+'건</small></summary><div class="history-body"><div class="row between"><b class="sm">최근 '+x.events.length+'건</b>'+(x.kind==='ticket'?btn('jump-ticket:'+x.ref,'티켓 열기'):'')+'</div><ul>'+
 x.events.map(e=>'<li><b>'+h(e.action)+'</b><span class="sm muted">'+h(e.actor)+' · '+h(e.created.slice(5,16).replace('T',' '))+'</span></li>').join('')+'</ul></div></details>').join('')+'</div>':empty('아직 기록된 작업이 없습니다.'))+'</div>'
}
function canRemoveChatPost(post,actor){
 return Boolean(actor?.id&&['agent','note'].includes(post?.side)&&post.author_uid===actor.id&&!post.deleted_at);
}
function postHTML(posts,isStaff=S.mode==='staff'){
 const tags={note:'내부 메모','feedback-request':'피드백 요청 (내부)','feedback-reply':'피드백 답변 (내부)',feedback:'협업 기록 (내부)'};
 return posts.filter(x=>!x.deleted_at).map(x=>'<div class="bubble '+h(x.side)+(isStaff&&['note','feedback-reply'].includes(x.side)&&S.actor?.id&&x.author_uid===S.actor.id?' self-note':'')+'">'+(x.side==='event'?'':'<div class="post-meta"><b>'+
   (isStaff&&x.author_uid?operatorBadge(x.author_uid,x.author):h(x.author))+'</b>'+
   (tags[x.side]?'<span class="post-type">'+tags[x.side]+'</span>':'')+'<span class="muted sm">'+when(x.created)+'</span>'+
   (isStaff&&canRemoveChatPost(x,S.actor)?'<button type="button" class="post-delete" title="'+(x.side==='note'?'내부 메모 삭제':'보낸 메시지 삭제')+'" aria-label="'+(x.side==='note'?'내부 메모 삭제':'보낸 메시지 삭제')+'" data-act="staff-chat-delete:'+h(x.id)+'">삭제</button>':'')+'</div>')+
   '<p>'+h(x.body)+'</p></div>').join('');
}
function usesFeedbackReply(t){return Boolean(S.actor&&t?.feedback&&t.assignee!==S.actor.id&&['active','waiting'].includes(t.state))}
function chatForm(isStaff,owner,feedbackId=null){
 if(isStaff&&feedbackId)return '<form class="compose" id="chat"><div class="compose-field" data-private="true">'+
  '<input type="hidden" name="feedback_id" value="'+h(feedbackId)+'"><input name="body" required maxlength="4000" aria-label="피드백 답변" placeholder="피드백 답변 입력">'+
  '<span class="compose-mode compose-mode-fixed" title="직원에게 보이지 않습니다.">'+icon('lock')+' 피드백 답변</span></div>'+
  '<button class="btn primary" type="submit">'+icon('send')+' 답변 보내기</button></form>';
 const fixedNote=isStaff&&!owner;
 const memo=fixedNote?'<input type="hidden" name="note" value="on"><span class="compose-mode compose-mode-fixed" title="직원에게 보이지 않습니다.">'+icon('lock')+' 내부 메모</span>':
   isStaff?'<label class="compose-mode" title="켜면 직원에게 보이지 않는 내부 메모가 됩니다."><input id="compose-note" type="checkbox" name="note" aria-label="내부 메모, 직원에게 보이지 않음"><span>'+icon('lock')+' 내부 메모</span></label>':'';
 return '<form class="compose" id="chat"><div class="compose-field" data-private="'+fixedNote+'"><input name="body" required maxlength="4000" aria-label="'+(fixedNote?'내부 메모':'메시지')+
  '" placeholder="'+(fixedNote?'직원에게 보이지 않는 메모':'메시지 보내기')+'">'+memo+'</div><button class="btn '+(fixedNote?'memo-submit':'primary')+
  '" type="submit">'+icon(fixedNote?'lock':'send')+' '+(fixedNote?'메모 저장':'보내기')+'</button></form>';
}
function isPrivateChat(form){
 const flag=form&&q('input[name="note"]',form);
 return Boolean(flag&&(flag.type==='hidden'||flag.checked));
}
function paintChatMode(form){
 if(!form)return;
 if(q('input[name=feedback_id]',form)?.value)return;
 const internal=isPrivateChat(form),field=q('.compose-field',form),editor=q('input[name=body]',form),button=q('button[type=submit]',form);
 if(!field||!editor||!button)return;
 field.setAttribute('data-private',String(internal));
 editor.placeholder=internal?'직원에게 보이지 않는 메모':'메시지 보내기';
 editor.setAttribute('aria-label',internal?'내부 메모':'메시지');
 button.classList.toggle('memo-submit',internal);button.classList.toggle('primary',!internal);
 button.innerHTML=internal?icon('lock')+' 메모 저장':icon('send')+' 보내기';
}
function chatContents(t,isStaff){
 const composer=t.state!=='closed'&&t.assignee_name?chatForm(isStaff,t.assignee===S.actor?.id,usesFeedbackReply(t)?t.feedback.id:null):
    '<p class="muted sm">'+(t.state==='closed'?'종결된 요청입니다.':'담당자 배정 전에는 대화를 보낼 수 없습니다.')+'</p>';
 return '<div class="timeline" id="timeline" aria-label="대화 및 처리 기록" tabindex="0">'+postHTML(t.posts,isStaff)+'</div>'+
  (isStaff?'<button class="btn chat-new" type="button" data-act="chat-latest" id="chat-latest" hidden>최신 메시지로 이동</button>':'')+composer;
}
function staffWindowFront(on){
 W.classList.toggle('work-front',on);
 P.classList.toggle('work-front',!on);
}
W.addEventListener('pointerdown',()=>{staffWindowFront(true);markStaffChatIfVisible()});
P.addEventListener('pointerdown',()=>{if(staffWindow.id)staffWindowFront(false)});
// When photos are docked, reserve their lane during an edge drag too.
function staffChatBounds(){
 const dock=!staffWindow.free&&document.body.classList.contains('photo-docked'), stacked=dock&&innerWidth<=770;
 const lane=dock&&!stacked?innerWidth-clamp(innerWidth*.26,280,435):innerWidth;
 return {left:8,top:8,right:lane-8,bottom:(stacked?innerHeight*.66:innerHeight)-8};
}
function staffChatSpace(){
 const dock=document.body.classList.contains('photo-docked');
 return dock?(innerWidth<=770?'stacked':'side'):'full';
}
function chatRect(){
 const r=W.getBoundingClientRect();
 return {left:r.left,top:r.top,width:W.offsetWidth,height:W.offsetHeight};
}
function resizeChatRect(r,edge,dx,dy){
 const b=staffChatBounds(), minW=Math.min(330,b.right-b.left),minH=Math.min(235,b.bottom-b.top);
 const width=clamp(r.width,minW,b.right-b.left),height=clamp(r.height,minH,b.bottom-b.top);
 let left=clamp(r.left,b.left,b.right-width),top=clamp(r.top,b.top,b.bottom-height);
 let right=left+width,bottom=top+height;
 if(edge.includes('e'))right=clamp(right+dx,left+minW,b.right);
 if(edge.includes('s'))bottom=clamp(bottom+dy,top+minH,b.bottom);
 if(edge.includes('w'))left=clamp(left+dx,b.left,right-minW);
 if(edge.includes('n'))top=clamp(top+dy,b.top,bottom-minH);
 return {left,top,width:right-left,height:bottom-top};
}
function setStaffChatRect(r){
 const line=q('#timeline',W),atEnd=line&&line.scrollHeight-line.scrollTop-line.clientHeight<36;
 staffWindow.rect=r;
 for(const prop of ['width','height','left','top'])W.style[prop]=r[prop]+'px';
 W.classList.add('is-sized');
 if(atEnd)line.scrollTop=line.scrollHeight;
}
function endStaffChatDrag(){
 if(!staffWindow.drag)return;
 const {id}=staffWindow.drag;staffWindow.drag=null;
 if(W.hasPointerCapture?.(id))W.releasePointerCapture(id);
 W.classList.remove('is-resizing','is-moving');
}
function resetStaffChatSize(){
 endStaffChatDrag();staffWindow.rect=null;staffWindow.free=false;
 W.classList.remove('is-sized');
 for(const prop of ['width','height','left','top'])W.style.removeProperty(prop);
}
function layoutStaffChat(){
 if(!staffWindow.id)return;
 const space=staffChatSpace();
 if(space!==staffWindow.space){staffWindow.space=space;if(!staffWindow.free){resetStaffChatSize();return}}
 if(staffWindow.rect)setStaffChatRect(resizeChatRect(staffWindow.rect,'',0,0));
}
W.addEventListener('pointerdown',e=>{
 const edge=e.target.closest('[data-chat-edge]')?.dataset.chatEdge;
 const move=!edge&&e.target.closest('[data-chat-grab]')&&!e.target.closest('button,a');
 if((!edge&&!move)||e.button!==0||staffWindow.drag)return;
 staffWindow.drag={id:e.pointerId,edge,rect:chatRect(),x:e.clientX,y:e.clientY};
 W.classList.add(move?'is-moving':'is-resizing');W.setPointerCapture(e.pointerId);e.preventDefault();
});
W.addEventListener('pointermove',e=>{
 const d=staffWindow.drag;
 if(d?.id!==e.pointerId)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(!d.edge){
  if(!d.moved&&Math.hypot(dx,dy)<4)return;
  d.moved=true;staffWindow.free=true;
  setStaffChatRect(resizeChatRect({...d.rect,left:d.rect.left+dx,top:d.rect.top+dy},'',0,0));
 }else setStaffChatRect(resizeChatRect(d.rect,d.edge,dx,dy));
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])W.addEventListener(event,e=>{
 if(staffWindow.drag?.id===e.pointerId)endStaffChatDrag();
});
W.addEventListener('keydown',e=>{
 if(!e.target.closest('button[data-chat-edge]'))return;
 const delta={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
 if(!delta)return;
 e.preventDefault();setStaffChatRect(resizeChatRect(chatRect(),'se',...delta));
});
function staffChatHandles(){
 return resizeEdges.map(edge=>edge==='se'?
  '<button type="button" class="chat-resize edge-se" data-chat-edge="se" aria-label="대화창 크기 조절: 방향키 사용" title="창 크기 조절 (방향키)"></button>':
  '<span class="chat-resize edge-'+edge+'" data-chat-edge="'+edge+'" aria-hidden="true"></span>').join('');
}

function staffDraftKey(tid,feedbackId){return tid+':'+(feedbackId||'chat')}
function saveStaffDraft(){
 if(!staffWindow.id)return;
 const form=q('#chat',W),input=form&&q('input[name=body]',form);
 const key=staffDraftKey(staffWindow.id,q('input[name=feedback_id]',form||W)?.value);
 if(input?.value)staffWindow.drafts.set(key,{value:input.value,from:input.selectionStart,to:input.selectionEnd,private:isPrivateChat(form)});
 else if(form)staffWindow.drafts.delete(key);
}
function currentChatLauncher(root=document){
 return q((itPhone()?'.it-phone-ticket-actions':'.ticket-chat-actions')+' [data-act="staff-chat-open"]',root);
}
function setChatLauncher(open){
 document.querySelectorAll('[data-act="staff-chat-open"]').forEach(button=>button.setAttribute('aria-expanded',String(open)));
}
function closeStaffWindow(focus=false){
 if(!staffWindow.id)return;
 saveStaffDraft();resetStaffChatSize();staffWindow.id=null;staffWindow.key='';W.hidden=true;W.innerHTML='';
 W.classList.remove('work-front');setChatLauncher(false);
 if(focus)currentChatLauncher()?.focus();
}
function storedPhotoEntries(t){
 return (t?.files||[]).map(f=>{const url='/api/file/'+encodeURIComponent(f.id)+'?view='+S.mode;
  return {name:f.name,src:url+'&preview=1',download:url};});
}
function mountChatPhotos(t){
 if(S.mode!=='staff'||!S.actor||t?.id!==staffWindow.id)return;
 const box=q('.it-chat-photos',W);
 const items=storedPhotoEntries(t);
 if(!box||!items.length)return;
 let at=0;
 const thumbnail='<img alt="" decoding="async">';
 const photoControl='<button type="button" class="it-chat-photo-open" aria-label="사진 작업창에서 확대">'+thumbnail+'</button>';
 box.innerHTML='<summary>첨부 사진 ('+items.length+')</summary><div class="it-chat-photo-view" data-single="'+(items.length===1)+'">'+
 (items.length>1?'<button type="button" class="btn" data-photo-step="-1" aria-label="이전 사진">'+icon('prev')+'</button>':'')+
 '<figure>'+photoControl+'<figcaption aria-live="polite"></figcaption></figure>'+
 (items.length>1?'<button type="button" class="btn" data-photo-step="1" aria-label="다음 사진">'+icon('next')+'</button>':'')+'</div>';
 box.hidden=false;
 function paint(){
  if(!box.open)return;
  const frame=q('img',box), text=q('figcaption',box), image=items[at];
  if(!frame||!text)return;
  const control=q('.it-chat-photo-open',box);
  if(control){control.setAttribute('aria-label',image.name+' · 사진 작업창에서 확대');frame.alt=''}
  else frame.alt=image.name;
  if(frame.getAttribute('src')!==image.src)frame.setAttribute('src',image.src);
  text.textContent=(at+1)+' / '+items.length+' · '+image.name;
 }
 box.addEventListener('toggle',paint);
 box.addEventListener('click',e=>{
  const open=e.target.closest('.it-chat-photo-open');
  if(open&&S.ticket?.id===t.id&&staffWindow.id===t.id){
   openGallery(items,open,{index:at,zoom:true});return;
  }
  const dir=Number(e.target.closest('[data-photo-step]')?.dataset.photoStep);
  if(dir!==1&&dir!==-1)return;
  at=(at+dir+items.length)%items.length;paint();
 });
}
function openStaffWindow(){
 const t=S.ticket;
 if(S.mode!=='staff'||!S.actor||!t||t.id!==S.id)return;
 if(staffWindow.id!==t.id){
  closeStaffWindow();staffWindow.id=t.id;staffWindow.key='';staffWindow.space=staffChatSpace();
  W.innerHTML='<header class="staff-chat-head row between" data-chat-grab><div><h2 id="staff-chat-title">1:1 대화 · 처리 기록</h2>'+
   '<p id="staff-chat-ticket" class="muted sm"></p></div><div class="row"><span class="muted sm" data-live-indicator>연결 중</span>'+
   iconBtn('staff-chat-close','대화창 닫기','close','btn staff-chat-close')+'</div></header><div class="it-staff-chat-actions" role="group" aria-label="티켓 처리" hidden></div><details class="it-chat-photos" hidden></details><div id="staff-chat-content"></div>'+staffChatHandles();
  W.hidden=false;mountChatPhotos(t);staffChat.newCount=0;syncStaffWindow(t);
 }
 setChatLauncher(true);staffWindowFront(true);updateLiveIndicator();markStaffChatIfVisible();
 (itPhone()?q('[data-act="staff-chat-close"]',W):(q('#chat input[name=body]',W)||q('[data-act="staff-chat-close"]',W)))?.focus({preventScroll:true});
}
function syncStaffWindow(t,repaint=false){
 if(!staffWindow.id)return;
 if(t?.id!==staffWindow.id||!S.actor||S.mode!=='staff'){closeStaffWindow();return}
 const actions=q('.it-staff-chat-actions',W);
 if(actions){
  const next=staffChatActions(t);
  if(actions.innerHTML!==next)actions.innerHTML=next;
  actions.hidden=!next;
 }
 const heading=q('#staff-chat-ticket',W);
 if(heading)heading.textContent=code(t.id)+' · '+t.title;
 const feedbackId=usesFeedbackReply(t)?t.feedback.id:null;
 const key=JSON.stringify([t.state==='closed',Boolean(t.assignee_name),t.assignee===S.actor.id,feedbackId]);
 const content=q('#staff-chat-content',W);
 if(!content)return;
 if(staffWindow.key!==key){
  if(staffWindow.key)saveStaffDraft();
  const focus=W.contains(document.activeElement);
  const draft=staffWindow.drafts.get(staffDraftKey(t.id,feedbackId));
  staffWindow.key=key;content.innerHTML=chatContents(t,true);
  const line=q('#timeline',W),form=q('#chat',W);
  if(line)line.scrollTop=line.scrollHeight;
  if(form&&draft){
   const input=q('input[name=body]',form),flag=q('#compose-note',form);
   if(input){input.value=draft.value;input.setSelectionRange(draft.from,draft.to)}
   if(flag&&draft.private){flag.checked=true;paintChatMode(form)}
  }
  if(focus)(q('#chat input[name=body]',W)||q('[data-act="staff-chat-close"]',W))?.focus({preventScroll:true});
 }else if(repaint){
  const line=q('#timeline',W);
  if(line){
   const nearEnd=line.scrollHeight-line.scrollTop-line.clientHeight<72;
   line.innerHTML=postHTML(t.posts,true);
   if(nearEnd)line.scrollTop=line.scrollHeight;
  }
 }
 updateStaffChatJump();
}
function chatLauncherHTML(t){
 return '<button class="btn" type="button" data-act="staff-chat-open" aria-haspopup="dialog" aria-controls="staff-chat-window" aria-expanded="'+(staffWindow.id===t.id)+'">'+icon('feedback')+' <span data-chat-label>'+staffChatLabel(t)+'</span></button>';
}
function canAssignTicket(t,actor){
 return actor?.role==='lead'&&['new','assigned','waiting'].includes(t?.state);
}
function isAssignmentWaiting(t){return t.state==='assigned'||t.state==='waiting'}
function claimButton(){return '<button type="button" class="btn primary" data-act="change:claim" aria-label="내게 배정" title="내게 배정">배정</button>'}
function phoneTicketActions(t){
 const canAssign=canAssignTicket(t,S.actor);
 const unavailable=(name)=>'<button type="button" class="btn" disabled>'+name+'</button>';
 const photo=t.files.length?btn('stored','사진 ('+t.files.length+')','','clip'):unavailable('사진 (0)');
 const assign=canAssign?btn('assign','담당자 배정'):unavailable('담당자 배정');
 const claim=t.state==='new'?claimButton():unavailable('배정');
 return '<div class="it-phone-ticket-actions" role="group" aria-label="티켓 작업">'+photo+chatLauncherHTML(t)+assign+claim+'</div>';
}
function staffChatActions(t){
 if(!S.actor||S.mode!=='staff')return '';
 const owner=t.assignee===S.actor.id, lead=S.actor.role==='lead', state=t.state;
 const html=[];
 if(owner&&['assigned','waiting'].includes(state))html.push(btn('change:start','처리 시작','primary'));
 if(owner&&state==='active')html.push(btn('explain:done','완료 처리','primary','check'));
 if(owner&&!t.feedback&&['active','waiting'].includes(state))html.push(btn('feedback:request','동료 피드백 요청','','feedback'));
 if(lead&&state==='closed')html.push(btn('explain:reopen','다시 열기'));
 return html.join('');
}
function detail(t,isStaff){
 const s=t.state, owner=t.assignee===S.actor?.id, lead=S.actor?.role==='lead';
 const buttons=[];
 if(isStaff){
  if(canAssignTicket(t,S.actor)) buttons.push(btn('assign','담당자 배정'));
  if(s==='new') buttons.push(claimButton());
 }else if(s==='done')buttons.push(btn('explain:return','추가 확인 요청'),btn('change:confirm','확인하고 종결','primary','check'));
 const fact=isStaff?'<div class="facts ticket-facts"><div><b>신청자</b>'+h([t.name,t.dept,t.phone].filter(Boolean).join(' · ')||'미입력')+'</div><div><b>IP</b><span class="mono sm">'+h(t.ip||'미기록')+'</span></div><div><b>담당자</b><span data-assignee-profile>'+operatorBadge(t.assignee,t.assignee_name||'미배정')+'</span></div></div>':'';
 const issue=isStaff?'<div class="issue-inline"><span>이슈 유형</span><strong>'+h(t.issue_label||'미분류')+'</strong>'+(owner||lead?btn('classify','변경','issue-action'):'')+'</div>':'';
 const attachments=t.files.length?btn('stored',(isStaff?'사진 (':'첨부 사진 미리보기 (')+t.files.length+')','','clip'):'';

 const staffActions=isStaff?'<div class="row ticket-actionbar" role="group" aria-label="티켓 작업">'+
  '<div class="row ticket-chat-actions">'+attachments+
  chatLauncherHTML(t)+'</div>'+
  (buttons.length?'<div class="row ticket-state-actions">'+buttons.join('')+'</div>':'')+'</div>'+phoneTicketActions(t):'';

 const due=t.auto_close_at||(t.done_at&&Number.isFinite(Date.parse(t.done_at))?new Date(Date.parse(t.done_at)+3600000).toISOString():null);
 const closure=s==='done'&&due?'<p class="closure-note sm">직원 확인이 없으면 <b>'+h(dueLabel(due))+'</b> 이후 자동 종결됩니다.</p>':
  (s==='closed'&&t.closed_by==='auto'?'<p class="closure-note sm"><b>자동 종결</b> · 확인 대기 1시간 경과</p>':'');
 return '<article class="panel stack"><div class="detailhead compact-detail"><div class="row detail-meta"><span class="mono sm muted">'+code(t.id)+' · '+when(t.created)+'</span>'+issue+chip(s)+'</div><h2 tabindex="-1">'+h(t.title)+'</h2><p class="desc">'+h(t.body)+'</p></div>'+closure+fact+(isStaff?issuePanel(t):'')+(!isStaff&&attachments?'<div class="row">'+attachments+'</div>':'')+(t.solution?'<div class="tip"><b>조치 결과</b><p class="desc">'+h(t.solution)+'</p></div>':'')+(isStaff?staffActions:(buttons.length?'<div class="row">'+buttons.join('')+'</div>':'')+'<div class="row between"><h3>1:1 대화 · 처리 기록</h3><span class="muted sm" data-live-indicator>연결 중</span></div>'+chatContents(t,false))+'</article>'
}
function findSeats(raw){
 const q=raw.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
 return q.length?S.seats.filter(x=>{
   const hay=[x.name,x.dept,x.ip,x.asset,x.seat,x.zone,x.floor,x.building].filter(Boolean).join(' ').normalize('NFKC').toLowerCase();
   return q.every(word=>hay.includes(word));
 }):[];
}
function renderSeatSearch(){
 const el=q('#seat-results');if(!el)return;
 if(!S.seatQuery.trim()){el.innerHTML='';el.hidden=true;return}
 const items=findSeats(S.seatQuery);
 el.hidden=false;
 el.innerHTML='<p class="sm muted" role="status">검색 결과 '+items.length+'건'+(items.length>12?' · 처음 12건 표시':'')+'</p>'+
 (items.length?items.slice(0,12).map(x=>'<button type="button" class="seat-result '+(x.id===S.seat?'selected':'')+'" data-act="seat:'+x.id+'"><span><b>'+h(x.name||x.asset)+'</b> <small>'+h(x.dept||'미등록')+'</small></span><span class="mono">'+h(x.ip)+'</span><small>'+h([x.building,x.floor,x.zone+' 구역',x.seat||'공용'].join(' · '))+'</small></button>').join(''):empty('이름, 부서, 장비 또는 IP를 다시 확인해 주세요.'));
}
function seatFacts(x){
 return '<div class="facts seat-facts" id="seat-facts" tabindex="-1">'+[
  ['등록 사용자',x.name||'미등록'],['부서·팀',x.dept||'미등록'],['IP 주소',x.ip],['장비명',x.asset],['등록 위치',[x.building,x.floor,x.zone+' 구역',x.seat||'공용'].join(' · ')]
 ].map(([k,v])=>'<div><b>'+k+'</b>'+h(v)+'</div>').join('')+'</div>';
}
function seats(){
 const floors=[...new Set(S.seats.map(x=>x.building+' · '+x.floor))];
 const chosen=S.floor||floors[0];
 const shown=S.seats.filter(x=>x.building+' · '+x.floor===chosen);
 const groups=[...new Set(shown.map(x=>x.zone))];
 const sel=S.seats.find(x=>x.id===S.seat);
 return '<section class="panel seat-search"><label class="field">IP 대장 검색<input id="seat-query" type="search" placeholder="예: 정하린, 재무팀, 192.0.2.11" value="'+h(S.seatQuery)+'"></label><div id="seat-results" class="seat-results" hidden></div></section><div class="row between panelhead seat-toolbar"><label class="field">건물 · 층<select id="floor">'+floors.map(x=>'<option '+(x===chosen?'selected':'')+'>'+h(x)+'</option>').join('')+'</select></label>'+(S.actor.role==='lead'?btn('seat-form','IP 등록·수정','primary','plus'):'')+'</div><div class="console"><section class="panel">'+title('부서별 위치맵')+(shown.length?'<div class="floor">'+groups.map(g=>'<div class="zone"><h3>'+h(g)+' 구역</h3><p class="sm muted">'+h([...new Set(shown.filter(x=>x.zone===g).map(x=>x.dept).filter(Boolean))].join(' · ')||'부서 미등록')+'</p>'+shown.filter(x=>x.zone===g).map(x=>'<button class="desk '+(x.id===S.seat?'active':'')+'" data-act="seat:'+x.id+'"><b class="mono">'+h(x.seat||'공용')+'</b><span class="sm">'+h(x.dept||x.asset)+'</span></button>').join('')+'</div>').join('')+'</div>':empty('등록된 좌석이 없습니다.'))+'</section><section class="panel">'+title('IP 관리대장')+(sel?seatFacts(sel):'')+'<div class="tablewrap"><table><thead><tr><th>좌석</th><th>등록 대상</th><th>IP</th></tr></thead><tbody>'+shown.map(x=>'<tr class="'+(x.id===S.seat?'active':'')+'"><td><button class="plain mono" data-act="seat:'+x.id+'">'+h(x.seat||'공용')+'</button></td><td>'+h(x.asset)+'<br><small>'+h([x.dept,x.name].filter(Boolean).join(' · '))+'</small></td><td class="mono sm">'+h(x.ip)+'</td></tr>').join('')+'</tbody></table></div></section></div>'
}
function firstMetricDay(){
 const d=new Date(day()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
}
function metricParams(from=S.metricFrom||firstMetricDay(),to=S.metricTo||day()){return '?'+new URLSearchParams({from,to}).toString()}
function metricFeedbackHistory(rows){
 return '<details class="panel metric-feedback"><summary>피드백 내역 ('+rows.length+'건)</summary>'+
  (rows.length?'<ul class="phone-feedback-items">'+rows.map(x=>'<li><div class="row between"><b>'+h(x.author)+'</b><time class="sm muted" datetime="'+h(x.created)+'">'+h(metricLocalTime(x.created))+'</time></div>'+
    '<p class="metric-feedback-body">'+h(x.body)+'</p>'+btn('jump-ticket:'+x.tid,h(code(x.tid)+' · '+x.title))+'</li>').join('')+'</ul>'+
   '<div class="tablewrap desktop-feedback-items"><table><thead><tr><th>작성자</th><th>답변 일시</th><th>티켓</th><th>피드백 답변</th></tr></thead><tbody>'+
   rows.map(x=>'<tr><td>'+h(x.author)+'</td><td>'+h(metricLocalTime(x.created))+'</td><td>'+
    btn('jump-ticket:'+x.tid,h(code(x.tid)+' · '+x.title))+'</td><td class="metric-feedback-body">'+h(x.body)+'</td></tr>').join('')+
   '</tbody></table></div>':empty('이 기간에 등록된 피드백 답변이 없습니다.'))+'</details>';
}
function metricLocalTime(x){return x?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(new Date(x)):''}
function exportMetricXlsx(m){
 const zipParts=[], central=[];let offset=0;
 const encoder=new TextEncoder();
 const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
 const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const add=(path,value)=>{
  const name=encoder.encode(path),data=encoder.encode(head+value);
  let crc=0xffffffff;for(const b of data)crc=table[(crc^b)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
  const l=new Uint8Array(30), c=new Uint8Array(46), lv=new DataView(l.buffer),cv=new DataView(c.buffer);
  const u16=(v,p,x)=>v.setUint16(p,x,true),u32=(v,p,x)=>v.setUint32(p,x,true);
  u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,12,33);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,name.length);
  u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,14,33);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,name.length);u32(cv,42,offset);
  zipParts.push(l,name,data);central.push(c,name);offset+=l.length+name.length+data.length;
 };
 const range=m.from_day+' ~ '+m.to_day+' (KST)';
 const time=metricLocalTime;
 const feedback=m.feedback_history||[];
 const sheets=[
  {name:'팀 실적',intro:[['ITOC 팀 실적'],[range],['접수 (전체)',m.received,'처리 완료 (전체)',m.completed,'종결 (전체)',m.closed,'자동 종결',m.auto_closed||0]],
   cols:['담당자','처리 완료','종결 합계','평균 완료 소요 (분)','자동 종결','피드백 답변'], widths:[26,16,22,25,18,15,16,14],
   rows:m.team.map(t=>[t.name,t.completed,t.closed,t.minutes==null?'':Math.round(t.minutes*10)/10,t.auto_closed||0,t.feedback_count||0])},
  {name:'업무 처리 상세',intro:[['업무 처리 상세 · 처리 완료일 기준'],[range],['업무 처리 시간: 배정부터 완료까지 (분)']],
   cols:['담당자','요청 일시','배정 일시','업무 처리 시간 (분)','요청 내용','처리 내용'],widths:[24,23,23,22,62,62],
   rows:(m.work_details||[]).map(t=>[t.worker,time(t.created),time(t.assigned_at),t.minutes??'',t.body,t.solution])},
  {name:'피드백 상세',intro:[['피드백 상세 · 답변 등록일 기준'],[range]],
   cols:['작성자','답변 일시','요청 번호','요청 제목','피드백 답변'],widths:[24,23,15,38,70],
   rows:feedback.map(f=>[f.author,time(f.created),code(f.tid),f.title,f.body])}
 ];
 add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
 add('_rels/.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 add('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
 add('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="styles" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>');
 add('xl/styles.xml','<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF45403A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 sheets.forEach((s,i)=>{
  const header=s.intro.length+1, all=[...s.intro,s.cols,...s.rows];
  const cols=s.widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('');
  const rows=all.map((cells,j)=>'<row r="'+(j+1)+'">'+cells.map((val,k)=>{
   const ref=String.fromCharCode(65+k)+(j+1),style=j+1===header?' s="1"':j+1>header?' s="2"':'';
   return typeof val==='number'&&Number.isFinite(val)?'<c r="'+ref+'"'+style+'><v>'+val+'</v></c>':
    '<c r="'+ref+'"'+style+' t="inlineStr"><is><t xml:space="preserve">'+xml(val)+'</t></is></c>';
  }).join('')+'</row>').join('');
  add('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="'+header+'" topLeftCell="A'+(header+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+rows+'</sheetData><autoFilter ref="A'+header+':'+String.fromCharCode(64+s.cols.length)+all.length+'"/></worksheet>');
 });
 const end=new Uint8Array(22),v=new DataView(end.buffer);
 v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length/2,true);v.setUint16(10,central.length/2,true);
 v.setUint32(12,central.reduce((a,b)=>a+b.length,0),true);v.setUint32(16,offset,true);
 return new Blob([...zipParts,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function metricTicketList(x){
 const rows=(x.tickets||[]).map(t=>{
  const evidence=[t.completed?'처리 완료':'',t.closed?(t.auto_closed?'자동 종결':'종결'):'',t.feedback_count?'피드백 '+t.feedback_count+'건':''].filter(Boolean);
  return '<li><button type="button" class="metric-ticket-link" data-act="jump-ticket:'+t.id+'">'+
   '<span class="mono">'+code(t.id)+'</span><b>'+h(t.title)+'</b><span class="metric-ticket-evidence">'+evidence.map(e=>'<span>'+h(e)+'</span>').join('')+'</span></button></li>';
 }).join('');
 return rows?'<ul aria-label="'+h(x.name)+' 실적에 포함된 티켓">'+rows+'</ul>':empty('선택한 기간에 실적에 포함된 티켓이 없습니다.');
}
function metricPersonRow(x,max){
 const expanded=S.metricPerson===x.id, id=h(x.id), region='metric-tickets-'+id;
 return '<tr class="metric-person-row" data-act="metric-person:'+id+'"><td>'+
  '<button type="button" class="metric-person-toggle" data-act="metric-person:'+id+'" data-metric-person="'+id+'" aria-expanded="'+expanded+'" aria-controls="'+region+'">'+
  h(x.name)+'<span class="metric-chevron" aria-hidden="true"></span></button></td>'+
  '<td class="performance-cell">'+x.completed+'건<progress class="bar" max="'+max+'" value="'+x.completed+'" aria-label="'+h(x.name)+' 완료 건수"></progress></td>'+
  '<td>'+x.closed+'건</td><td>'+(x.auto_closed||0)+'건</td><td>'+(x.minutes==null?'—':Math.round(x.minutes)+'분')+'</td><td>'+(x.feedback_count||0)+'건</td></tr>'+
  '<tr class="metric-ticket-row" id="'+region+'" data-metric-tickets="'+id+'"'+(expanded?'':' hidden')+'><td colspan="6">'+
  metricTicketList(x)+'</td></tr>';
}
function phoneMetricPerson(x){
 const expanded=S.metricPerson===x.id,id=h(x.id),region='phone-metric-tickets-'+id;
 const values=[['처리 완료',x.completed+'건'],['종결 합계',x.closed+'건'],['자동 종결',(x.auto_closed||0)+'건'],
  ['평균 완료 소요',x.minutes==null?'—':Math.round(x.minutes)+'분'],['피드백 답변',(x.feedback_count||0)+'건']];
 return '<article class="phone-metric-person"><button class="metric-person-toggle" type="button" data-act="metric-person:'+id+
  '" data-metric-person="'+id+'" aria-expanded="'+expanded+'" aria-controls="'+region+'"><b>'+h(x.name)+'</b><span class="metric-chevron" aria-hidden="true"></span></button>'+
  '<dl class="phone-metric-values">'+values.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
  '<div class="metric-ticket-row phone-metric-tickets" id="'+region+'"'+(expanded?'':' hidden')+'>'+metricTicketList(x)+'</div></article>';
}
function paintMetricPerson(){
 for(const toggle of document.querySelectorAll('[data-metric-person]')){
  const selected=toggle.dataset.metricPerson===S.metricPerson;
  toggle.setAttribute('aria-expanded',String(selected));
  const row=document.getElementById(toggle.getAttribute('aria-controls'));if(row)row.hidden=!selected;
 }
}
function metrics(){
 const m=S.metrics||{team:[],received:0,completed:0,closed:0,from_day:'',to_day:''};
 const max=Math.max(1,...m.team.map(x=>x.completed));
 return '<section class="panel metrics-tools"><div class="metric-layout"><form id="metric-range" class="metric-range">'+
 field('시작일','from','','type="date" required min="1900-01-01" max="9998-12-31" value="'+h(m.from_day||S.metricFrom||firstMetricDay())+'"')+
 field('종료일','to','','type="date" required min="1900-01-01" max="9998-12-31" value="'+h(m.to_day||S.metricTo||day())+'"')+
 '<button type="submit" class="btn primary">조회</button><p class="form-error" data-form-error role="alert" hidden></p></form>'+
 '<a class="btn metric-export" href="/api/metrics/export'+h(metricParams())+'" download>'+icon('file')+' 실적표 Excel</a></div>'+
 '<p class="muted sm metric-scope">집계: '+h(m.from_day)+' ~ '+h(m.to_day)+' · 한국시간</p></section>'+
 '<div class="kpis metrics-kpis">'+[['접수 건수',m.received],['처리 완료',m.completed],['종결 합계',m.closed],['자동 종결',m.auto_closed||0]].map(([k,n])=>'<div class="metric">'+k+'<strong>'+n+'</strong></div>').join('')+'</div>'+
 '<section class="panel issue-breakdown">'+title('접수 이슈 유형')+
 ((m.issues||[]).length?'<div class="bars">'+m.issues.map(x=>'<div><div class="row between sm"><b>'+h(x.label)+'</b><span>'+x.n+'건</span></div><progress class="bar" max="'+Math.max(1,...m.issues.map(y=>y.n))+'" value="'+x.n+'" aria-label="'+h(x.label)+' '+x.n+'건"></progress></div>').join('')+'</div>':empty('이 기간에 접수된 요청이 없습니다.'))+'</section>'+
 '<section class="panel">'+title('담당자별 실적')+'<div class="phone-metric-people">'+m.team.map(phoneMetricPerson).join('')+'</div><div class="tablewrap desktop-metric-people"><table class="it-metric-table"><thead><tr><th>담당자</th><th>처리 완료</th><th>종결 합계</th><th>자동 종결</th><th>평균 완료 소요</th><th>피드백 답변</th></tr></thead><tbody>'+m.team.map(x=>metricPersonRow(x,max)).join('')+'</tbody></table></div></section>'+metricFeedbackHistory(m.feedback_history||[]);
}
let reportTemplates=null, reportFormState=null;
async function getReportTemplates(){
 reportTemplates=await api('report-templates');
 return reportTemplates;
}
function reportTemplateTitle(template){return ({incident:'장애 대응 보고',recurring:'반복 이슈 개선 제안',team_summary:'전체 실적 보고서'}[template]||'완료 내역 보고서')}
function reportForm(key,prior=null){
 const template=reportTemplates?.[key];if(!template)return;
 const team=key==='team_summary';if(team&&S.actor?.role!=='lead')return;
 const candidates=new Map(S.list.filter(t=>t.done_at&&(S.actor.role==='lead'||t.by_done===S.actor.id)).map(t=>[t.id,t]));
 if(prior)for(const t of prior.tickets||[])candidates.set(t.id,t);
 reportFormState={selected:new Set((prior?.tickets||[]).map(t=>t.id)),candidates:[...candidates.values()].sort((a,b)=>b.done_at.localeCompare(a.done_at))};
 const fields=template.fields.map(f=>'<label class="field">'+h(f.label)+(f.required?' *':' (선택)')+
  '<textarea name="answer_'+h(f.key)+'" rows="3" maxlength="2000" '+(f.required?'required':'')+'>'+h(prior?.answers?.[f.key]||'')+'</textarea></label>').join('');
 formDialog(template.title,'<p class="sm muted">'+h(template.description)+'</p>'+
  field('보고서 제목 *','title','보고서 제목','required maxlength="100" value="'+h(prior?.title||'')+'"')+
  '<div class="formgrid two">'+field('시작일 *','from','','id="report-from" required type="date" value="'+h(prior?.from_day||day())+'"')+
   field('종료일 *','to','','id="report-to" required type="date" value="'+h(prior?.to_day||day())+'"')+'</div>'+fields+
   (team?'<p class="sm muted">처리 완료일 기준 · 시작일과 종료일 포함 (한국시간)</p>':'<fieldset class="report-date-fields"><legend>관련 완료 티켓 (선택)</legend><section id="report-ticket-picker"></section></fieldset>')+
   '<label class="field">'+(team?'업무 요약':'추가 메모')+' (선택)<textarea name="memo" rows="2" maxlength="2000">'+h(prior?.memo||'')+'</textarea></label>'+
   '<input type="hidden" name="template" value="'+h(key)+'"><input type="hidden" name="report_id" value="'+h(prior?.id||'')+'">',
   'report-form',team?'보고서 만들기':'초안 저장');
 D.classList.add('report-editor');renderReportTickets();q('input[name=title]',D)?.focus();
}
function renderReportTickets(){
 const picker=q('#report-ticket-picker',D);
 if(!picker||!reportFormState)return;
 const from=q('#report-from',D)?.value,to=q('#report-to',D)?.value;
 const matching=reportFormState.candidates.filter(t=>from&&to&&t.done_at.slice(0,10)>=from&&t.done_at.slice(0,10)<=to);
 const count=matching.filter(t=>reportFormState.selected.has(t.id)).length;
 picker.innerHTML='<p class="muted sm">기간 내 완료 '+matching.length+'건 · 선택 '+count+'건 (최대 30건)</p>'+
  (matching.length?'<div class="report-ticket-options">'+matching.map(t=>'<label><input type="checkbox" name="ticket_id" value="'+t.id+'" '+(reportFormState.selected.has(t.id)?'checked':'')+'>'+
    '<span class="mono sm">'+code(t.id)+'</span><span>'+h(t.title)+'</span></label>').join('')+'</div>':'<p class="muted sm">선택한 기간에 연결할 수 있는 티켓이 없습니다.</p>');
}
function reports(){
 return '<div class="row panelhead">'+btn('report-form','새 보고서','primary','plus')+'</div><div class="stack">'+(S.reports.map(r=>{
  const own=r.author===S.actor.id,lead=S.actor.role==='lead';
  return '<article class="panel stack"><div class="row between"><div><h2>'+h(r.title)+'</h2><p class="muted sm">'+h(reportTemplateTitle(r.template))+' · '+h(r.from_day)+' ~ '+h(r.to_day)+' · '+'<span data-report-author="'+h(r.author)+'">'+h(operatorName(r.author,r.author))+'</span>'+'</p></div>'+chip(r.state,reportStates)+'</div>'+(r.memo?'<p class="desc">'+h(r.memo)+'</p>':'')+(r.review?'<p class="tip">검토 의견: '+h(r.review)+'</p>':'')+'<div class="row">'+btn('report-view:'+r.id,'보고서 보기')+'<a class="btn" href="/api/report/'+r.id+'/xlsx" download>'+icon('file')+' Excel 다운로드</a>'+
  (own&&r.template&&r.template!=='legacy'&&['draft','returned'].includes(r.state)?btn('report-edit:'+r.id,'수정'):'')+
  (own&&['draft','returned'].includes(r.state)?btn('report:submit:'+r.id,'검토 요청','primary'):'')+
  (lead&&r.state==='submitted'?btn('report:approve:'+r.id,'확정','primary')+btn('report:return:'+r.id,'반려'):'')+'</div></article>'
 }).join('')||'<section class="panel">'+empty('작성하거나 받은 보고서가 없습니다.')+'</section>')+'</div>'
}
function formDialog(heading,inner,id,label,secondary=''){
 D.classList.remove('report-editor');
 const submit='<button class="btn primary'+(secondary?'':' block')+'" type="submit">'+label+'</button>';
 const footer=secondary?'<div class="profile-form-footer">'+submit+secondary+'</div>':submit;
 D.innerHTML='<form class="stack" id="'+id+'"><div class="row between"><h2>'+heading+'</h2><button class="plain" type="button" data-act="close-dialog">닫기</button></div>'+inner+'<p class="form-error" data-form-error role="alert" hidden></p>'+footer+'</form>';
 if(!D.open)D.showModal()
}
const clamp=(x,low,high)=>Math.min(Math.max(x,low),Math.max(low,high));
function setPhotoSize(w,hgt){
 panelPos.w=clamp(w,Math.min(300,innerWidth-16),innerWidth-16);
 panelPos.h=clamp(hgt,Math.min(245,innerHeight-16),innerHeight-16);
 P.style.width=panelPos.w+'px';P.style.height=panelPos.h+'px';
}
function placePanel(x,y){
 const edge=8;
 panelPos.x=clamp(x,edge,innerWidth-P.offsetWidth-edge);
 panelPos.y=clamp(y,edge,innerHeight-P.offsetHeight-edge);
 P.style.left=panelPos.x+'px';P.style.top=panelPos.y+'px';P.style.right='auto';
}
function closeFloating(){
 if(!gallery?.staff)return;
 const trigger=gallery.trigger,restoreFocus=P.contains(document.activeElement);
 gallery=null;photoPan=null;P.hidden=true;P.innerHTML='';panelPos.drag=null;panelPos.max=false;document.body.classList.remove('photo-docked');layoutStaffChat();
 if(trigger?.isConnected&&restoreFocus)trigger.focus();
}
function layoutPhoto(){
 const dock=!itPhone()&&panelPos.mode==='dock'&&!panelPos.max;
 document.body.classList.toggle('photo-docked',dock);layoutStaffChat();
 P.classList.toggle('is-docked',dock);P.classList.toggle('is-maximized',panelPos.max);
 P.classList.toggle('is-free',!dock&&!panelPos.max);
 if(itPhone()||dock||panelPos.max){for(const prop of ['width','height','left','top','right','bottom'])P.style.removeProperty(prop)}
 else{
  if(panelPos.w!=null)setPhotoSize(panelPos.w,panelPos.h);
  placePanel(panelPos.x??12,panelPos.y??84)
 }
}
const resizeEdges=['n','ne','e','se','s','sw','w','nw'];
function attachmentLink(entry,cls,label){
 return '<a class="'+cls+'" href="'+h(entry.download)+'" download="'+h(entry.name)+'">'+label+'</a>';
}
function galleryDownloads(g){
 const entry=g.items[g.index];
 if(!entry.download)return '';
 const originals=g.items.filter(x=>x.download);
 if(originals.length===1)return '<a class="photo-download" href="'+h(entry.download)+'" download="'+h(entry.name)+'" title="다운로드" aria-label="다운로드">'+icon('download')+'</a>';
 const id=g.staff?'staff-photo-downloads':'request-photo-downloads';
 return '<div class="photo-download-control"><button type="button" class="photo-download" data-act="photo-download-menu" title="다운로드" aria-label="다운로드" aria-controls="'+id+'" aria-expanded="false">'+icon('download')+'</button>'+
 '<div class="photo-download-options" id="'+id+'" role="group" aria-label="사진 다운로드 방식" hidden>'+
 btn('photo-download-all','전체 사진 다운로드 ('+originals.length+')')+
 attachmentLink(entry,'photo-download-current','현재 사진 다운로드')+
 '<div class="photo-download-fallback" hidden><p>한 장씩 받으려면 파일을 선택하세요.</p>'+
 originals.map(image=>attachmentLink(image,'photo-single-original',h(image.name))).join('')+'</div></div></div>';
}
function showPhotoDownloadMenu(open,restoreFocus=false){
 const root=gallery?.staff?P:D,trigger=q('[data-act="photo-download-menu"]',root),options=q('.photo-download-options',root);
 if(!trigger||!options)return false;
 const wasOpen=!options.hidden;
 options.hidden=!open;
 trigger.setAttribute('aria-expanded',String(open));
 if(open)q('[data-act="photo-download-all"]',root)?.focus();
 else if(restoreFocus&&wasOpen)trigger.focus();
 return wasOpen;
}
function downloadAllPhotos(){
 const root=gallery?.staff?P:D;
 const originals=[...root.querySelectorAll('.photo-single-original')];
 if(!originals.length)return;
 // Keep original authorized download URLs and let the browser handle separate saves.
 // Reuse real links so the user can also select single files if automatic batches are blocked.
 const fallback=q('.photo-download-fallback',root);
 fallback.hidden=false;
 for(const link of originals)link.click();
}
function renderGallery(focus=''){
 const g=gallery;if(!g)return;
 const entry=g.items[g.index],many=g.items.length>1,target=g.staff?P:D;
 target.setAttribute('aria-label',g.staff?'사진 작업창':'첨부 사진 미리보기');
 const download=galleryDownloads(g);
 const handles=g.staff&&!panelPos.max?resizeEdges.map(edge=>edge==='se'?
  '<button class="photo-resize edge-se" type="button" data-photo-edge="se" title="창 크기 조절 (방향키)" aria-label="창 크기 조절: 방향키 사용"></button>':
  '<span class="photo-resize edge-'+edge+'" data-photo-edge="'+edge+'" aria-hidden="true"></span>').join(''):'';
 target.innerHTML='<article class="gallery-window"><header class="gallery-head'+(g.staff?' photo-titlebar':'')+'"><div class="row between gallery-title" '+(g.staff?'data-photo-grab':'')+'><h2>'+
 (g.staff?'<button type="button" class="plain drag-grip" data-drag-grip title="사진창 이동 (방향키)" aria-label="사진창 이동: 방향키 사용">⠿</button> ':'')+(g.staff?'사진 작업창':'첨부 사진 미리보기')+'</h2>'+
 '<div class="window-controls">'+(g.staff?
 iconBtn('photo-max',panelPos.max?'이전 크기로 복원':'전체화면','restore','window-control',panelPos.max):'')+
 iconBtn(g.staff?'photo-close':'close-dialog','닫기','close','window-control window-close')+'</div></div></header>'+
 '<div class="gallery-body"><div class="row between gallery-caption" aria-live="polite"><p class="muted sm photo-name">'+(g.staff?'<span class="mono photo-ticket">'+h(g.ticketCode)+'</span>':'')+h(entry.name)+'</p><b class="mono sm">'+(g.index+1)+' / '+g.items.length+'</b></div>'+
 '<div class="photo-stage"><button type="button" class="photo-zoom-target" data-act="photo-zoom" aria-label="사진 확대" aria-pressed="false"><img class="photo-full" alt="'+h(entry.name)+'" src="'+h(entry.src)+'" draggable="false"></button>'+
 (many?iconBtn('gallery:prev','이전 사진','prev','photo-arrow photo-prev')+iconBtn('gallery:next','다음 사진','next','photo-arrow photo-next'):'')+
 download+'<div class="photo-zoom-tools" hidden>'+iconBtn('zoom-step:out','축소','minus','window-control')+'<output class="photo-zoom-scale">100%</output>'+iconBtn('zoom-step:in','확대','plus','window-control')+btn('zoom-exit','맞춤','zoom-reset')+'</div>'+
 '</div><p class="photo-error" hidden>이 이미지를 표시할 수 없습니다.</p></div>'+handles+'</article>';
 const img=q('.photo-full',target);
 img.addEventListener('load',paintZoom);
 img.addEventListener('error',()=>{if(img.isConnected===false)return;img.hidden=true;const error=q('.photo-error',target);if(error)error.hidden=false});
 if(g.staff){P.hidden=false;layoutPhoto()}
 else{D.classList.add('photo-dialog');if(!D.open)D.showModal()}
 paintZoom();
 if(focus)q('[data-act="'+focus+'"]',target)?.focus();
}
function openGallery(items,trigger,{index=0,zoom=false}={}){
 if(!items.length)return;
 gallery={items,index:clamp(index,0,items.length-1),trigger,staff:S.mode==='staff',ticketCode:S.ticket?code(S.ticket.id):'',zoom,scale:zoom?1.5:1,panX:0,panY:0};
 renderGallery(zoom?'photo-zoom':'');
 if(gallery.staff&&staffWindow.id)staffWindowFront(false);
}
function moveGallery(direction,restoreFocus=true){
 if(direction!=='prev'&&direction!=='next')return;
 if(!gallery||gallery.items.length<2)return;
 const len=gallery.items.length;
 gallery.index=(gallery.index+(direction==='next'?1:-1)+len)%len;
 resetZoom();renderGallery(restoreFocus?'gallery:'+direction:undefined);
}
function resetZoom(){if(gallery)Object.assign(gallery,{zoom:false,scale:1,panX:0,panY:0});photoPan=null}
function paintZoom(){
 const g=gallery;if(!g)return;
 const target=g.staff?P:D,stage=q('.photo-stage',target),img=q('.photo-full',target),control=q('.photo-zoom-target',target);
 if(!stage||!img||!control)return;
 const vw=control.clientWidth||0,vh=control.clientHeight||0,ratio=img.naturalWidth/img.naturalHeight;
 const width=ratio>0?Math.min(vw,vh*ratio):vw, height=ratio>0?Math.min(vh,vw/ratio):vh;
 if(width&&height){img.style.width=width+'px';img.style.height=height+'px'}
 const x=Math.max(0,(width*g.scale-vw)/2),y=Math.max(0,(height*g.scale-vh)/2);
 g.panX=clamp(g.panX,-x,x);g.panY=clamp(g.panY,-y,y);
 img.style.transform='translate('+g.panX+'px,'+g.panY+'px) scale('+g.scale+')';
 stage.classList.toggle('is-zooming',g.zoom);
 control.setAttribute('aria-pressed',String(g.zoom));control.setAttribute('aria-label',g.zoom?'확대 모드 · 휠로 확대 및 축소':'사진 확대');
 q('.photo-zoom-tools',target).hidden=!g.zoom;
 q('.photo-zoom-scale',target).textContent=Math.round(g.scale*100)+'%';
}
function stepZoom(factor,at){
 const g=gallery;if(!g?.zoom)return;
 const next=clamp(g.scale*factor,1,5),ratio=next/g.scale;
 if(at){const rect=at.button.getBoundingClientRect(),x=at.x-rect.left-rect.width/2,y=at.y-rect.top-rect.height/2;
  g.panX=x-(x-g.panX)*ratio;g.panY=y-(y-g.panY)*ratio}
 g.scale=next;paintZoom();
}
D.addEventListener('close',()=>{
 const wasInbox=inboxOpen;inboxOpen=false;
 D.classList.remove('photo-dialog','report-editor','notice-dialog');D.removeAttribute('aria-label');reportFormState=null;
 if(wasInbox)q('[data-act="notifications"]')?.focus();
 if(q('#receipt',D))D.innerHTML='';
 if(!gallery||gallery.staff)return;
 const trigger=gallery.trigger;gallery=null;photoPan=null;if(trigger?.isConnected)trigger.focus();
});
for(const root of [P,D]){
 root.addEventListener('wheel',e=>{
  const control=e.target.closest('.photo-zoom-target');
  if(!gallery?.zoom||!control)return;
  e.preventDefault();stepZoom(e.deltaY<0?1.12:1/1.12,{button:control,x:e.clientX,y:e.clientY});
 },{passive:false});
 root.addEventListener('pointerdown',e=>{
  const control=e.target.closest('.photo-zoom-target');
  if(!gallery?.zoom||gallery.scale<=1||!control||e.button!==0)return;
  photoPan={id:e.pointerId,x:e.clientX,y:e.clientY,gx:gallery.panX,gy:gallery.panY};
  control.setPointerCapture(e.pointerId);
 });
 root.addEventListener('pointermove',e=>{
  if(!photoPan||photoPan.id!==e.pointerId||!gallery)return;
  gallery.panX=photoPan.gx+e.clientX-photoPan.x;gallery.panY=photoPan.gy+e.clientY-photoPan.y;paintZoom();
 });
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(ev,()=>{photoPan=null});
}
P.addEventListener('pointerdown',e=>{
 const handle=e.target.closest('[data-photo-edge]'),head=e.target.closest('[data-photo-grab]');
 if((!head&&!handle)||panelPos.max||e.button!==0)return;
 if(!handle&&e.target.closest('button,a')&&!e.target.closest('[data-drag-grip]'))return;
 const rect=P.getBoundingClientRect();
 panelPos.drag={id:e.pointerId,left:rect.left,top:rect.top,w:P.offsetWidth,h:P.offsetHeight,edge:handle?.dataset?.photoEdge,
  startX:e.clientX,startY:e.clientY,moved:false};
 P.setPointerCapture(e.pointerId);e.preventDefault();
});
P.addEventListener('pointermove',e=>{
 const d=panelPos.drag;if(!d||d.id!==e.pointerId||panelPos.max)return;
 const dx=e.clientX-d.startX,dy=e.clientY-d.startY;
 if(!d.moved&&Math.hypot(dx,dy)<4)return;
 if(!d.moved){d.moved=true;panelPos.mode='free';panelPos.x=d.left;panelPos.y=d.top;setPhotoSize(d.w,d.h);layoutPhoto()}
 const edge=d.edge;let left=d.left,top=d.top,w=d.w,hgt=d.h;
 if(edge){
  const minW=Math.min(300,innerWidth-16),minH=Math.min(245,innerHeight-16);
  if(edge.includes('e'))w=clamp(d.w+dx,minW,innerWidth-left-8);
  if(edge.includes('s'))hgt=clamp(d.h+dy,minH,innerHeight-top-8);
  if(edge.includes('w')){left=clamp(d.left+dx,8,d.left+d.w-minW);w=d.left+d.w-left}
  if(edge.includes('n')){top=clamp(d.top+dy,8,d.top+d.h-minH);hgt=d.top+d.h-top}
  setPhotoSize(w,hgt)
 }else{left+=dx;top+=dy}
 placePanel(left,top);paintZoom();
});
function endPhotoDrag(){panelPos.drag=null}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])P.addEventListener(ev,endPhotoDrag);
window.addEventListener('resize',()=>{if(gallery?.staff&&!P.hidden)layoutPhoto();else layoutStaffChat();paintZoom()});
function loginScreen(){
 return '<header class="portalbar">'+brand()+demoBadge()+'</header><main class="portal" id="main"><section class="welcome">'+wire+'<span class="eyebrow">STAFF OPERATIONS / 인프라팀 전용</span><h1>인프라팀 운영 콘솔</h1></section><section class="panel auth-panel">'+title('인프라팀 로그인')+'<form class="stack" id="login">'+field('계정','id','계정 ID','required autocomplete="username" maxlength="40"')+field('비밀번호','password','','required type="password" autocomplete="current-password"')+(S.demo?'<div class="tip">팀장 <b>lead</b> · 담당자 <b>min</b> / <b>ji</b><br>데모 공통 비밀번호 <b>demo-ticket-1</b></div>':'')+'<p class="form-error" data-form-error role="alert" hidden></p><button class="btn primary block" type="submit">로그인</button></form></section></main>';
}
function render(){
 document.body.setAttribute('data-staff-view',String(S.mode==='staff'&&Boolean(S.actor)));
 if(S.mode==='staff'&&S.actor&&!hsfShell&&window.HN)mountHsf();
 document.body.classList.toggle('hsf-comparison',Boolean(hsfShell));
 syncHsfSession();
 paintNoticeBell();
 syncStaffTheme();
 A.innerHTML=S.mode==='staff'?(S.actor?staffPage():loginScreen()):portal();
 A.setAttribute('aria-busy','false');
 renderList();
 if(S.page==='seats')renderSeatSearch();
 if(S.mode==='staff')syncStaffWindow(S.ticket,true);else if(staffWindow.id)closeStaffWindow();
 if(R.open&&S.mode==='guest'&&S.ticket)showGuestTicket();
 updateLiveIndicator();
 if(q('#intake')){
  try{const saved=JSON.parse(localStorage.getItem('itoc-contact')||'null');if(saved){const f=q('#intake');for(const k of ['name','dept','phone'])f.elements[k].value=saved[k]||'';f.elements.contactSave.checked=true}}
  catch(_){}
  showFiles()
 }
}
async function refresh(){
 const turn=++navigation,v=S.mode,page=S.page,noticeRevision=inboxRevision;
 if(v==='staff'&&!S.actor){render();manageLive();bindStaffChat();return}
 const requests=[api('tickets?view='+v)];
 if(v==='staff'){requests.push(api('team'));if(page!=='queue')requests.push(api(page==='metrics'?'metrics'+metricParams():page==='collab'?'feedback-history':page));requests.push(api('notifications'))}
 const result=await Promise.all(requests);
 if(turn!==navigation)return;
 S.list=result[0];
 if(v==='staff'&&noticeRevision===inboxRevision)applyInbox(result.at(-1));
 if(v==='staff'){applyTeam(result[1]);if(page==='collab')S.feedbackHistory=result[2];else if(page!=='queue')S[page]=result[2];if(page==='queue'&&(!S.id||(S.filter&&!subset(S.list).some(t=>t.id===S.id))))S.id=subset(S.list)[0]?.id??null;if(page==='collab'&&!openRequests().some(t=>t.id===S.id)){S.id=openRequests()[0]?.id??null;phonePane='list'}}
 if(v==='guest'||['queue','collab'].includes(page)){
  if(S.id&&!S.list.some(t=>t.id===S.id))S.id=null;
  const t=S.id?await api('ticket/'+S.id+'?view='+v):null;
  if(turn!==navigation)return;
  if(v==='staff'&&t?.id===S.ticket?.id&&t){
   const posts=new Map(S.ticket.posts.map(p=>[p.id,p]));
   for(const p of t.posts)if(!posts.get(p.id)?.deleted_at||p.deleted_at)posts.set(p.id,p);
   t.posts=[...posts.values()].sort((a,b)=>a.id-b.id);
   if(t.assignee===S.ticket.assignee&&t.assignee===S.actor?.id)t.chat_read=Math.max(t.chat_read||0,S.ticket.chat_read||0);
  }
  S.ticket=t;
 }else{S.ticket=null;if(page==='seats'&&!S.seats.some(x=>x.id===S.seat))S.seat=null}
 render();manageLive();bindStaffChat();
}
function showFiles(){
 const el=q('#filelist');if(!el)return;
 el.innerHTML=files.length?'<div class="attachment-summary row between">'+btn('photo','첨부 사진 미리보기 ('+files.length+')','photo-open','clip')+'<small>선택한 사진 '+files.length+'장</small></div><ul class="attachment-files">'+files.map((f,i)=>'<li><span class="photo-name" title="'+h(f.name)+'">'+h(f.name)+'</span><button type="button" class="plain" data-act="remove:'+i+'" aria-label="'+h(f.name)+' 제거">제거</button></li>').join('')+'</ul>':'';

}
function addFiles(items){for(const f of items){if(files.length>=3){notify('이미지는 최대 3개까지 첨부할 수 있습니다.');break}if(f.size>3*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type)){notify('3 MB 이하 PNG, JPEG, WebP만 첨부할 수 있습니다.');continue}fileURLs.set(f,URL.createObjectURL(f));files.push(f)}showFiles()}
function revokeFile(f){if(f&&fileURLs.has(f)){URL.revokeObjectURL(fileURLs.get(f));fileURLs.delete(f)}}
function clearFiles(){for(const f of files)revokeFile(f);files=[];showFiles()}
let workloadRead=0;
async function loadAssignment(){
 const select=q('#assign-person',D),summary=q('#assign-load',D);
 if(!select||!summary)return;
 const who=select.value,round=++workloadRead;
 const profile=q('#assign-profile',D);if(profile)profile.innerHTML=operatorBadge(who);
 const current=()=>round===workloadRead&&D.open&&summary.isConnected&&q('#assign-person',D)?.value===who;
 summary.innerHTML='<p class="muted sm">업무 현황 불러오는 중…</p>';summary.setAttribute('aria-busy','true');
 try{
  const data=await api('assignment-load?assignee='+encodeURIComponent(who));
  if(!current())return;
  summary.innerHTML='<div class="assign-kpis"><div><span>처리 중</span><strong>'+data.active+'건</strong></div><div><span>대기 중 (배정 포함)</span><strong>'+(data.waiting??data.work.filter(isAssignmentWaiting).length)+'건</strong></div><div><span>오늘 처리 완료</span><strong>'+data.completed+'건</strong></div></div>'+
   '<h3>진행 업무 <span class="muted sm">('+data.work.length+'건)</span></h3>'+
   (data.work.length?'<ul class="assign-work">'+data.work.map(t=>'<li><div><small class="mono">'+code(t.id)+'</small><b>'+h(t.title)+'</b></div>'+chip(t.state)+'</li>').join('')+'</ul>':'<p class="muted sm">배정·처리 중·대기 중인 업무가 없습니다.</p>')+
   '<p class="muted sm assign-day">'+h(data.day)+' · 한국시간 · 직원 확인 전 완료 포함</p>';
 }catch(err){if(current())summary.innerHTML='<p class="muted sm">'+h(err.message)+'</p>'+btn('refresh-load','다시 불러오기')}
 finally{if(current())summary.setAttribute('aria-busy','false')}
}
async function copyReceipt(el){
 const value=q('#receipt-code',D),status=q('#receipt-copy-status',D);
 if(!value||!status)return;
 const secret=value.value;let copied=false;
 try{await navigator.clipboard.writeText(secret);copied=true}catch(_){
   value.focus();value.select();
   try{copied=document.execCommand('copy')}catch(_){}
 }
 if(!D.open||!value.isConnected)return;
 status.textContent=copied?'확인코드를 복사했어요.':'코드를 선택했어요. Ctrl+C 또는 복사 메뉴를 사용하세요.';
 if(copied)el.innerHTML=icon('check');
}
async function act(action,el,keyboard=false){
 const [k,x,y]=action.split(':');
 if(k==='refresh-load'){await loadAssignment();return}
 if(k==='copy-code'){await copyReceipt(el);return}
 if(k==='close-dialog'){D.close();return}
 if(k==='close-request'){R.close();return}
 if(k==='staff-chat-open'){openStaffWindow();return}
 if(k==='staff-chat-delete'){
  const tid=S.ticket?.id, id=Number(x);
  if(S.mode!=='staff'||!tid||staffWindow.id!==tid||!Number.isSafeInteger(id))return;
  const post=S.ticket.posts.find(p=>p.id===id);
  if(!canRemoveChatPost(post,S.actor))return;
  const isNote=post.side==='note';
  formDialog(isNote?'내부 메모 삭제':'메시지 삭제',
   (isNote?'<p>이 내부 메모를 대화에서 지울까요?</p>':'<p>이 메시지를 양쪽 대화에서 지울까요?</p>')+
   '<input type="hidden" name="ticket_id" value="'+h(tid)+'"><input type="hidden" name="post_id" value="'+h(id)+'">',
   'staff-chat-delete','삭제');
  return
 }
 if(k==='staff-chat-close'){closeStaffWindow(true);return}
 if(k==='recover'){formDialog('요청번호로 조회',field('요청번호','id','IT-0008','required maxlength="16"')+field('확인코드','code','접수 화면에서 받은 코드','required maxlength="80" autocomplete="off"'),'unlock','요청 열기');return}
 if(k==='photo-close'){closeFloating();return}
 if(k==='chat-latest'){const timeline=q('#timeline',W);if(timeline)timeline.scrollTop=timeline.scrollHeight;staffChat.newCount=0;updateStaffChatJump();await markStaffChatIfVisible();return}
 if(k==='photo-download-menu'){showPhotoDownloadMenu(el.getAttribute('aria-expanded')!=='true');return}
 if(k==='photo-download-all'){downloadAllPhotos();return}
 if(k==='photo-max'){panelPos.max=!panelPos.max;panelPos.drag=null;renderGallery('photo-max');return}
 if(k==='photo-zoom'){if(gallery&&!gallery.zoom){gallery.zoom=true;stepZoom(1.5)}return}
 if(k==='zoom-step'){stepZoom(x==='in'?1.2:1/1.2);return}
 if(k==='zoom-exit'){resetZoom();paintZoom();q('.photo-zoom-target',gallery?.staff?P:D)?.focus();return}
 if(k==='remove'){const [f]=files.splice(Number(x),1);revokeFile(f);showFiles();q('.photo-open',q('#filelist'))?.focus();return}
 if(k==='photo'){openGallery(files.map(f=>({name:f.name,src:fileURLs.get(f)})),el);return}
 if(k==='stored'){openGallery((S.ticket?.files||[]).map(f=>({name:f.name,src:'/api/file/'+f.id+'?view='+S.mode+'&preview=1',download:'/api/file/'+f.id+'?view='+S.mode})),el);return}
 if(k==='gallery'){moveGallery(x,keyboard);return}
 if(k==='staff-theme'){
  if(S.mode!=='staff'||!S.actor)return;
  staffTheme=staffTheme==='light'?'dark':'light';
  try{localStorage.setItem('itoc-staff-theme',staffTheme)}catch(_){}
  syncStaffTheme();
  const label=staffTheme==='dark'?'라이트 모드로 전환':'다크 모드로 전환';
  if(el){el.innerHTML=icon(staffTheme==='dark'?'moon':'sun');el.setAttribute('title',label);el.setAttribute('aria-label',label);el.setAttribute('aria-pressed',String(staffTheme==='dark'))}
  return
 }
 if(k==='ember-phone-home'){
  if(!emberPhone()||S.mode!=='staff'||!S.actor)return;
  if(D.open)D.close();
  closeFloating();closeStaffWindow();
  S.page='queue';S.id=null;S.filter='';S.issueFilter='';S.mine=false;S.query='';phonePane='list';
  if(location.hash!=='#/queue')location.hash='#/queue';
  await refresh();A.scrollTop=0;return
 }
 if(k==='collab-history-ticket'){
  if(S.page!=='collab'||S.mode!=='staff'||!S.actor||!collabFeedbackRows().some(x0=>x0.tid===Number(x)))return;
  const opening=act('jump-ticket:'+Number(x));
  if(location.hash!=='#/queue')location.hash='#/queue';
  await opening;
  if(S.page==='queue'&&S.ticket?.id===Number(x))openStaffWindow();
  return
 }
 if(k==='phone-more'){openPhoneMore();return}
 if(k==='phone-operations'){
  if(!emberPhone()||S.actor?.role!=='lead')return;
  if(D.open)D.close();
  if(location.hash!=='#/operations')location.hash='#/operations';
  else if(S.page!=='operations')await act('page:operations');
  return
 }
 if(k==='profile'){if(q('.it-phone-more',D)&&D.open)D.setAttribute('aria-label','내 프로필 편집');profileDialog();return}
 if(k==='brand'){
  if(S.mode==='staff'&&S.actor){S.page='queue';S.filter='';S.issueFilter='';S.mine=false;S.query='';S.id=null;await refresh()}
  else window.scrollTo({top:0});
  return
 }
 if(k==='logout'){await api('logout',{});if(D.open)D.close();S.feedbackHistory=[];phonePane='list';closeFloating();closeStaffWindow();staffWindow.drafts.clear();staffChat.readPending.clear();inbox=null;++inboxRevision;S.actor=null;S.list=[];S.ticket=null;S.id=null;await refresh();return}
 if(k==='notifications'){if(!D.open)openInbox();return}
 if(k==='notice-read-all'){
  if(inboxOpen&&inbox?.unread&&inbox.items.length){await readNotice({through:inbox.items[0].id});if(inboxOpen)q('[data-act="close-dialog"]',D)?.focus()}
  return;
 }
 if(k==='notice'){
  const item=inboxOpen&&inbox?.items.find(n=>n.id===Number(x));
  if(!item)return;
  if(!item.seen)await readNotice({id:item.id});
  inboxOpen=false;D.close();await act('jump-ticket:'+item.tid);q('#staff-detail h2')?.focus();return;
 }
 if(k==='queue-status'){
  if(S.mode!=='staff'||S.page!=='queue'||!queueStates.some(([id])=>id===x))return;
  const next=x==='all'?'':x;if(S.filter===next)return;
  S.filter=next;
  if(!subset(S.list).some(t=>t.id===S.id))S.id=null;
  await refresh();
  if(S.page==='queue'&&(S.filter||'all')===x)q('[data-queue-status="'+x+'"]')?.focus({preventScroll:true});
  return;
 }
 if(k==='page'){if(!pages.some(p=>p[0]===x)||(x==='operations'&&S.actor?.role!=='lead'))return;S.page=x;S.id=null;phonePane='list';await refresh();if(itPhone())A.scrollTop=0;return}
 if(k==='ticket'){
  S.id=Number(x);
  if(S.mode==='guest'){
   const t=await api('ticket/'+S.id+'?view=guest');S.ticket=t;await api('ticket/'+S.id+'/seen',{});
   S.list=S.list.map(item=>item.id===t.id?{...item,unread:0}:item);renderList();
   showGuestTicket(el);updateLiveIndicator()
  }else{await refresh();if(emberPhone())paintPhonePane('detail');scrollPhoneDetail();if(S.page==='collab'&&S.ticket?.feedback)openStaffWindow()}
  return
 }
 if(k==='phone-ticket-list'){
  if(itPhone()){
   if(emberPhone())paintPhonePane('list');
   const list=q('#ticket-list');
   (list?.closest('.panel')||list)?.scrollIntoView({block:'start'});
   list?.querySelector('.ticketrow.selected,.ticketrow')?.focus({preventScroll:true});
  }return
 }
 if(k==='end'){formDialog('내 요청 조회 종료','<p>이 브라우저에서 열어 본 목록을 비웁니다. 요청 자체는 삭제되지 않으며, 요청번호와 확인코드로 다시 열 수 있어요.</p>','end','조회 종료');return}
 if(k==='forget'){try{localStorage.removeItem('itoc-contact')}catch(_){}const f=q('#intake');for(const k of ['name','dept','phone'])f.elements[k].value='';f.elements.contactSave.checked=false;notify('기억한 연락처를 지웠습니다.');return}
 if(k==='jump-ticket'){S.page='queue';S.id=Number(x);S.filter='';S.issueFilter='';S.query='';S.mine=false;if(hsfShell&&location.hash!=='#/queue')location.hash='#/queue';await refresh();if(emberPhone())paintPhonePane('detail');scrollPhoneDetail();return}
 if(k==='classify'){
  formDialog('이슈 유형 선택','<label class="field">담당자가 확인한 유형<select name="issue">'+issueChoices(S.ticket.issue)+'</select></label>','classify','유형 저장');
  return
 }
 if(k==='feedback'){
  if(!['request','close'].includes(x))return;
  const captions={request:'동료에게 피드백 요청',close:'피드백 요청 닫기'};
  const prompt='확인받고 싶은 내용';
  formDialog(captions[x],'<p class="tip">인프라팀 내부 전용입니다. 직원에게는 표시되지 않습니다.</p>'+
      (x==='close'?'<p>이미 받은 피드백은 대화 기록에 남습니다.</p>':'<label class="field">'+prompt+'<textarea name="body" required maxlength="'+(x==='request'?1000:4000)+'"></textarea></label>')+
      '<input name="action" type="hidden" value="'+x+'">','feedback-action',x==='close'?'요청 닫기':'등록하기');
  return
 }
 if(k==='assign'&&!canAssignTicket(S.ticket,S.actor)){notify('현재 상태에서는 담당자를 변경할 수 없습니다.');return}
 if(k==='assign'){formDialog('담당자 배정','<label class="field">담당자<select name="assignee" id="assign-person">'+S.team.map(x=>'<option value="'+h(x.id)+'" '+(S.ticket.assignee===x.id?'selected':'')+'>'+h(assignmentLabel(x))+'</option>').join('')+'</select></label><div id="assign-profile"></div><section class="assign-summary" id="assign-load" aria-live="polite"></section>','assign','배정하기');void loadAssignment();return}
 if(k==='change'){if(x==='confirm'){formDialog('요청 종결','<p>조치 결과를 확인했다면 요청을 종결할 수 있어요.</p>','confirm','확인하고 종결');return}await api('ticket/'+S.id+'/change',{action:x});await refresh();return}
 if(k==='explain'){const labels={done:'조치 결과',return:'추가 확인이 필요한 내용',reopen:'다시 여는 사유'};formDialog(labels[x],'<label class="field">'+labels[x]+'<textarea name="body" minlength="1" required maxlength="4000"></textarea></label><input name="action" type="hidden" value="'+x+'">','explain','저장하기');return}
 if(k==='metric-person'){
  if(S.mode!=='staff'||S.page!=='metrics'||!S.metrics?.team.some(t=>t.id===x))return;
  S.metricPerson=S.metricPerson===x?null:x;paintMetricPerson();return;
 }
 if(k==='seat'){
  S.seat=Number(x);
  if(S.page!=='seats'){S.page='seats';await refresh()}
  const seat=S.seats.find(x=>x.id===S.seat);if(seat){S.floor=seat.building+' · '+seat.floor;render();const info=q('#seat-facts');info?.focus();info?.scrollIntoView({block:'nearest'})}return
 }
 if(k==='seat-form'){
  const sel=S.seats.find(x=>x.id===S.seat);
  const labels=[['ip','IP 주소'],['asset','장비명'],['name','등록 사용자 (선택)'],['dept','부서 (선택)'],['building','건물'],['floor','층'],['zone','구역'],['seat','좌석 (선택)']];
  formDialog('IP 대장 등록 · 수정','<p class="muted sm">같은 IP를 저장하면 기존 정보를 갱신합니다.</p><div class="formgrid two">'+labels.map(([key,l])=>field(l,key,'','value="'+h(sel?.[key]||'')+'" maxlength="80" '+(['name','dept','seat'].includes(key)?'':'required'))).join('')+'</div>','seat-form','저장하기');return
 }
 if(k==='report-form'){
  const version=navigation,templates=await getReportTemplates();
  if(version!==navigation||S.page!=='reports')return;
  D.innerHTML='<section class="stack"><div class="row between"><h2>새 보고서 · 양식 선택</h2>'+btn('close-dialog','닫기')+'</div>'+
   Object.entries(templates).map(([id,t])=>'<button type="button" class="report-template-choice" data-act="report-template:'+h(id)+'"><strong>'+h(t.title)+'</strong><span>'+h(t.description)+'</span></button>').join('')+'</section>';
  D.setAttribute('aria-label','새 보고서 양식 선택');if(!D.open)D.showModal();return
 }
 if(k==='report-template'){reportForm(x);return}
 if(k==='report-view'||k==='report-edit'){
  const version=navigation;
  const [r,templates]=await Promise.all([api('report/'+Number(x)),getReportTemplates()]);
  if(version!==navigation||S.page!=='reports')return;
  if(k==='report-edit'){reportForm(r.template,r);return}
  const fields=templates[r.template]?.fields||[];
  D.innerHTML='<section class="stack"><div class="row between"><h2>'+h(r.title)+'</h2>'+btn('close-dialog','닫기')+'</div>'+
   '<p class="sm muted">'+h(reportTemplateTitle(r.template))+' · '+h(r.from_day)+' ~ '+h(r.to_day)+'</p>'+
   fields.map(f=>'<div class="report-answer"><b>'+h(f.label)+'</b><p class="desc">'+h(r.answers?.[f.key]||'미기재')+'</p></div>').join('')+
   (r.memo?'<div class="report-answer"><b>추가 메모</b><p class="desc">'+h(r.memo)+'</p></div>':'')+
   '<div class="report-answer"><b>'+(r.template==='team_summary'?'팀 전체 완료 티켓 · '+r.tickets.length+'건':'관련 완료 티켓')+'</b><p class="desc">'+(r.tickets||[]).map(t=>code(t.id)+' '+h(t.title)).join('<br>')+'</p>'+
   (!(r.tickets||[]).length?'<span class="sm muted">없음</span>':'')+'</div></section>';
  D.classList.add('report-editor');D.setAttribute('aria-label','보고서 보기');if(!D.open)D.showModal();return
 }
 if(k==='report'){
  const r=S.reports.find(r=>r.id===Number(y));if(!r)return;
  const labels={return:'보고서 반려',submit:'보고서 검토 요청',approve:'보고서 확정'};
  const memoField=x==='return'?'<label class="field">반려 사유<textarea name="memo" maxlength="2000" required></textarea></label>':
    x==='submit'&&(!r.template||r.template==='legacy')?'<label class="field">업무 요약<textarea name="memo" maxlength="2000">'+h(r.memo)+'</textarea></label>':
    x==='submit'?'<p>작성한 보고서를 팀장에게 제출합니다.</p>':'<p>보고서를 확정합니다.</p>';
  formDialog(labels[x],memoField+'<input name="action" type="hidden" value="'+x+'"><input name="id" type="hidden" value="'+y+'">','report-change','확인');return
 }

}
document.addEventListener('click',async e=>{
 if(gallery&&!e.target.closest('.photo-download-control'))showPhotoDownloadMenu(false);
 const el=e.target.closest('[data-act]');if(!el||el.disabled)return;
 el.disabled=true;try{await act(el.dataset.act,el,e.detail===0)}catch(err){notify(err.message)}finally{el.disabled=el.dataset.act==='notice-read-all'&&!inbox?.unread;if(el.dataset.act==='copy-code'&&D.open&&el.isConnected)el.focus()}
});
document.addEventListener('input',e=>{
 if(e.target.id==='query'){S.query=e.target.value;renderList()}
 if(e.target.id==='seat-query'){S.seatQuery=e.target.value;renderSeatSearch()}
 if(e.target.id==='profile-name')paintProfilePreview();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&staffWindow.id&&W.contains(e.target)){e.preventDefault();closeStaffWindow(true);return}
 if(gallery&&e.key==='Escape'&&showPhotoDownloadMenu(false,true)){e.preventDefault();return}
 const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
 if(gallery?.staff&&e.target?.closest?.('[data-photo-edge],[data-drag-grip]')&&arrows.includes(e.key)){
  e.preventDefault();
  if(!panelPos.max){
   const rect=P.getBoundingClientRect(),resize=e.target.closest('[data-photo-edge]');
   const d={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
   panelPos.x=rect.left+(resize?0:d[0]);panelPos.y=rect.top+(resize?0:d[1]);panelPos.mode='free';
   setPhotoSize(P.offsetWidth+(resize?d[0]:0),P.offsetHeight+(resize?d[1]:0));layoutPhoto();paintZoom();
  }return
 }
 if(gallery?.staff&&P.contains(e.target)&&e.key==='Escape'){
  if(gallery.zoom){resetZoom();paintZoom()}
  else if(panelPos.max){panelPos.max=false;renderGallery('photo-max')}
  else closeFloating();
  e.preventDefault();return
 }

});
document.addEventListener('change',e=>{
 const x=e.target;
 if(x.id==='compose-note')paintChatMode(x.form);
 if(x.id==='profile-photo'){
  clearProfilePreview();
  const file=x.files?.[0];
  if(file&&['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=8*1024*1024){
   profilePreviewUrl=URL.createObjectURL(file);
   const remove=q('#profile-remove',D);if(remove)remove.checked=false;
  }else if(file){x.value='';notify('8 MB 이하 PNG, JPG, WebP만 선택해 주세요.')}
  paintProfilePreview();
 }
 if(x.id==='profile-remove'){if(x.checked){const input=q('#profile-photo',D);if(input)input.value='';clearProfilePreview()}paintProfilePreview()}
 if(x.id==='report-from'||x.id==='report-to')renderReportTickets();
 if(x.name==='ticket_id'&&reportFormState&&x.closest('#report-ticket-picker')){
  const id=Number(x.value);
  if(x.checked)reportFormState.selected.add(id);else reportFormState.selected.delete(id);
  const count=q('#report-ticket-picker .muted',D),shown=q('#report-ticket-picker',D)?.querySelectorAll('input[name="ticket_id"]');
  if(count&&shown)count.textContent='기간 내 완료 '+shown.length+'건 · 선택 '+[...shown].filter(i=>i.checked).length+'건 (최대 30건)';
 }
 if(x.id==='assign-person')void loadAssignment();
 if(x.id==='issue-filter'){S.issueFilter=x.value;renderList()}
 if(x.id==='filter'){S.filter=x.value;renderList()}
 if(x.id==='mine'){S.mine=x.checked;renderList()}
 if(x.id==='files'){addFiles(x.files);x.value=''}
 if(x.id==='floor'){S.floor=x.value;S.seat=null;render()}
});
document.addEventListener('paste',e=>{if(!e.target.closest('#intake'))return;const items=[...e.clipboardData.files];if(items.length){e.preventDefault();addFiles(items)}});
document.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target;
 // Named form controls can override f.id (including a field named "id").
 const formId=f.getAttribute('id');
 const errBox=q('[data-form-error]',f);
 if(errBox){errBox.hidden=true;errBox.textContent=''}
 const d=new FormData(f);const body=Object.fromEntries(d);const button=q('button[type=submit]',f);if(button?.disabled)return;if(button)button.disabled=true;
 try{
  switch(formId){
   case 'login': S.actor=(await api('login',body)).actor;S.mode='staff';S.page='queue';S.id=null;await refresh();break;
   case 'profile-form':{
    const payload=new FormData();payload.append('name',d.get('name'));
    const file=d.get('photo');
    if(file?.size)payload.append('photo',await prepareAvatar(file),'profile.png');
    else if(d.get('remove_photo')==='1')payload.append('remove_photo','1');
    const result=await api('profile',payload);
    S.actor=result.actor;
    await syncData();
    const rail=q('.railfoot');if(rail)rail.innerHTML=profileButton();paintHsfProfile();
    D.close();q('[data-act="profile"]')?.focus();notify('프로필을 저장했습니다.');break
   }
   case 'intake': {
    for(const image of files)d.append('files',image);
    const t=await api('tickets',d);
    try{if(d.has('contactSave'))localStorage.setItem('itoc-contact',JSON.stringify(Object.fromEntries(['name','dept','phone'].map(k=>[k,body[k]||'']))));else localStorage.removeItem('itoc-contact')}catch(_){}
    clearFiles();S.id=t.id;await refresh();
    formDialog('요청이 접수됐어요','<p>다른 브라우저에서 조회하려면 이 정보를 보관하세요. 확인코드는 다시 표시되지 않습니다.</p><kbd>'+code(t.id)+'</kbd><div class="receipt-code"><input id="receipt-code" type="text" readonly value="'+h(t.code)+'" aria-label="확인코드" autocomplete="off" spellcheck="false">'+iconBtn('copy-code','확인코드 복사','copy','receipt-copy')+'</div><p class="sm receipt-copy-status" id="receipt-copy-status" role="status"></p>','receipt','닫기');
    break
   }
   case 'receipt':D.close();showGuestTicket();updateLiveIndicator();break;
   case 'unlock': {
    const id=Number(body.id.trim().replace(/^IT-/i,''));const t=await api('unlock',{id,code:body.code});S.id=t.id;if(D.open)D.close();await refresh();showGuestTicket();updateLiveIndicator();break
   }
   case 'chat': {
    const mode=S.mode,tid=mode==='staff'?staffWindow.id:S.id;
    if(!tid||(mode==='staff'&&tid!==S.id))break;
    if(mode==='staff'&&body.feedback_id){
     await api('ticket/'+tid+'/feedback',{action:'reply',feedback_id:Number(body.feedback_id),body:body.body});
    }else await api('ticket/'+tid+'/post',{view:mode,body:body.body,note:body.note==='on'});
    if(mode==='staff'){
     const draftKey=staffDraftKey(tid,body.feedback_id),draft=staffWindow.drafts.get(draftKey);
     if(draft?.value===body.body&&!f.isConnected)staffWindow.drafts.delete(draftKey);
     if(S.mode!==mode||staffWindow.id!==tid||S.id!==tid||!f.isConnected)break;
    }
    const flag=q('#compose-note',f);
    const keepPrivate=Boolean(flag?.checked);
    f.reset();
    if(flag&&keepPrivate)flag.checked=true;
    if(S.mode==='staff'){paintChatMode(f);await pullStaffChat();if(body.feedback_id)await syncData()}else await syncData();
    q('#chat input[name=body]')?.focus();break
   }
   case 'staff-chat-delete': {
    const tid=Number(body.ticket_id), post=Number(body.post_id);
    if(S.mode!=='staff'||S.id!==tid||staffWindow.id!==tid||!Number.isSafeInteger(post)||
       !canRemoveChatPost(S.ticket?.posts.find(p=>p.id===post),S.actor))throw Error('이 메시지를 삭제할 수 없습니다.');
    await api('ticket/'+tid+'/remove-post',{post_id:post});
    D.close();
    const next=await api('ticket/'+tid+'?view=staff');
    if(S.mode==='staff'&&S.id===tid&&S.ticket?.id===tid)updateDetail(next,'staff');
    break
   }
   case 'metric-range': {
    if(!body.from||!body.to||body.from>body.to)throw Error('시작일과 종료일을 확인해 주세요.');
    const next=await api('metrics'+metricParams(body.from,body.to));
    if(!f.isConnected||S.page!=='metrics'||S.mode!=='staff')break;
    S.metricFrom=next.from_day;S.metricTo=next.to_day;S.metrics=next;render();q('#metric-range button')?.focus();
    break
   }
   case 'classify':await api('ticket/'+S.id+'/issue',body);D.close();await refresh();notify('이슈 유형을 저장했습니다.');break;
   case 'feedback-action':await api('ticket/'+S.id+'/feedback',body);D.close();await refresh();notify({request:'협업 센터에 올렸습니다.',reply:'내부 피드백을 남겼습니다.',close:'피드백 요청을 닫았습니다.'}[body.action]);break;
   case 'end':await api('end',{});S.id=null;if(R.open)R.close();D.close();await refresh();notify('이 브라우저에서 조회를 종료했습니다.');break;
   case 'assign':case 'explain':case 'confirm':
    if(formId==='assign')body.action='assign';if(formId==='confirm')body.action='confirm';
    await api('ticket/'+S.id+'/change',body);D.close();await refresh();break;
   case 'seat-form':await api('seats',body);D.close();await refresh();notify('IP 대장을 저장했습니다.');break;
   case 'report-form':{
    const answers=Object.fromEntries(Object.entries(body).filter(([k])=>k.startsWith('answer_')).map(([k,v])=>[k.slice(7),v]));
    const ticket_ids=d.getAll('ticket_id').map(Number);
    const payload={from:body.from,to:body.to,title:body.title,template:body.template,answers,ticket_ids,memo:body.memo};
    await api(body.report_id?'report/'+Number(body.report_id)+'/edit':'reports',payload);
    D.close();await refresh();notify(body.report_id?'보고서 수정을 저장했습니다.':body.template==='team_summary'?'전체 실적 보고서를 만들었습니다.':'보고서 초안을 저장했습니다.');break
   }
   case 'report-change':await api('report/'+body.id+'/change',body);D.close();await refresh();break;
  }
 }catch(err){if(errBox){errBox.textContent=err.message;errBox.hidden=false}else notify(err.message)}finally{if(button)button.disabled=false}
});
function staffChatUnread(t){
 if(!t||t.assignee!==S.actor?.id)return 0;
 if(!Array.isArray(t.posts))return t.unread||0;
 return t.posts.filter(p=>p.side==='guest'&&p.id>(t.chat_read||0)).length;
}
function staffChatLabel(t){
 const n=staffChatUnread(t);
 return '1:1 대화'+(n?' ('+n+')':'');
}
function updateStaffChatLabel(){
 if(!S.ticket)return;
 for(const label of document.querySelectorAll('#staff-detail [data-chat-label]'))label.textContent=staffChatLabel(S.ticket);
}
function updateStaffChatJump(){
 const button=staffWindow.id?q('#chat-latest',W):null;
 if(button){
  const n=S.ticket?.assignee===S.actor?.id?staffChatUnread(S.ticket):staffChat.newCount;
  button.hidden=!n;button.textContent='새 메시지 '+n+'건 · 최신으로 이동';
 }
}
function markStaffChatIfVisible(){
 if(!staffWindow.id||document.hidden||!W.classList.contains('work-front')||D.open)return;
 const t=S.ticket,uid=S.actor?.id,tid=staffWindow.id,line=q('#timeline',W);
 if(t?.id!==tid||t.assignee!==uid||!line||line.scrollHeight-line.scrollTop-line.clientHeight>=48||!staffChatUnread(t))return;
 const through=t.posts.reduce((last,p)=>p.side==='guest'?Math.max(last,p.id):last,0);
 const pending=staffChat.readPending;
 if((pending.get(tid)||0)>=through)return;
 pending.set(tid,through);
 return api('staff-chat/'+tid+'/read',{through}).then(result=>{
  if(S.actor?.id!==uid||!Number.isSafeInteger(result.chat_read))return;
  if(S.ticket?.id===tid&&S.ticket.assignee===uid){
   S.ticket.chat_read=Math.max(S.ticket.chat_read||0,result.chat_read);
   updateStaffChatLabel();updateStaffChatJump();renderList();
  }
 }).catch(()=>{}).finally(()=>{if(pending.get(tid)===through)pending.delete(tid)});
}
W.addEventListener('scroll',e=>{if(e.target===q('#timeline',W))markStaffChatIfVisible()},true);
function staffCursor(){
 return (S.ticket?.posts||[]).reduce((max,p)=>Math.max(max,p.id),0);
}
function bindStaffChat(){
 const tid=S.mode==='staff'&&S.actor&&S.ticket?.id===S.id?S.id:null;
 if(tid===staffChat.id)return;
 staffChat.source?.close();staffChat.source=null;staffChat.id=tid;staffChat.ready=false;
 staffChat.newCount=0;staffChat.pulling=false;updateStaffChatJump();
 if(!tid||typeof EventSource==='undefined'){updateLiveIndicator();return}
 const source=new EventSource('/api/staff-chat/'+tid+'/events?after='+staffCursor());
 staffChat.source=source;
 source.addEventListener('ready',()=>{if(staffChat.source===source){staffChat.ready=true;updateLiveIndicator()}});
 source.addEventListener('posts',e=>{
  if(staffChat.source!==source)return;
  try{appendStaffPosts(tid,JSON.parse(e.data))}catch(_){pullStaffChat()}
 });
 source.addEventListener('error',()=>{if(staffChat.source===source){staffChat.ready=false;updateLiveIndicator();pullStaffChat()}});
}
function appendStaffPosts(tid,items){
 if(S.mode!=='staff'||S.id!==tid||S.ticket?.id!==tid||!Array.isArray(items))return;
 const known=new Set(S.ticket.posts.map(x=>x.id));
 const fresh=items.filter(x=>Number.isSafeInteger(x?.id)&&!known.has(x.id));
 if(!fresh.length)return;
 const timeline=staffWindow.id===tid?q('#timeline',W):null;
 const editor=staffWindow.id===tid?q('#chat input[name=body]',W):null;
 const typing=editor&&editor===document.activeElement;
 const atEnd=timeline&&timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<72;
 const hadCursor=staffCursor();
 S.ticket.posts=[...S.ticket.posts,...fresh].sort((a,b)=>a.id-b.id);
 updateStaffChatLabel();
 if(!timeline){renderList();return}
 if(fresh[0].id>hadCursor&&typeof timeline.insertAdjacentHTML==='function')timeline.insertAdjacentHTML('beforeend',postHTML(fresh));
 else timeline.innerHTML=postHTML(S.ticket.posts);
 if(typing||atEnd){timeline.scrollTop=timeline.scrollHeight;staffChat.newCount=0;markStaffChatIfVisible()}
 else staffChat.newCount+=fresh.filter(x=>x.side==='guest').length;
 updateStaffChatJump();
}
async function pullStaffChat(){
 const tid=staffChat.id;if(!tid||staffChat.pulling)return;
 staffChat.pulling=true;
 try{appendStaffPosts(tid,await api('staff-chat/'+tid+'/new?after='+staffCursor()))}catch(_){}
 finally{if(staffChat.id===tid)staffChat.pulling=false}
}
function updateLiveIndicator(){
 for(const el of document.querySelectorAll('[data-live-indicator]'))el.textContent=(S.mode==='staff'?staffChat.ready:streamReady)?'실시간 연결':'자동 갱신';
}
function manageLive(){
 const view=S.mode==='staff'?(S.actor?'staff':''):(S.list.length?'guest':'');
 if(view===liveView)return;
 live?.close();live=null;liveView=view;streamReady=false;
 if(!view||typeof EventSource==='undefined'){updateLiveIndicator();return}
 const stream=new EventSource('/api/events?view='+view);live=stream;
 stream.addEventListener('ready',()=>{if(live===stream){streamReady=true;updateLiveIndicator();syncData()}});
 stream.addEventListener('changed',()=>{if(live===stream)syncData()});
 stream.addEventListener('error',()=>{if(live===stream){streamReady=false;updateLiveIndicator()}});
}
function updateDetail(t,v,profileChanged=false){
 const area=q(v==='staff'?'#staff-detail':'#guest-detail');
 if(!area||!t)return;
 if(v==='staff'&&S.ticket?.id===t.id){
  appendStaffPosts(t.id,t.posts);
  // A slow status snapshot must not remove posts already received on the direct stream.
  const received=new Map(S.ticket.posts.map(p=>[p.id,p]));
  for(const p of t.posts)if(!received.get(p.id)?.deleted_at||p.deleted_at)received.set(p.id,p);
  t.posts=[...received.values()].sort((a,b)=>a.id-b.id);
  if(t.assignee===S.ticket.assignee&&t.assignee===S.actor?.id)t.chat_read=Math.max(t.chat_read||0,S.ticket.chat_read||0);
 }
 if(!profileChanged&&JSON.stringify(t)===JSON.stringify(S.ticket))return;
 const prior=S.ticket;
 const shape=({posts,unread,chat_read,updated,...x})=>JSON.stringify(x);
 if(v==='staff'){
  if(!prior||shape(prior)!==shape(t)){
   const launchFocused=q('[data-act="staff-chat-open"]',area)===document.activeElement;
   area.innerHTML=(hsfShell?btn('phone-ticket-list','목록으로','it-phone-back'):'')+detail(t,true);
   if(launchFocused)q('[data-act="staff-chat-open"]',area)?.focus({preventScroll:true});
  }else if(profileChanged){
   for(const [selector,id,fallback] of [
    ['[data-assignee-profile]',t.assignee,t.assignee_name||'미배정'],
    ['[data-feedback-profile]',t.feedback?.requester,t.feedback?.requester_name]
   ]){
    const label=q(selector,area);
    if(label&&fallback)label.innerHTML=operatorBadge(id,fallback);
   }
  }
  S.ticket=t;updateStaffChatLabel();syncStaffWindow(t,true);bindStaffChat();updateLiveIndicator();markStaffChatIfVisible();return;
 }
 const line=q('#timeline',area);
 if(prior&&line&&shape(prior)===shape(t)){
  const atBottom=line.scrollHeight-line.scrollTop-line.clientHeight<55;
  line.innerHTML=postHTML(t.posts,false);
  if(atBottom)line.scrollTop=line.scrollHeight;
 }else{
  const old=q('#chat input[name=body]',area),focus=old===document.activeElement;
  const draft=old?.value,start=old?.selectionStart,end=old?.selectionEnd;
  area.innerHTML=detail(t,false);
  const tl=q('#timeline',area);if(tl)tl.scrollTop=tl.scrollHeight;
  const fresh=q('#chat input[name=body]',area);
  if(fresh&&draft){fresh.value=draft;if(focus){fresh.focus();fresh.setSelectionRange(start,end)}}
 }
 S.ticket=t;updateLiveIndicator();
}
async function syncData(){
 if(document.hidden||A.getAttribute('aria-busy')==='true'||(S.mode==='staff'&&!S.actor))return;
 if(polling){pendingSync=true;return}
 polling=true;
 const ver=navigation,v=S.mode,id=S.id,noticeRevision=inboxRevision;
 try{
  const [list,t,team,notices,history]=await Promise.all([api('tickets?view='+v),id&&(v==='staff'||R.open)?api('ticket/'+id+'?view='+v):null,v==='staff'?api('team'):null,v==='staff'?api('notifications'):null,v==='staff'&&S.page==='collab'?api('feedback-history'):null]);
  if(ver!==navigation||S.id!==id||S.mode!==v)return;
  if(noticeRevision===inboxRevision)applyInbox(notices);
  const profileChanged=team?applyTeam(team):false;
  if(history){S.feedbackHistory=history;paintCollabHistory();}
  if(profileChanged||JSON.stringify(S.list)!==JSON.stringify(list)){
   S.list=list;
   if(v==='staff'&&S.page==='collab'&&id&&(S.ticket?.feedback||t?.feedback)&&!openRequests().some(row=>row.id===id)){await refresh();return}
   renderList();syncHsfSession();
   if(v==='staff'){
    const count=q('#collab-count');if(count)count.textContent=openRequests().length;
    if(S.page==='queue'){
     paintQueueStatus();
    }

   }
  }
  if(t){
   const previousUnread=S.ticket?.unread||0;
   updateDetail(t,v,profileChanged);
   if(v==='guest'&&R.open&&t.unread){
    await api('ticket/'+id+'/seen',{});
    if(t.unread!==previousUnread)notify('담당자의 새 메시지가 도착했습니다.');
    S.list=S.list.map(row=>row.id===id?{...row,unread:0}:row);renderList();
   }
  }
 }catch(_){/* Reconnection and the fallback retry transient failures. */}finally{
  polling=false;if(pendingSync){pendingSync=false;queueMicrotask(syncData)}
 }
}
setInterval(()=>{if(!streamReady)syncData()},1100);
setInterval(()=>{if(!document.hidden&&staffChat.id&&!staffChat.ready)pullStaffChat()},700);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncData();markStaffChatIfVisible()}});
let hsfShell,hsfSessionKey;
function syncHsfSession(){
 if(!hsfShell)return;
 const key=S.actor?S.actor.id+':'+S.actor.role:null;
 if(key!==hsfSessionKey){
  hsfSessionKey=key;
  hsfShell.setImmersive(!S.actor);
  hsfShell.setNav(S.actor?hsfNav():[]);
 }
 hsfShell.setActive(S.actor?S.page:null);
 hsfShell.setBadge('collab',S.actor?(openRequests().length||null):null);
 paintHsfProfile();
}
function paintHsfProfile(){
 const foot=q('.hsf-profile-slot');if(!foot)return;
 const key=JSON.stringify(S.actor?[S.actor.id,S.actor.name,S.actor.real_name,S.actor.role,S.actor.photo_url]:null);
 if(foot.dataset.actor===key)return;
 const restore=foot.contains(document.activeElement);
 foot.dataset.actor=key;foot.hidden=!S.actor;
 foot.innerHTML=S.actor?profileButton():'';
 if(restore)q('.hsf-profile-edit',foot)?.focus({preventScroll:true});
}
function hsfPaintLook(){
 staffTheme=document.documentElement.dataset.theme;
 syncStaffTheme();
 const design=document.documentElement.dataset.design;
 document.querySelectorAll('[data-hsf-design]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hsfDesign===design)));
 const toggle=q('[data-hn-theme-toggle]');
 if(toggle)toggle.innerHTML=icon(staffTheme==='dark'?'sun':'moon');
}
function hsfNav(){
 const view=(id,ico)=>({id,label:pages.find(x=>x[0]===id)[1],href:'#/'+id,icon:ico});
 const nav=[
  {id:'support',label:'지원 업무',icon:'ticket',items:[view('queue','ticket'),view('collab','info')]},
  {id:'asset',label:'자산 관리',icon:'data',items:[view('seats','data')]},
  {id:'records',label:'실적 · 보고',icon:'chart',items:[view('metrics','chart'),view('reports','list')]}
 ];
 if(S.actor.role==='lead')nav[2].items.push(view('operations','clock'));
 return nav;
}

function mountHsf(){
 const toggle=document.createElement('div');
 toggle.className='hsf-switch';toggle.setAttribute('role','group');toggle.setAttribute('aria-label','시안과 밝기 비교');
 toggle.innerHTML='<button type="button" data-hsf-design="classic">클래식</button><button type="button" data-hsf-design="ember">Ember</button><button type="button" data-hn-theme-toggle></button>';
 toggle.addEventListener('click', e=>{
   const choice=e.target.closest('[data-hsf-design]')?.dataset.hsfDesign;
   if(choice)HN.setDesign(choice);
 });
 const bell=document.createElement('div');bell.className='hsf-bell-slot';bell.innerHTML=notificationButton();
 const cfg={brand:{name:'ITOC',family:'IT 지원',href:'#/queue'},nav:hsfNav(),
  main:A,active:'queue',routing:'hash',storagePrefix:'itoc.hsf.preview',lookPicker:false,actions:[toggle,bell],
  onRoute(item){if(!S.actor)return;const id=item?.id||'queue';if(id!==S.page){if(D.open)D.close();closeFloating();void act('page:'+id).catch(e=>notify(e.message))}}
 };
 const issues=HN.validateAdapter(cfg);
 if(issues.length)console.error('메뉴 구성 오류',issues);
 hsfShell=HN.createShell(q('#hsf-mount'),cfg);
 const brandMark=q('.hn-brand .hn-mascot.placeholder',hsfShell.el);
 if(brandMark)brandMark.replaceChildren(HN.icon('ticket'));
 const home=document.createElement('button');
 home.type='button';home.className='it-ember-phone-home';home.dataset.act='ember-phone-home';
 home.setAttribute('aria-label','홈 · 요청 센터');home.title='홈 · 요청 센터';
 const mark=document.createElement('span');mark.className='hn-mascot';mark.setAttribute('aria-hidden','true');
 mark.append(HN.icon('ticket'));home.append(mark);
 q('.hn-topbar',hsfShell.el)?.prepend(home);
 const foot=q('.hn-side-foot',hsfShell.el);
 if(foot)foot.classList.add('hsf-profile-slot');
 paintHsfProfile();
 window.addEventListener('hn:theme',hsfPaintLook);
 hsfPaintLook();
}
(async()=>{
 try{
  const me=await api('me');
  if(me.build!==BUILD){
   A.innerHTML='<main id="main" class="portal"><section class="panel stack"><h1>ITOC 버전이 일치하지 않습니다.</h1><p>화면 '+BUILD+' / 서버 '+h(me.build||'이전 버전')+'</p><p>실행 중인 서버를 종료하고 최신 ZIP을 푼 ITOC-v1 폴더에서 다시 실행해 주세요.</p></section></main>';
   A.setAttribute('aria-busy','false');return
  }
  S.actor=me.actor;S.demo=me.demo;S.issues=me.issues||{};await refresh()
 }catch(err){A.textContent='지원 센터를 열지 못했습니다. '+err.message;A.setAttribute('aria-busy','false')}
})();
