import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile, writeFile, mkdir, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {withResume}=createRequire(import.meta.url)('../api/_resume');

const [source='.', out='studio-test-output'] = process.argv.slice(2);
const root=resolve(source), output=resolve(out);
const browser=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile=await mkdtemp(join(tmpdir(),'portfolio-cdp-'));
await mkdir(output,{recursive:true});
const chrome=spawn(browser,['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking',
  '--remote-debugging-pipe', '--user-data-dir='+profile],{stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});
chrome.stderr.on('data',()=>{});
let counter=0, buffer='', handler=()=>{};
const pending=new Map();
chrome.on('exit',()=>{for(const p of pending.values()) p.reject(new Error('Chromium exited'))});
chrome.stdio[3].on('error',()=>{});
chrome.stdio[4].on('data',chunk=>{
  buffer+=chunk.toString();
  for(let i;(i=buffer.indexOf('\0'))>=0;){
    const message=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1);
    if(message.id){const p=pending.get(message.id);pending.delete(message.id); if(p) message.error?p.reject(new Error(message.error.message)):p.resolve(message.result);}
    else handler(message);
  }
});
function send(method,params={},sessionId){
  const id=++counter;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Timed out '+method))},25000);
    pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}});
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'};

try {
  await send('Browser.getVersion');
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const c=(method,params)=>send(method,params,sessionId);
  const ev=async expression=>{
    const r=await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'JS error');
    return r.result.value;
  };
  let draft=withResume(await readFile(join(root,'_site.html'),'utf8'));const errors=[];let uploads=0,received=null;
  handler=msg=>{
    if(msg.sessionId!==sessionId)return;
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
    if(msg.method!=='Fetch.requestPaused')return;
    const {requestId,request}=msg.params;
    void(async()=>{
      const u=new URL(request.url);
      if(u.hostname!=='portfolio.test'){await c('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
      const route=decodeURIComponent(u.pathname);
      let body, type='application/json',code=200;
      if(route==='/api/cms'){
        const a=u.searchParams.get('a');
        body=JSON.stringify(a==='login'?{token:'test'}:a==='state'?{source:draft,files:{},version:0,versions:[]}:a==='publish'?(draft=JSON.parse(request.postData).source,{ts:123}):a==='upload'?(uploads++,{url:'https://portfolio.test/img/shots/wifada-dash.webp'}):{error:'not configured'});
      }else if(route==='/api/guide'){
        const data=JSON.parse(request.postData||'{}');
        const result={answer:'Generated test response [case-raqeeb]',evidence:[{id:'case-raqeeb',project:'raqeeb',title:'Raqeeb 4.0'}]};
        if(data.stream){type='application/x-ndjson';body=[{type:'scan'},{type:'matched',total:12,items:result.evidence},{type:'compose'},{type:'delta',text:'Generated test response '},{type:'delta',text:'[case-raqeeb]'},{type:'done',...result,proposal:{ticket:'mock-ticket',draft:{kind:'project',summary:'Test inventory dashboard',name:'Test company',preferred:''}}}].map(JSON.stringify).join('\n')+'\n';}
        else if(data.action==='prepare-request'){body=JSON.stringify({draft:data.draft,ticket:'mock-ticket'});}
        else if(data.action==='submit-request'){assert(data.consent);received={id:'1234567890123-abcdefabcdefabcdefabcdef',kind:'project',summary:'Test inventory dashboard',contact:data.contact,receivedAt:Date.now(),state:'new'};body=JSON.stringify({id:received.id});}
        else if(data.action==='edit'&&data.context.attachments?.length){
          assert(!data.analysis);body=JSON.stringify({answer:'Proposed CV',changes:[{op:'document_link',id:data.context.attachments[0].id,slot:'resume',ar:'CV AR',en:'CV'}]});
        }
        else if(data.action==='edit'){
          assert.equal(data.mode,'studio');assert.equal(request.headers.Authorization||request.headers.authorization,'Bearer test');
          const f=data.context.fields.find(x=>x.id==='meta-title');
          assert(f);
          const pair=(ar,en)=>({ar,en});
          body=JSON.stringify({answer:'Test proposal',changes:[
            {op:'text',id:f.id,ar:'عنوان تجريبي',en:'Test AI title'},
            {op:'theme',key:'--amber',value:'#123456'},
            {op:'project_add',name:pair('مشروع تجريبي','AI added project'),summary:pair('وصف','Summary'),role:pair('دوري','My role'),stage:pair('نموذج','Prototype'),stack:pair('جافا','Java'),problem:pair('مشكلة','Problem'),solution:pair('حل','Solution'),limits:pair('تجربة','Trial'),url:'https://example.test/'},
            {op:'section_add',title:pair('أبحاث','Research'),body:pair('بحث تجريبي','Research sample')},
            {op:'study_add',id:'raqeeb',title:pair('اختبار','Test evidence'),body:pair('مثال','Evidence sample')},
            {op:'project_visibility',id:'eco',hidden:true},
            {op:'contact_link',id:data.context.fields.find(f=>f.label==='Contact link: WhatsApp').id,url:'https://wa.me/15550100101'}
          ]});
        }
        else if(data.action==='inbox-summary')body=JSON.stringify({newCount:received?.state==='new'?1:0,total:received?1:0,latest:received?.id});
        else if(data.action==='inbox-list')body=JSON.stringify({items:received?[received]:[],total:received?1:0,newCount:received?.state==='new'?1:0});
        else if(data.action==='inbox-state'){received.state=data.state;body=JSON.stringify({ok:true})}
        else body=JSON.stringify(data.action==='memory'?{text:'Test owner notes',saved:true}:result);
      }else{
        const file=resolve(root,route==='/'?'_site.html':route==='/admin/'?'admin/index.html':route.slice(1));
        if(route==='/'){body=draft;type='text/html; charset=utf-8';}
        else if(file.startsWith(root+sep)&&existsSync(file)){body=await readFile(file);type=types[extname(file)]||'application/octet-stream';}
        else{body='not found';code=404;}
      }
      await c('Fetch.fulfillRequest',{requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:type},{name:'Cache-Control',value:'no-store'}],body:Buffer.from(body).toString('base64')});
    })().catch(e=>errors.push(e.message));
  };
  await c('Runtime.enable');await c('Page.enable');await c('Fetch.enable',{patterns:[{urlPattern:'http*'}]});
  await c('Emulation.setDeviceMetricsOverride',{width:1200,height:900,deviceScaleFactor:1,mobile:false});
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`if(top===self){localStorage.setItem('studio.tok','test');window.Translator={availability:async()=> 'available',create:async()=>({translate:async value=>'EN '+value})};}`});
  await c('Page.navigate',{url:'https://portfolio.test/admin/#projects'});
  for(let i=0;i<100;i++){if(await ev("!!document.querySelector('#pages .page > details.grp')").catch(()=>false))break;await sleep(100);}
  assert.equal(await ev("document.querySelectorAll('#pages .page > details.grp').length"),5);
  await ev("document.querySelector('#pages .card button').click()");await sleep(100);
  assert.equal(await ev("document.querySelectorAll('#pages .page > details.grp').length"),6);
  await ev("let d=[...document.querySelectorAll('#pages .page > details.grp')].at(-1);d.open=true;let a=d.querySelector('textarea');a.value='New project test';a.dispatchEvent(new Event('input'));");
  await sleep(1000);assert.equal(await ev("document.querySelectorAll('#pages .page > details.grp')[5].querySelectorAll('textarea')[1].value"),'EN New project test');
  await ev(`(async()=>{const d=[...document.querySelectorAll('#pages .page > details.grp')].at(-1),canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([blob],'sample.png',{type:'image/png'}));const input=d.querySelector('input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change'));})()`);
  await sleep(500);
  await ev("document.querySelectorAll('#pages .page > details.grp')[5].querySelector('[data-a=up]').click()");
  assert.equal(await ev("document.querySelectorAll('#pages .page > details.grp')[4].querySelector('summary').textContent"),'New project test');
  await ev("document.querySelectorAll('#pages .page > details.grp')[4].querySelector('[data-a=hide]').click()");
  assert.match(await ev("document.querySelectorAll('#pages .page > details.grp')[4].querySelector('summary').textContent"),/New project test/);
  await ev("document.querySelector('#pubBtn').click();document.querySelector('#pubGo').click()");
  await sleep(1300);
  assert.match(draft,/data-custom="true"/);assert.match(draft,/data-hidden="true"/);assert.match(draft,/EN New project test/);assert.equal(uploads,1);assert.match(draft,/data-shots="\[\[/);
  draft=draft.replace('<div class="end__btns">','<div class="end__btns"><a class="btn btn--line" href="https://wa.me/15550100100">WhatsApp</a>');
  await c('Page.navigate',{url:'https://portfolio.test/'});
  await sleep(1500);
  assert.equal(await ev('window.PROJECT_ORDER.length'),5);
  assert.equal(await ev(`document.querySelector("#contact .end__btns a:first-child").classList.contains("btn--amber")`),true);
  assert.equal(await ev(`document.querySelector("#contact .end__btns a:first-child").hostname`),'wa.me');
  assert.equal(await ev('document.querySelectorAll(".hud__p--proj").length'),5);
  await ev("document.querySelector('#rf-guide-launch').click()");await sleep(400);
  assert.equal(await ev("document.querySelector('.rf-guide').open"),true);
  assert.equal(await ev("document.querySelector('.rf-guide').dataset.state"),'ready');
  assert.equal(await ev("document.querySelectorAll('.rf-stage,.rf-human,.rf-guide canvas').length"),0);
  assert.equal(await ev("document.querySelectorAll('.rf-guide-evidence').length"),0);
  assert.equal(await ev("performance.getEntriesByType('resource').some(x=>/raa-human|three\.module|@pixiv/.test(x.name))"),false);
  await writeFile(join(output,'raa-desktop.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await ev("document.querySelector('.rf-guide-suggestions button').click()");await sleep(350);
  assert.match(await ev("document.querySelector('.rf-guide-feed').textContent"),/Generated test response/);
  assert.equal(await ev("document.querySelector('.rf-guide-contact').hostname"),'wa.me');
  assert.match(await ev("document.querySelector('.rf-guide-source').textContent"),/Raqeeb|رقيب/);
  assert.equal(await ev("document.querySelector('.rf-guide').dataset.state"),'answered');
  assert.equal(await ev("document.querySelectorAll('.rf-process-step[data-step=done]').length"),3);
  assert.equal(await ev("document.querySelectorAll('.rf-business-actions, .rf-reply-actions').length"),0);
  assert.match(await ev("document.querySelector('.rf-agent-brief').textContent"),/Test inventory dashboard/);
  await ev("document.querySelector('.rf-agent-card input:not([type=checkbox])').value='test@example.test';document.querySelector('.rf-agent-card input[type=checkbox]').checked=true;document.querySelector('.rf-agent-card form').requestSubmit()");
  await sleep(250);assert.equal(received.contact,'test@example.test');
  assert.equal(await ev("!!document.querySelector('.rf-request-success')"),true);
  await writeFile(join(output,'raa-project-request.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await writeFile(join(output,'raa-answer-desktop.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await sleep(250);
  assert.equal(await ev("document.querySelector('.rf-guide').scrollWidth <= innerWidth"),true);
  await writeFile(join(output,'raa-mobile.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await c('Emulation.setDeviceMetricsOverride',{width:1200,height:900,deviceScaleFactor:1,mobile:false});
  await ev("document.querySelector('.rf-guide-close').click()");
  await ev("document.querySelector('#rf-guide-launch').click()");await sleep(250);
  assert.match(await ev("document.querySelector('.rf-guide-feed').textContent"),/Generated test response/);
  await ev("document.querySelector('.rf-guide-reset').click()");
  assert.equal(await ev("document.querySelectorAll('.rf-guide-suggestions button').length"),3);
  await ev("document.querySelector('.rf-guide-close').click()");
  assert.deepEqual(errors,[]);
  draft=draft.replace(/(data-custom="true"[\s\S]*?)data-hidden="true"/,'$1data-hidden="false"');
  await c('Page.navigate',{url:'https://portfolio.test/?lang=en'});await sleep(1500);
  assert.equal(await ev('window.PROJECT_ORDER.length'),6);
  assert.match(await ev('Object.keys(window.PROJECTS).join(",")'),/project-/);
  await ev("document.querySelector('#rf-guide-launch').click()");await sleep(300);
  assert.equal(await ev("document.querySelector('.rf-guide').dir"),'ltr');
  await writeFile(join(output,'raa-english.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await ev("document.querySelector('.rf-guide-compose .rf-quick-action').click()");await sleep(150);
  await ev("document.querySelector('.rf-direct-request select').value='meeting';document.querySelector('.rf-direct-request textarea').value='Discuss test project';document.querySelector('.rf-direct-request .rf-review').click()");await sleep(350);
  assert.match(await ev("document.querySelector('.rf-agent-brief').textContent"),/Discuss test project/);
  await writeFile(join(output,'raa-direct-request.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));

  await ev("document.querySelector('.rf-guide-close').click()");
  assert.deepEqual(errors,[]);
  await c('Page.navigate',{url:'https://portfolio.test/admin/#assistant'});await sleep(1200);
  assert.equal(await ev("document.querySelector('#ai-memory').value"),'Test owner notes');
  await ev("document.querySelector('#ai-question').value='Test';document.querySelector('#ai-send').click()");await sleep(300);
  assert.match(await ev("document.querySelector('#ai-result').textContent"),/Generated test response/);
  const unchangedDraft=draft;
  await ev("document.querySelector('#agent-command').value='Test edit';document.querySelector('#agent-propose').click()");await sleep(400);
  assert.equal(await ev("!!document.querySelector('#agent-apply')"),true);
  await writeFile(join(output,'agent-review.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  assert.equal(draft,unchangedDraft);
  await ev("document.querySelector('#agent-apply').click()");await sleep(350);
  assert.match(await ev("document.querySelector('#agent-status').textContent"),/المسودة/);
  assert.equal(await ev("document.querySelector('#pubBtn').disabled"),false);
  assert.equal(draft,unchangedDraft);
  await ev("document.querySelector('#agent-undo').click()");await sleep(250);
  assert.equal(await ev("document.querySelector('#pubBtn').disabled"),true);
  assert.equal(draft,unchangedDraft);
  await ev("document.querySelector('#agent-command').value='Test edit';document.querySelector('#agent-propose').click()");await sleep(400);
  await ev("document.querySelector('#agent-apply').click()");await sleep(350);
  await ev("document.querySelector('#pubBtn').click();document.querySelector('#pubGo').click()");await sleep(1300);
  assert.match(draft,/Test AI title/);assert.match(draft,/AI added project/);assert.match(draft,/Research sample/);assert.match(draft,/Evidence sample/);assert.match(draft,/wa.me\/15550100101/);
  const beforePDF=draft,beforeUploads=uploads;
  await ev("(()=>{const dt=new DataTransfer();dt.items.add(new File(['%PDF-1.4\\nTest'],'cv.pdf',{type:'application/pdf'}));const e=document.querySelector('#agent-files');e.files=dt.files;e.dispatchEvent(new Event('change'));document.querySelector('#agent-command').value='Attach CV';document.querySelector('#agent-propose').click()})()");
  await sleep(500);assert.equal(await ev("!!document.querySelector('#agent-apply')"),true);
  await ev("document.querySelector('#agent-apply').click()");await sleep(400);assert.equal(draft,beforePDF);
  assert.equal(await ev("document.querySelector('#pubBtn').disabled"),false);
  await ev("document.querySelector('#agent-undo').click()");await sleep(350);assert.equal(await ev("document.querySelector('#pubBtn').disabled"),true);
  await ev("document.querySelector('#agent-propose').click()");await sleep(400);await ev("document.querySelector('#agent-apply').click()");await sleep(400);
  await ev("document.querySelector('#pubBtn').click();document.querySelector('#pubGo').click()");await sleep(1300);
  assert.match(draft,/data-studio-doc="resume"/);assert.match(draft,/href="docs\/resume.pdf"/);assert.equal(uploads,beforeUploads+1);
  await ev("document.querySelector('#sideNav [data-p=media]').click()");await sleep(250);
  await ev("(()=>{const dt=new DataTransfer();dt.items.add(new File(['%PDF-1.4\\nTest Arabic'],'cv-ar.pdf',{type:'application/pdf'}));const el=document.querySelector('#cv-upload-ar');el.files=dt.files;el.dispatchEvent(new Event('change'))})()");
  await sleep(300);assert.equal(await ev("document.querySelector('#pubBtn').disabled"),false);
  await ev("document.querySelector('#pubBtn').click();document.querySelector('#pubGo').click()");await sleep(1300);
  assert.match(draft,/id="resume"/);
  await ev("document.querySelector('#sideNav [data-p=inbox]').click()");await sleep(350);
  assert.match(await ev("document.querySelector('.raa-inbox-card').textContent"),/Test inventory dashboard/);
  await ev("document.querySelector('.raa-inbox-card select').value='contacted';document.querySelector('.raa-inbox-card button').click()");await sleep(350);
  assert.equal(received.state,'contacted');
  await c('Page.navigate',{url:'https://portfolio.test/#resume'});await sleep(1000);
  assert.equal(await ev("document.querySelectorAll('#resume').length"),1);
  await ev("document.querySelector('#resume details summary').click()");assert.equal(await ev("document.querySelector('#resume details').open"),true);
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(450);
  assert(await ev("document.querySelector('#resume').scrollWidth<=innerWidth+1"));
  await ev("document.querySelector('#resume').scrollIntoView()");
  await writeFile(join(output,'cv-mobile.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await c('Emulation.clearDeviceMetricsOverride');await sleep(250);
  await ev("document.querySelector('#resume').scrollIntoView()");
  await writeFile(join(output,'cv-desktop.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'));
  assert.deepEqual(errors,[]);
  console.log('PASS: browser Studio project and translation flows, WhatsApp priority, AI conversation and source cards, Studio assistant (mock model). Runtime errors:',errors);
}finally{chrome.kill();}
