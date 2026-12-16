const crypto=require('crypto');
const {store,effective,current}=require('./_lib');
const PATH=/^img\/shots\/[a-z0-9_-]{1,80}\.webp$/i;
function targetURL(value){
  try{
    const u=new URL(value);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname))return u;
  }catch{}
  return null;
}
function cleanPlan(plan){
  if(!Array.isArray(plan))return [];
  const used=new Set(),out=[];
  for(const item of plan.slice(0,60)){
    if(!item||!PATH.test(item.path)||used.has(item.path))continue;
    const url=targetURL(item.url);if(!url)continue;
    used.add(item.path);out.push({path:item.path,url:url.href,device:item.device==='phone'?'phone':'desk'});
  }
  return out;
}
async function capture(url,device){
  const token=process.env.BROWSERLESS_TOKEN;if(!token)throw Object.assign(Error('Screenshot provider is not configured'),{status:503});
  const target=targetURL(url),allowed=(process.env.CAPTURE_ALLOWED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!target||!allowed.includes(target.hostname))throw Object.assign(Error('Project host is not approved for screenshots'),{status:403});
  const viewport=device==='phone'?{width:390,height:844,deviceScaleFactor:1}:{width:1440,height:900,deviceScaleFactor:1};
  const r=await fetch('https://production-sfo.browserless.io/screenshot?token='+encodeURIComponent(token),{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(18000),
    body:JSON.stringify({url:target.href,viewport,options:{type:'jpeg',quality:78},gotoOptions:{waitUntil:'domcontentloaded'}})
  });
  if(!r.ok||!/^image\/jpeg/i.test(r.headers.get('content-type')||'')){await r.body?.cancel();throw Error('Screenshot service could not capture page');}
  const reader=r.body.getReader(),parts=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2200000){await reader.cancel();throw Error('Screenshot too large');}parts.push(Buffer.from(value));}
  const b=Buffer.concat(parts);if(b.length<100||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217)throw Error('Invalid screenshot');
  return b;
}
let cached;
async function overlay(m,fresh=false){
  if(!effective(m)||!cleanPlan(m.capturePlan).length)return {};
  if(!fresh&&cached?.version===m.ts&&Date.now()-cached.time<30000)return cached.data;
  const prefix='site/auto/'+m.ts+'/';
  const rows=(await store.list(prefix)).filter(x=>/\/\d+-[a-f0-9]+\.json$/.test(x.pathname)).sort((a,b)=>b.pathname.localeCompare(a.pathname));
  let data={};if(rows.length){try{data=JSON.parse(await store.get(rows[0].url));}catch{}}
  cached={version:m.ts,time:Date.now(),data};return data;
}
async function withShots(m){
  if(!effective(m))return m;
  try{
    const o=await overlay(m),files={...m.files};
    for(const {path} of cleanPlan(m.capturePlan)){if(typeof o[path]?.url==='string'&&/^https?:\/\//.test(o[path].url))files[path]=o[path].url;}
    return {...m,files};
  }catch{return m;}
}
function authorized(req){
  const secret=process.env.VERCEL_ENV==='preview'?process.env.PREVIEW_REFRESH_SECRET:process.env.CRON_SECRET;
  const got=req.headers.authorization||'',wanted='Bearer '+secret;
  const a=Buffer.from(got),b=Buffer.from(wanted);return !!secret&&a.length===b.length&&crypto.timingSafeEqual(a,b);
}
async function refresh(){
  const m=await current();if(!effective(m))return {updated:0,remaining:0};
  const plan=cleanPlan(m.capturePlan);if(!plan.length)return {updated:0,remaining:0};
  const old=await overlay(m,true),now=Date.now();
  // Rotate the oldest successful/attempted items. Limit requests to three per invocation.
  const due=plan.filter(x=>now-(old[x.path]?.attempted||0)>=20*3600000).sort((a,b)=>(old[a.path]?.attempted||0)-(old[b.path]?.attempted||0));
  const picked=due.slice(0,3), next={...old};let updated=0;
  await Promise.all(picked.map(async item=>{
    try{
      const b=await capture(item.url,item.device);
      const digest=crypto.createHash('sha256').update(b).digest('hex');
      if(old[item.path]?.hash===digest){next[item.path]={...old[item.path],attempted:now};return;}
      const put=await store.put('site/u/capture-'+digest.slice(0,24)+'.jpg',b,{contentType:'image/jpeg',random:true});
      next[item.path]={url:put.url,hash:digest,attempted:now,updated:now};updated++;
    }catch{next[item.path]={...old[item.path],attempted:now};}
  }));
  if(picked.length){await store.put('site/auto/'+m.ts+'/'+now+'-'+crypto.randomBytes(5).toString('hex')+'.json',JSON.stringify(next),{contentType:'application/json'});cached=null;}
  return {updated,attempted:picked.length,remaining:Math.max(0,due.length-picked.length)};
}
module.exports={cleanPlan,capture,withShots,authorized,refresh};
