import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile, writeFile, mkdir, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';
import assert from 'node:assert/strict';

const [source='.', out='benchmark-output', repetitions='2', mode=''] = process.argv.slice(2);
const root=resolve(source), output=resolve(out);
const browser=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile=await mkdtemp(join(tmpdir(),'portfolio-cdp-'));
await mkdir(output,{recursive:true});
const chrome=spawn(browser,['--no-sandbox','--no-first-run','--disable-background-networking',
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
const profiles=[
  ['desktop',1280,720,1,false],
  ['tablet',768,1024,4,false],
  ['mobile',390,844,6,true],
  ['extreme',320,640,20,true]
];
const tests=[];
try{
  const browserInfo=await send('Browser.getVersion');
  for(const [name,width,height,cpu,mobile] of profiles){
    for(let run=0;run<Number(repetitions);run++){
      const {targetId}=await send('Target.createTarget',{url:'about:blank'});
      const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
      const c=(method,params)=>send(method,params,sessionId);
      const ev=async expression=>{
        const r=await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
        if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'JavaScript error');
        return r.result.value;
      };
      const requests=[], errors=[];
      handler=msg=>{
        if(msg.sessionId!==sessionId) return;
        if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
        if(msg.method!=='Fetch.requestPaused') return;
        const {requestId,request}=msg.params;
        void (async ()=>{
          const u=new URL(request.url);
          if(u.hostname!=='portfolio.test') {
            await c('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});
            return;
          }
          const route=decodeURIComponent(u.pathname);
          const relative=route==='/'?'_site.html':route==='/admin/'?'admin/index.html':route.slice(1);
          const file=resolve(root,relative);
          const asset=file.startsWith(root+sep)&&existsSync(file)?await readFile(file):null;
          requests.push({path:route,bytes:asset?.length||0,status:asset?200:404});
          await c('Fetch.fulfillRequest',{requestId,responseCode:asset?200:404,
            responseHeaders:[{name:'Content-Type',value:types[extname(file)]||'text/plain'},{name:'Cache-Control',value:'no-store'}],
            body:(asset||Buffer.from('Not found')).toString('base64')});
        })().catch(error=>errors.push(error.message));
      };
      await c('Page.enable');await c('Runtime.enable');await c('Performance.enable');
      await c('Fetch.enable',{patterns:[{urlPattern:'http*'}]});
      await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
      await c('Emulation.setCPUThrottlingRate',{rate:cpu});
      await c('Page.addScriptToEvaluateOnNewDocument',{source:'if(top===self){ window.m={long:[],loaf:[],cls:0,lcp:null,events:[]}; const listen=(type,f)=>{try{new PerformanceObserver(l=>l.getEntries().forEach(f)).observe({type,buffered:true,durationThreshold:16})}catch{}};listen("longtask",e=>m.long.push(e.duration));listen("long-animation-frame",e=>m.loaf.push(e.duration));listen("layout-shift",e=>{if(!e.hadRecentInput)m.cls+=e.value});listen("largest-contentful-paint",e=>m.lcp=e.startTime);listen("event",e=>m.events.push(e.duration)); }'});
      const url='http://portfolio.test/'+(run%2?'?lang=en':'?lang=ar');
      await c('Page.navigate',{url});
      for(let attempt=0;attempt<100;attempt++){
        if(await ev('document.readyState==="complete" && location.hostname==="portfolio.test"').catch(()=>false)) break;
        await sleep(150);
      }
      await sleep(2500);
      const initial=await ev('({lang:document.documentElement.lang, width:innerWidth, height:innerHeight, overflow:document.documentElement.scrollWidth, paint:Object.fromEntries(performance.getEntriesByType("paint").map(e=>[e.name,e.startTime])), navigation:performance.getEntriesByType("navigation")[0]?.toJSON(),metrics:window.m})');
      assert.equal(initial.lang,run%2?'en':'ar');
      const processMetrics=await c('Performance.getMetrics');
      const before=requests.slice();
      const shot=async suffix=>{
        const {data}=await c('Page.captureScreenshot',{format:'png'});
        await writeFile(join(output,name+'-'+run+'-'+suffix+'.png'),Buffer.from(data,'base64'));
      };
      if(run<2) await shot('hero');
      let checks={};
      if(await ev('!!document.querySelector("#projects")')){
        await ev('document.querySelector("#projects").scrollIntoView({behavior:"instant"})');
        if(run===0) await shot('projects');
        await ev('document.querySelector("#project-raqeeb a[data-study]").click()');
        checks.deepLink=await ev('location.hash==="#dossier-raqeeb" && document.querySelector("#dossier-raqeeb").open && !!document.querySelector("#dossier-raqeeb .cs__hero")');
        if(run===0) await shot('case');
        await ev('document.querySelector("#dossier-raqeeb button[data-open]").click()');
      }else await ev('window.openApp("raqeeb")');
      await sleep(cpu>10?1600:800);
      const frameSelector='.vault .stage[data-proj=raqeeb] iframe';
      checks.frame=await ev('(()=>{const f=document.querySelector('+JSON.stringify(frameSelector)+');return {width:f.clientWidth,rect:f.getBoundingClientRect().width,loaded:!!f.contentDocument?.querySelector("h1")}})()');
      if(run===0) await shot('raqeeb');
      await ev('document.querySelector(".vault .ch__stage.is-full .dev__x").click()');
      checks.cleared=await ev('!document.querySelector('+JSON.stringify(frameSelector)+').hasAttribute("src")');
      checks.closed=await ev('!document.documentElement.classList.contains("has-full")');
      if(run===0){
        await ev('document.querySelector("#contact").scrollIntoView({behavior:"instant"})');
        await shot('contact');
      }
      const result={name,run,cpu,mobile,initial,cdp:Object.fromEntries(processMetrics.metrics.map(x=>[x.name,x.value])),
        initialRequests:before,requests,checks,errors};
      if (mode === '--verify') {
        assert.equal(checks.deepLink, true, 'Case link must open the case and update the URL');
        assert.equal(checks.frame.loaded, true, 'Raqeeb must load');
        if (mobile) assert.ok(Math.abs(checks.frame.width - checks.frame.rect) < 1, 'Mobile demo must use its native layout');
        assert.equal(checks.closed, true, 'Close control must dismiss the demo');
        assert.equal(checks.cleared, true, 'Closed simulation must release the iframe');
        assert.deepEqual(errors, [], 'Unexpected browser runtime errors');
      }
      tests.push(result);console.log(JSON.stringify({name,run,checks,errors,requests:before.length}));
      await send('Target.closeTarget',{targetId});
    }
  }
  await writeFile(join(output,'results.json'),JSON.stringify({browser:browserInfo,profileType:'CDP synthetic HTTP, cold page, CPU throttled, GPU/physical memory/network unthrottled',tests},null,2));
}finally{
  try{await send('Browser.close')}catch{}
  chrome.kill();
  await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}


