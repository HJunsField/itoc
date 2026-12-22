/*
 * Event-level regression. It models the standard form named-property behavior,
 * not a browser rendering test. Test exact page routes plus handler dispatch.
 */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync('web/app.js','utf8');
const fixtures={actor:null,demo:true,build:'1.4.30',issues:{network:'네트워크·인터넷',device:'PC·장비'}};
const tick=()=>new Promise(r=>setImmediate(r));
const sample={id:21,issue:'device',issue_label:'PC·장비',title:'가상 요청 21',assignee:'min',assignee_name:'가상 담당자',state:'active',posts:[],files:[{id:19,name:'ticket.png'}],created:'2036-01-01T07:00:00+09:00',
 feedback:{id:1,replies:2,question:'케이블부터 확인하면 될까요?',requester:'min',requester_name:'가상 담당자',created:'2036-01-01T09:00:00+09:00'}};
function simulate(path, source=script, initial=null, build=fixtures.build) {
 const hooks={}, els=new Map(), calls=[], revoked=[], streams=[], clipboard=[];
 class Elem {
   open=false;
   dataset={};
   append(){}
   setAttribute(k,v){this[k]=v} getAttribute(k){return this.attrs?.[k]??this[k]??null} removeAttribute(k){delete this[k]}
   addEventListener(k,fn){const prev=(this.events??={})[k];this.events[k]=prev?(...a)=>{prev(...a);return fn(...a)}:fn}
   classList={add(){},remove(){}};
   focus(){} reset(){} setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b} scrollIntoView(){} contains(){return false}
   style={removeProperty(k){delete this[k]},getPropertyValue(k){return this[k]||''},setProperty(k,v){this[k]=v}};offsetWidth=360;offsetHeight=320
   getBoundingClientRect(){return {left:204,top:84}}
   classList=new class {
     items=new Set();
     add(...names){names.forEach(n=>this.items.add(n))}
     remove(...names){names.forEach(n=>this.items.delete(n))}
     contains(n){return this.items.has(n)}
     toggle(n,on=!this.contains(n)){if(on)this.add(n);else this.remove(n);return on}
   }
   insertAdjacentHTML(k,v){this.innerHTML=(this.innerHTML||'')+v}
   isConnected=true;scrollHeight=300;scrollTop=0;clientHeight=100;
   setPointerCapture(){}
   showModal(){this.open=true} close(){this.open=false;this.events?.close?.()}
   querySelector(s){return element(s)}
   querySelectorAll(s){return this.matches?.[s]||[]}
 }
 function element(s){if(s==='input[name=body]')s='#chat input[name=body]';if(!els.has(s))els.set(s,new Elem());return els.get(s)}
 const prior={...sample,id:22,title:'비슷한 장비 문제',feedback:null,done_at:'2036-01-01T09:00:00+09:00',state:'closed',solution:'전원을 확인했습니다.'};
 const seats=[
 {id:8,asset:'PC-A',name:'한가람',dept:'운영팀',ip:'192.0.2.25',building:'본관',floor:'1층',zone:'A',seat:'A-01'},
 {id:9,asset:'PC-B',name:'하나리',dept:'재무팀',ip:'192.0.2.42',building:'본관',floor:'4층',zone:'B',seat:'B-09'}];
 const team={items:[{id:'min',name:'가상 담당자',role:'agent',photo_url:null}]};
 const notices={items:[]};let chatRead=0;
 const sandbox={
  EventSource: class {
   constructor(url){this.url=url;this.closed=false;this.events={};streams.push(this);}
   addEventListener(k,fn){this.events[k]=fn}
   close(){this.closed=true}
  },
  console,URLSearchParams,navigator:{clipboard:{writeText:async v=>clipboard.push(v)}},innerWidth:1200,innerHeight:820,addEventListener(){},queueMicrotask, location:{pathname:path,hash:'',href:'http://localhost'+path,protocol:'http:',assign:u=>calls.push(['navigate',u])},
  document:{createElement(){return {click(){calls.push(['download',this.href])},remove(){}}},body:element('body'),documentElement:Object.assign(element('html'),{dataset:{design:'classic',theme:'light'}}),querySelector:element,addEventListener(k,v){(hooks[k]??=[]).push(v)},querySelectorAll(s){if(s.includes('data-chat-label'))return [element('[data-chat-label]')];if(s.includes('staff-chat-open'))return [element('[data-act="staff-chat-open"]')];return[]},hidden:false},
  URL:class extends URL {static createObjectURL(f){return 'blob:http://localhost/'+f.name;} static revokeObjectURL(u){revoked.push(u)}},
  FormData:class {constructor(form){this.d=new Map(Object.entries(form?.data||{}))} [Symbol.iterator](){return this.d[Symbol.iterator]()} get(k){return this.d.get(k)} getAll(k){const v=this.d.get(k);return v==null?[]:Array.isArray(v)?v:[v]} has(k){return this.d.has(k)} append(k,v){this.d.set(k,v)}},
  fetch:async(u,o)=>{
   const data=typeof o.body==='string'?JSON.parse(o.body):null;calls.push([u,data]);
   if(u==='/api/notifications'||u==='/api/notifications/read'){
    if(u.endsWith('/read'))for(const n of notices.items)if(n.id===data.id||n.id<=data.through)n.seen=1;
    return {ok:true,json:async()=>({items:structuredClone(notices.items),unread:notices.items.filter(x=>!x.seen).length})};
   }
   if(u==='/api/staff-chat/21/read'){
    chatRead=Math.max(chatRead,data.through);
    return {ok:true,json:async()=>({chat_read:chatRead})};
   }
   if(u==='/api/team')return {ok:true,json:async()=>structuredClone(team.items)};
   if(u==='/api/me')return {ok:true,json:async()=>({...fixtures,actor:initial,build})};
   if(u==='/api/tickets?view=staff'&&initial)return {ok:true,json:async()=>[sample,prior]};
   if(u==='/api/ticket/21?view=guest')return {ok:true,json:async()=>sample};
   if(u==='/api/ticket/21?view=staff'&&initial)return {ok:true,json:async()=>sample};
   if(u==='/api/report/8/xlsx-options')return {ok:true,json:async()=>({issues:[{value:'device',label:'PC·장비'}],workers:[{value:'0',label:'가상 담당자'}]})};
   if(u==='/api/report-templates')return {ok:true,json:async()=>({
    incident:{title:'장애 대응 보고',description:'영향과 조치',fields:[{key:'impact',label:'영향 범위',required:true}]},
    recurring:{title:'반복 이슈 개선 제안',description:'개선 판단',fields:[{key:'pattern',label:'반복 현상',required:true}]},
    ...(initial?.role==='lead'?{team_summary:{title:'전체 실적 보고서',description:'기간 내 완료 내역 자동 포함',fields:[]}}:{})})};
   if(u==='/api/report/8')return {ok:true,json:async()=>({id:8,title:'월간 보고',author:'lead',state:'draft',template:'incident',answers:{impact:'네트워크 영향'},tickets:[],from_day:'2036-01-01',to_day:'2036-01-31'})};
   if(u==='/api/reports')return {ok:true,json:async()=>[{id:8,title:'월간 보고',author:'lead',state:'draft',from_day:'2036-01-01',to_day:'2036-01-31'}]};
   if(u==='/api/seats')return {ok:true,json:async()=>seats};
   if(u.startsWith('/api/metrics?'))return {ok:true,json:async()=>({team:[{name:'가상 직원',completed:3,closed:1,minutes:80}],received:5,completed:3,closed:1,issues:[{issue:'device',label:'PC·장비',n:5}],from_day:new URL(u,'http://localhost').searchParams.get('from'),to_day:new URL(u,'http://localhost').searchParams.get('to')})};
   if(u==='/api/tickets')return {ok:true,json:async()=>({id:21,code:'SAMPLE-CODE-21'})};
   if(u.startsWith('/api/assignment-load?'))return {ok:true,json:async()=>({day:'2036-01-01',active:1,waiting:2,completed:3,work:[sample]})};
   if(u==='/api/login'&&data.password!=='demo-ticket-1')return {ok:false,json:async()=>({error:'wrong password'})};
   if(u==='/api/login')return {ok:true,json:async()=>({actor:{id:'lead',name:'가상 팀장',role:'lead'}})};
   if(u==='/api/profile')return {ok:true,json:async()=>({actor:{id:'lead',name:o.body.get('name'),role:'lead',photo_url:null}})};
   if(u==='/api/unlock')return {ok:true,json:async()=>({id:21})};
   return {ok:true,json:async()=>[]};
  },structuredClone,setInterval(){},setTimeout(){},clearTimeout(){},scrollTo(){},Intl
 };
 sandbox.window=sandbox;
 const c=vm.createContext(sandbox);
 vm.runInContext(source,c);
 const run=(name,e)=>hooks[name][0](e);
 async function form(r,body){
   const f=new Elem();f.attrs={id:r};f.data=body;f.id={tagName:'INPUT',name:'id'}; // Same name collision as real HTML.
   await run('submit',{target:f,preventDefault(){}});
 }
 return {el:element,calls,run,revoked,form,c,streams,clipboard,team,notices,doc:sandbox.document};
}
(async()=>{
 const staff=simulate('/staff');await tick();
 assert.match(staff.el('#app').innerHTML,/인프라팀 로그인/);
 assert.doesNotMatch(staff.doc.body.className||'',/hsf-comparison/);
 assert.match(script,/classList\.toggle\('hsf-comparison',Boolean\(hsfShell\)\)/);
 await staff.form('login',{id:'lead',password:'wrong'});
 assert.equal(staff.el('[data-form-error]').textContent,'wrong password');
 assert.equal(staff.el('[data-form-error]').hidden,false);
 await staff.form('login',{id:'lead',password:'demo-ticket-1'});
 assert.match(staff.el('#app').innerHTML,/요청 센터/);
 assert.doesNotMatch(staff.el('#app').innerHTML,/data-act="home"|직원 화면/);
 assert.match(staff.el('#app').innerHTML,/data-act="staff-theme"[^>]*><svg/);
 assert.doesNotMatch(staff.el('#app').innerHTML,/>라이트\/다크</);
 assert.match(staff.el('#app').innerHTML,/navcaption">운영 메뉴</);
 const peer=simulate('/staff',script,{id:'ji',name:'다른 운영자',role:'agent'});await tick();
 const avatar='/api/profile/photo/min?v=test';
 peer.team.items=[{id:'min',name:'운영 닉네임',role:'agent',real_name:'예시 본명',photo_url:avatar}];
 const chat=peer.el('#chat input[name=body]');
 chat.value='작성 중인 답장';chat.selectionStart=3;chat.selectionEnd=3;peer.doc.activeElement=chat;
 await vm.runInContext('syncData()',peer.c);
 assert.match(peer.el('[data-assignee-profile]').innerHTML,/운영 닉네임 \(예시 본명\)/);
 assert.match(peer.el('[data-assignee-profile]').innerHTML,/profile\/photo\/min/);
 assert.equal(chat.value,'작성 중인 답장');
 assert.equal(chat.selectionStart,3);
 const samplePosts=JSON.stringify([{side:'agent',author:'저장된 이름',author_uid:'min',created:sample.created,body:'test'}]);
 assert.match(vm.runInContext('postHTML('+samplePosts+',true)',peer.c),/운영 닉네임 \(예시 본명\)/);
 assert.doesNotMatch(vm.runInContext('postHTML('+samplePosts+',false)',peer.c),/운영 닉네임|예시 본명|<img/);
 assert.match(peer.el('#app').innerHTML,/data-act="notifications" data-unread="false"/);
 assert.doesNotMatch(peer.el('#app').innerHTML,/data-act="jump"/);
 peer.notices.items=[{id:42,tid:21,kind:'reply',seen:0,title:'테스트 알림 티켓',created:sample.created}];
 await vm.runInContext('syncData()',peer.c);
 const bell=peer.el('[data-act="notifications"]');
 assert.equal(bell['aria-label'],'알림, 읽지 않은 알림 1건');
 assert.equal(bell['data-unread'],'true');
 assert.equal(bell['data-pulse'],undefined);
 assert.match(bell.innerHTML,/class="notice-vibration"/);
 assert.doesNotMatch(bell.innerHTML,/notice-badge/);
 assert.match(bell.innerHTML,/notice-count" aria-hidden="true">1</);
 await vm.runInContext("act('notifications')",peer.c);
 assert.match(peer.el('#dialog').innerHTML,/모두 읽음/);
 assert.match(peer.el('#notice-rows').innerHTML,/직원 답장.*테스트 알림 티켓/);
 await vm.runInContext("act('notice:42')",peer.c);
 assert.equal(peer.el('#dialog').open,false);
 assert.equal(bell['data-unread'],'false');
 assert.equal(vm.runInContext('S.id',peer.c),21);
 peer.notices.items.unshift({id:43,tid:21,kind:'assigned',seen:0,title:'테스트 알림 티켓',created:sample.created});
 await vm.runInContext('syncData()',peer.c);
 await vm.runInContext("act('notifications')",peer.c);
 await vm.runInContext("act('notice-read-all')",peer.c);
 assert.equal(peer.el('#notice-total').textContent,'읽지 않은 알림 없음');
 await vm.runInContext("act('close-dialog')",peer.c);
 const themeButton=staff.el('[data-act="staff-theme"]');
 await vm.runInContext("act('staff-theme',q('[data-act=staff-theme]'))",staff.c);
 assert.equal(staff.el('body')['data-staff-theme'],'dark');
 assert.equal(themeButton.innerHTML,undefined); // Only the passed button is updated; the page is not re-rendered.
 await vm.runInContext("act('staff-theme',q('[data-act=staff-theme]'))",staff.c);
 assert.equal(staff.el('body')['data-staff-theme'],'light');
 const css=fs.readFileSync('web/style.css','utf8');
 assert.match(css,/data-staff-theme=dark\] #app \.zone\{background:var\(--staff-zone\)/);
 assert.match(css,/background:linear-gradient\(165deg,#293d5e,#1e304c 72%\)/);
 assert.match(css,/data-staff-theme="dark"\] \.frame \.rail\{[^}]+background:#202d40/);
 assert.match(css,/data-staff-theme=dark\]\{[^}]+--staff-canvas:#253346/);
 assert.match(css,/--staff-surface:#2d3d51/);
 assert.match(css,/notice-glyph path\{fill:var\(--notice-fill\)/);
 assert.match(css,/--notice-fill:#ffce54/);
 assert.match(css,/@keyframes notice-vibrate/);
 assert.match(css,/data-unread="true"\] \.notice-glyph\{animation:notice-ring 3.6s ease-in-out infinite\}/);
 assert.match(css,/0%,24%,100%\{transform:rotate\(0\)\}/);
 assert.match(css,/\.compose-field\[data-private="true"\]/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\s+.notice-toggle[^}]+animation:none/);
 assert.match(css,/tablewrap tr\.active td.*background:var\(--staff-selection\)/);
 await vm.runInContext("act('profile')",staff.c);
 assert.match(staff.el('#dialog').innerHTML,/내 프로필 편집.*닉네임.*본명.*프로필 사진/);
 await staff.form('profile-form',{name:'표시 이름 갱신'});
 assert.match(staff.el('.railfoot').innerHTML,/표시 이름 갱신/);

 await vm.runInContext("act('home')",staff.c);
 assert.ok(!staff.calls.some(x=>x[0]==='navigate'));
 assert.equal(staff.calls.filter(a=>a[0]==='/api/login').length,2);
 await staff.form('report-change',{id:'5',action:'submit',memo:'회귀 테스트'});
 assert.ok(staff.calls.some(a=>a[0]==='/api/report/5/change'));
 const guest=simulate('/');await tick();
 assert.match(guest.el('#app').innerHTML,/IT 지원 요청/);
 const guestHTML=guest.el('#app').innerHTML;
 assert.match(guestHTML,/v1\.4\.30/);
 assert.equal(guest.doc.documentElement.dataset.itocView,'employee');
 assert.equal(staff.doc.documentElement.dataset.itocView,undefined);
 assert.doesNotMatch(guestHTML,/data-hsf-design|data-hn-theme-toggle|인프라팀 로그인/);
 assert.doesNotMatch(guestHTML,/EMPLOYEE SERVICE DESK \/ 01/);
 const mismatch=simulate('/',script,null,'1.4');
 await tick();
 assert.match(mismatch.el('#app').innerHTML,/버전이 일치하지 않습니다/);
 assert.match(mismatch.el('#app').innerHTML,/화면 1\.4\.30 \/ 서버 1\.4/);
 assert.ok(guestHTML.indexOf('name="name"')<guestHTML.indexOf('<textarea name="body"'));
 for(const prop of ['name','dept'])assert.match(guestHTML,new RegExp('name="'+prop+'"[^>]*required'));
 assert.doesNotMatch(guestHTML,/name="phone"[^>]*required/);
 assert.doesNotMatch(guest.el('#app').innerHTML,/로그인<|data-act="staff"/);
 await guest.form('unlock',{id:'IT-0009',code:'synthetic'});
 assert.deepEqual(guest.calls.find(a=>a[0]==='/api/unlock')[1],{id:9,code:'synthetic'});
 const photo={type:'image/png',size:128,name:'sample.png'};
 const second={type:'image/jpeg',size:256,name:'second.jpg'};
 guest.run('change',{target:{id:'files',files:[photo,second],value:'test'}});
 assert.match(guest.el('#filelist').innerHTML,/첨부 사진 미리보기 \(2\)/);
 assert.doesNotMatch(guest.el('#filelist').innerHTML,/<img|blob:/);
 const action=k=>guest.run('click',{target:{closest:()=>({dataset:{act:k}})}});
 await action('photo');
 assert.equal(guest.el('#dialog').open,true);
 assert.match(guest.el('#dialog').innerHTML,/photo-full/);
 assert.match(guest.el('#dialog').innerHTML,/photo-stage.*data-act="gallery:prev".*data-act="gallery:next"/);
 assert.doesNotMatch(guest.el('#dialog').innerHTML,/gallery-controls/);
 assert.match(guest.el('#dialog').innerHTML,/1 \/ 2/);
 assert.match(guest.el('#dialog').innerHTML,/blob:http:\/\/localhost\/sample\.png/);
 await action('gallery:next');
 assert.match(guest.el('#dialog').innerHTML,/2 \/ 2/);
 assert.match(guest.el('#dialog').innerHTML,/second\.jpg/);
 guest.run('keydown',{key:'ArrowLeft',preventDefault(){throw Error('Arrow key must not change slides')}});
 assert.match(guest.el('#dialog').innerHTML,/2 \/ 2/);
 await action('gallery:prev');
 assert.match(guest.el('#dialog').innerHTML,/1 \/ 2/);
 await action('close-dialog');
 assert.equal(guest.el('#dialog').open,false);
 assert.equal(guest.revoked.length,0,'Closing a preview keeps images attached');
 await action('remove:0');
 await action('remove:0');
 assert.equal(guest.el('#filelist').innerHTML,'');
 assert.deepEqual(guest.revoked,['blob:http://localhost/sample.png','blob:http://localhost/second.jpg']);
 await guest.form('intake',{name:'가상 직원',dept:'테스트',body:'테스트 접수'});
 assert.match(guest.el('#dialog').innerHTML,/title="확인코드 복사"/);
 assert.match(guest.el('#dialog').innerHTML,/SAMPLE-CODE-21/);
 guest.el('#receipt-code').value='SAMPLE-CODE-21';
 await action('copy-code');
 assert.deepEqual(guest.clipboard,['SAMPLE-CODE-21']);
 assert.match(guest.el('#receipt-copy-status').textContent,/복사했어요/);
 assert.equal(guest.calls.some(a=>a[0]==='/api/login'),false);
 const colleague=simulate('/staff',script,{id:'ji',name:'다른 담당자',role:'agent'});
 await tick();
 const click=(ui,key)=>ui.run('click',{target:{closest:()=>({dataset:{act:key}})}});
 await click(colleague,'page:collab');
 assert.match(colleague.el('#app').innerHTML,/협업 센터/);
 assert.match(colleague.el('#ticket-list').innerHTML,/케이블부터 확인/);
 assert.doesNotMatch(colleague.el('#app').innerHTML,/피드백 메모 남기기|피드백 요청 닫기/);
 assert.match(colleague.el('#app').innerHTML,/비슷한 장비 문제/);
 assert.doesNotMatch(colleague.el('#app').innerHTML,/data-act="page:operations"/);
 await click(colleague,'ticket:21');
 assert.match(colleague.el('#staff-chat-content').innerHTML,/name="feedback_id" value="1".*피드백 답변/);
 await colleague.form('chat',{feedback_id:'1',body:'신호를 먼저 확인해 주세요.'});
 assert.equal(colleague.calls.find(a=>a[0]==='/api/ticket/21/feedback')[1].action,'reply');
 await click(colleague,'staff-chat-close');
 await click(colleague,'stored');
 const floating=colleague.el('#floating-photo');
 assert.equal(floating.hidden,false);
 assert.match(floating.innerHTML,/ticket\.png/);
 assert.match(floating.innerHTML,/사진 작업창/);
 assert.match(floating.innerHTML,/data-act="photo-max".*photo-stage.*title="다운로드"/);
 assert.doesNotMatch(floating.innerHTML,/photo-pin|위치 고정/);
 assert.match(floating.innerHTML,/href="\/api\/file\/19\?view=staff" download="ticket.png"/);
 assert.doesNotMatch(floating.innerHTML,/photo-download-options/);
 vm.runInContext("openGallery([{name:'one.png',src:'/api/file/19?view=staff&preview=1',download:'/api/file/19?view=staff'},{name:'two.jpg',src:'/api/file/20?view=staff&preview=1',download:'/api/file/20?view=staff'}]);",colleague.c);
 assert.match(floating.innerHTML,/전체 사진 다운로드 \(2\)/);
 assert.match(floating.innerHTML,/photo-download-current.*19\?view=staff.*현재 사진 다운로드/);
 vm.runInContext("moveGallery('next',false)",colleague.c);
 assert.match(floating.innerHTML,/photo-download-current.*20\?view=staff.*현재 사진 다운로드/);
 const downloadClicks=[];
 floating.matches={'.photo-single-original':[19,20].map(id=>({click(){downloadClicks.push(id)}}))};
 const trigger=colleague.el('[data-act="photo-download-menu"]');
 trigger.attrs={'aria-expanded':'false'};
 const opts=colleague.el('.photo-download-options');opts.hidden=true;
 assert.match(floating.innerHTML,/role="group" aria-label="사진 다운로드 방식" hidden/);
 await vm.runInContext("act('photo-download-menu',q('[data-act=\"photo-download-menu\"]',P))",colleague.c);
 assert.equal(opts.hidden,false);
 await click(colleague,'photo-download-all');
 assert.deepEqual(downloadClicks,[19,20]);
 assert.equal(colleague.el('.photo-download-fallback').hidden,false);
 colleague.run('keydown',{key:'Escape',preventDefault(){}});
 assert.equal(opts.hidden,true);
 assert.doesNotMatch(colleague.el('#app').innerHTML,/ticket\.png|등록 위치 \(접수 기준\)|신청자가 입력한 정보/);
 const detailHTML=colleague.el('#app').innerHTML;
 assert.match(detailHTML,/사진 \(1\)/);
 assert.match(detailHTML,/class="row ticket-actionbar"[^>]*><div class="row ticket-chat-actions">.*data-act="stored".*data-act="staff-chat-open"/);
 const assignedDetail=vm.runInContext('detail({...S.ticket,assignee:S.actor.id,feedback:null},true)',colleague.c);
 assert.match(assignedDetail,/issue-action.*ticket-actionbar.*ticket-chat-actions/);
 assert.doesNotMatch(assignedDetail,/완료 처리|대기로 전환|동료 피드백 요청/);
 assert.match(vm.runInContext("staffChatActions({...S.ticket,assignee:S.actor.id,feedback:null})",colleague.c),/완료 처리.*동료 피드백 요청/);
 assert.ok(detailHTML.indexOf('issue-inline')<detailHTML.indexOf('<h2 tabindex="-1">가상 요청 21'));
 assert.match(detailHTML,/data-act="staff-chat-open"/);
 assert.doesNotMatch(detailHTML,/id="timeline"|동료에게 확인이 필요할 때|본인의 요청을 배정/);
 assert.match(detailHTML,/ticket-facts.*<b>신청자<\/b>.*<b>IP<\/b>.*<b>담당자<\/b>/);
 assert.equal(colleague.el('#dialog').open,false);
 const handle=(edge,x,y,id=3)=>floating.events.pointerdown({target:{closest:s=>s==='[data-photo-edge]'?{dataset:{photoEdge:edge}}:null},button:0,pointerId:id,clientX:x,clientY:y,preventDefault(){}});
 const drag=(x,y,id=3)=>floating.events.pointermove({target:{},pointerId:id,clientX:x,clientY:y});
 handle('se',560,402);drag(650,480);floating.events.pointerup();
 assert.equal(floating.style.width,'450px');
 assert.equal(floating.style.height,'398px');
 handle('nw',204,84);drag(184,74);floating.events.pointerup();
 assert.equal(floating.style.left,'184px');
 assert.equal(floating.style.top,'74px');
 floating.events.pointerdown({target:{closest:s=>s==='[data-photo-grab]'?{}:null},button:0,pointerId:3,clientX:240,clientY:90,preventDefault(){}});
 drag(440,190);floating.events.pointerup();
 assert.equal(floating.style.left,'404px');
 assert.equal(floating.style.top,'184px');
 assert.match(floating.innerHTML,/data-photo-edge/);
 await click(colleague,'photo-max');
 assert.equal(floating.style.left,undefined);
 assert.match(floating.innerHTML,/이전 크기로 복원/);
 await click(colleague,'photo-max');
 assert.equal(floating.style.left,'404px');
 await click(colleague,'photo-zoom');
 assert.equal(colleague.el('.photo-zoom-scale').textContent,'150%');
 let wheelStopped=false;
 floating.events.wheel({target:{closest:()=>colleague.el('.photo-zoom-target')},deltaY:-30,clientX:15,clientY:15,preventDefault(){wheelStopped=true}});
 assert.ok(wheelStopped);
 assert.equal(colleague.el('.photo-zoom-scale').textContent,'168%');
 await click(colleague,'zoom-exit');
 assert.equal(colleague.el('.photo-zoom-scale').textContent,'100%');
 const lead=simulate('/staff',script,{id:'lead',name:'팀장',role:'lead'});await tick();
 lead.el('#assign-person').value='ji';
 await click(lead,'assign');assert.doesNotMatch(lead.el('#dialog').innerHTML||'',/배정하기/);
 vm.runInContext("S.ticket={...S.ticket,state:'waiting'}",lead.c);
 await click(lead,'assign');await tick();
 assert.match(lead.el('#assign-load').innerHTML,/오늘 처리 완료.*3건/);
 assert.match(lead.el('#assign-load').innerHTML,/대기 중.*2건/);
 lead.el('#assign-person').id='assign-person';lead.el('#assign-person').value='min';
 lead.run('change',{target:lead.el('#assign-person')});await tick();
 assert.ok(lead.calls.some(x=>x[0]==='/api/assignment-load?assignee=ji'));
 assert.ok(lead.calls.some(x=>x[0]==='/api/assignment-load?assignee=min'));
 await click(colleague,'staff-chat-open');
 const chatWindow=colleague.el('#staff-chat-window');
 assert.equal(chatWindow.hidden,false);
 assert.match(chatWindow.innerHTML,/1:1 대화 · 처리 기록/);
 assert.deepEqual([...chatWindow.innerHTML.matchAll(/data-chat-edge="(\w+)"/g)].map(m=>m[1]),['n','ne','e','se','s','sw','w','nw']);
 const chatResize=(edge,dx,dy)=>{
   chatWindow.events.pointerdown({target:{closest:s=>s==='[data-chat-edge]'?{dataset:{chatEdge:edge}}:null},button:0,pointerId:55,clientX:300,clientY:300,preventDefault(){}});
   chatWindow.events.pointermove({pointerId:55,clientX:300+dx,clientY:300+dy});
   chatWindow.events.pointerup({pointerId:55});
 };
 chatResize('se',100,80);
 assert.equal(chatWindow.style.width,'460px');
 assert.equal(chatWindow.style.height,'400px');
 chatResize('nw',-45,-35);
 assert.equal(chatWindow.style.left,'159px');
 assert.equal(chatWindow.style.top,'49px');
 assert.equal(chatWindow.style.width,'405px');
 assert.equal(chatWindow.style.height,'355px');
 chatResize('se',-999,-999);
 assert.equal(chatWindow.style.width,'330px');
 assert.equal(chatWindow.style.height,'235px');
 assert.deepEqual(JSON.parse(vm.runInContext(`document.body.classList.add('photo-docked');
   const bounded=resizeChatRect({left:20,top:20,width:500,height:380},'se',5000,5000);
   document.body.classList.remove('photo-docked');JSON.stringify(bounded)`,colleague.c)),
   {left:20,top:20,width:860,height:792});
 chatWindow.events.keydown({target:{closest:()=>true},key:'ArrowRight',preventDefault(){}});
 assert.equal(chatWindow.style.width,'376px');
 assert.match(chatWindow.innerHTML,/data-chat-grab/);
 const chatMove=(dx,dy)=>{
  chatWindow.events.pointerdown({target:{closest:s=>s==='[data-chat-grab]'?{}:null},button:0,pointerId:56,clientX:240,clientY:100,preventDefault(){}});
  chatWindow.events.pointermove({pointerId:56,clientX:240+dx,clientY:100+dy});
  chatWindow.events.pointerup({pointerId:56});
 };
 chatMove(175,120);
 assert.equal(chatWindow.style.left,'379px');
 assert.equal(chatWindow.style.top,'204px');
 vm.runInContext("document.body.classList.add('photo-docked');layoutStaffChat()",colleague.c);
 assert.equal(chatWindow.style.left,'379px');
 chatMove(5000,5000);
 assert.equal(chatWindow.style.left,'832px');
 assert.equal(chatWindow.style.top,'492px');
 vm.runInContext("document.body.classList.remove('photo-docked');layoutStaffChat()",colleague.c);

 assert.match(colleague.el('#staff-chat-content').innerHTML,/id="timeline".*id="chat"/);
 assert.equal(floating.hidden,false);
 assert.equal(colleague.el('[data-act="staff-chat-open"]')['aria-expanded'],'true');
 const memoMarkup=vm.runInContext('chatForm(true,true)',colleague.c);
 assert.match(memoMarkup,/class="compose-field"[^>]*>.*id="compose-note"/);
 assert.match(vm.runInContext('chatForm(true,false)',colleague.c),/data-private="true".*type="hidden" name="note".*메모 저장/);
 assert.doesNotMatch(vm.runInContext('chatForm(false,false)',colleague.c),/내부 메모|name="note"/);
 const noteFlag=colleague.el('input[name="note"]');
 const noteToggle=colleague.el('#compose-note');
 const composeField=colleague.el('.compose-field');
 const composeSubmit=colleague.el('button[type=submit]');
 const form=colleague.el('#chat');
 noteToggle.id='compose-note';noteToggle.form=form;
 noteFlag.type='checkbox';noteFlag.checked=true;
 colleague.run('change',{target:noteToggle});
 assert.equal(composeField['data-private'],'true');
 assert.match(composeSubmit.innerHTML,/메모 저장/);
 await colleague.form('chat',{body:'직원 비공개 메모',note:'on'});
 assert.ok(colleague.calls.some(([url,p])=>url==='/api/ticket/21/post'&&p.note===true));
 noteFlag.checked=false;
 colleague.run('change',{target:noteToggle});
 assert.equal(composeField['data-private'],'false');
 assert.match(composeSubmit.innerHTML,/보내기/);
 await colleague.form('chat',{body:'직원 답장'});
 assert.ok(colleague.calls.some(([url,p])=>url==='/api/ticket/21/post'&&p.note===false));
 // A previously non-owner private draft may not switch to public when assignment changes.
 noteFlag.type='hidden';
 noteToggle.checked=false;
 vm.runInContext("q('#chat input[name=body]').value='비공개 초안';updateDetail({...S.ticket,assignee:'ji'},'staff');",colleague.c);
 assert.equal(noteToggle.checked,true);
 assert.equal(colleague.el('#chat input[name=body]').value,'비공개 초안');
 noteFlag.type='checkbox';noteToggle.checked=false;
 const editor=colleague.el('#chat input[name=body]');
 const line=colleague.el('#timeline');
 editor.value='작성 중인 답변';
 vm.runInContext("document.activeElement=q('#chat input[name=body]');",colleague.c);
 const wire=colleague.streams.find(x=>!x.closed&&x.url.startsWith('/api/staff-chat/21/events'));
 assert.ok(wire,'The staff page connects to the active ticket message stream');
 wire.events.ready();
 wire.events.posts({data:JSON.stringify([{id:50,side:'guest',author:'직원',body:'지금 도착한 메시지',created:'2036-01-01T10:00:00+09:00'}])});
 assert.match(line.innerHTML,/지금 도착한 메시지/);
 assert.equal(editor.value,'작성 중인 답변');
 assert.equal(line.scrollTop,line.scrollHeight);
 await tick();
 assert.equal(colleague.el('[data-chat-label]').textContent,'1:1 대화');
 vm.runInContext("document.activeElement=null; q('#timeline').scrollTop=0; appendStaffPosts(21,[{id:51,side:'guest',author:'직원',body:'스크롤 중 새 메시지',created:'2036-01-01T10:01:00+09:00'}]);",colleague.c);
 assert.match(colleague.el('#chat-latest').textContent,/새 메시지 1건/);
 await click(colleague,'chat-latest');
 assert.equal(colleague.el('#chat-latest').hidden,true);
 editor.value='잠시 닫아도 유지되는 초안';editor.selectionStart=3;editor.selectionEnd=3;
 await click(colleague,'staff-chat-close');
 assert.equal(chatWindow.hidden,true);
 assert.equal(chatWindow.style.width,undefined);
 assert.equal(colleague.el('[data-act="staff-chat-open"]')['aria-expanded'],'false');
 editor.value='';
 vm.runInContext(`appendStaffPosts(21,[
   {id:52,side:'guest',author:'직원',body:'새 대화 1'},
   {id:53,side:'note',author:'운영자',body:'별도 내부 메모'},
   {id:54,side:'guest',author:'직원',body:'새 대화 2'}
 ]);`,colleague.c);
 assert.equal(colleague.el('[data-chat-label]').textContent,'1:1 대화 (2)');
 assert.equal(colleague.calls.filter(([u])=>u==='/api/staff-chat/21/read').length,2);
 await click(colleague,'staff-chat-open');await tick();
 assert.equal(chatWindow.hidden,false);
 assert.equal(editor.value,'잠시 닫아도 유지되는 초안');
 assert.equal(colleague.el('[data-chat-label]').textContent,'1:1 대화');
 assert.ok(colleague.calls.some(([u,data])=>u==='/api/staff-chat/21/read'&&data.through===54));
 const latestPath=colleague.calls.length;
 vm.runInContext('S.id=22',colleague.c);
 await colleague.form('chat',{body:'다른 요청에 잘못 전송되면 안 됨'});
 assert.ok(!colleague.calls.slice(latestPath).some(([u])=>u.includes('/post')));
 vm.runInContext('S.id=21',colleague.c);
 await click(colleague,'page:metrics');
 assert.equal(chatWindow.hidden,true);
 assert.equal(chatWindow.style.width,undefined);
 assert.equal(floating.hidden,false);
 assert.equal(wire.closed,true);
 const metricHTML=colleague.el('#app').innerHTML;
 assert.match(metricHTML,/시작일/);assert.match(metricHTML,/종료일/);
 assert.doesNotMatch(metricHTML,/data-act="period:/);
 await colleague.form('metric-range',{from:'2036-02-01',to:'2036-01-01'});
 assert.match(colleague.el('[data-form-error]').textContent,/시작일과 종료일/);
 await colleague.form('metric-range',{from:'2036-01-01',to:'2036-01-02'});
 assert.ok(colleague.calls.some(x=>x[0]==='/api/metrics?from=2036-01-01&to=2036-01-02'));
 assert.match(colleague.el('#app').innerHTML,/metrics\/export\?from=2036-01-01&amp;to=2036-01-02/);
 assert.match(colleague.el('#app').innerHTML,/종결 합계/);
 assert.match(colleague.el('#app').innerHTML,/자동 종결/);
 assert.doesNotMatch(colleague.el('#app').innerHTML,/work-detail\?period=month/);
 assert.match(colleague.el('#app').innerHTML,/실적표 Excel/);
 assert.doesNotMatch(colleague.el('#app').innerHTML,/업무 상세 Excel/);
 assert.match(colleague.el('#app').innerHTML,/접수 이슈 유형/);
 await click(lead,'page:reports');
 assert.match(lead.el('#app').innerHTML,/href="\/api\/report\/8\/xlsx" download.*Excel 다운로드/);
 assert.doesNotMatch(lead.el('#app').innerHTML,/report-export:8/);
 assert.doesNotMatch(lead.el('#app').innerHTML,/PDF|\/pdf/);
 await click(lead,'report-form');
 assert.match(lead.el('#dialog').innerHTML,/양식 선택.*장애 대응 보고.*반복 이슈 개선 제안/);
 assert.match(lead.el('#dialog').innerHTML,/report-template:team_summary/);
 await click(lead,'report-template:team_summary');
 assert.match(lead.el('#dialog').innerHTML,/전체 실적 보고서.*시작일.*종료일.*업무 요약.*보고서 만들기/);
 assert.doesNotMatch(lead.el('#dialog').innerHTML,/report-ticket-picker/);
 await lead.form('report-form',{template:'team_summary',title:'팀 전체 보고',from:'2036-01-01',to:'2036-01-31',memo:'업무 요약'});
 assert.ok(lead.calls.some(([url,body])=>url==='/api/reports'&&body?.template==='team_summary'&&body?.memo==='업무 요약'));
 await click(colleague,'page:reports');
 await click(colleague,'report-form');
 assert.doesNotMatch(colleague.el('#dialog').innerHTML,/team_summary/);
 await click(lead,'report-form');
 await click(lead,'report-template:incident');
 assert.match(lead.el('#dialog').innerHTML,/장애 대응 보고.*name="answer_impact".*관련 완료 티켓/);
 await lead.form('report-form',{title:'양식 저장',from:'2036-01-01',to:'2036-01-31',template:'incident',answer_impact:'영향 기록',ticket_id:['21','22'],memo:'메모'});
 const saved=lead.calls.find(([url,body])=>url==='/api/reports'&&body?.title==='양식 저장')[1];
 assert.deepEqual(saved.answers,{impact:'영향 기록'});
 assert.deepEqual(saved.ticket_ids,[21,22]);
 await click(lead,'report-view:8');
 assert.match(lead.el('#dialog').innerHTML,/네트워크 영향/);
 await click(colleague,'page:seats');
 for(const term of ['하나리','재무팀','192.0.2.42']){
   colleague.run('input',{target:{id:'seat-query',value:term}});
   assert.match(colleague.el('#seat-results').innerHTML,/하나리/);
   assert.doesNotMatch(colleague.el('#seat-results').innerHTML,/한가람/);
 }
 await click(colleague,'seat:9');
 assert.match(colleague.el('#app').innerHTML,/B-09/);
 assert.match(colleague.el('#app').innerHTML,/4층/);
 assert.match(colleague.el('#app').innerHTML,/id="seat-facts"/);
 await click(guest,'ticket:21');
 assert.equal(guest.el('#request-dialog').open,true);
 assert.match(guest.el('#request-dialog').innerHTML,/내 요청 IT-0021/);
 assert.doesNotMatch(guest.el('#app').innerHTML,/id="guest-detail"/);
 await click(guest,'close-request');
 assert.equal(guest.el('#request-dialog').open,false);
 console.log('PASS: gallery, draggable photo panel, guest request dialog, combined Excel button and IP search');
})().catch(e=>{console.error(e);process.exitCode=1});
