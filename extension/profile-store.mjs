import './i18n.js';
import './engine.js';
import './increment.js';
import './discovery.js';
import './reputation.js';

const R=FeedSieve.rep;
const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});
let opening,cleaned=-1;
function open(){
  if(opening)return opening;
  const req=indexedDB.open('FeedSieveProfiles',1);
  req.onupgradeneeded=()=>{
    const store=req.result.createObjectStore('authors',{keyPath:'id'});
    store.createIndex('last','last');
  };
  opening=request(req).catch(e=>{opening=null;throw e;});
  return opening;
}
function valid(s){
  if(!s || !['x','substack'].includes(s.site)||typeof s.id!=='string'||s.id.length>160||
     typeof s.name!=='string'||s.name.length>90 || !s.id.startsWith(s.site+':'))return false;
  const a=s.id.slice(s.site.length+1);
  if(!a||FeedSieve.X.identity(s.site,a)!==a)return false;
  const e=s.event, fp=t=>typeof t==='string' && /^[a-z0-9]{1,7}\.[a-z0-9]{1,7}$/.test(t);
  return e && fp(e.post) && (fp(e.body)||e.body==='') && Array.isArray(e.tags) && e.tags.length<=8 &&
    e.tags.every(fp) && ['blocked','repeat','kept'].includes(e.kind);
}
async function transaction(task){
  const db=await open(),tx=db.transaction('authors','readwrite');
  const finished=new Promise((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||Error('archive aborted'));
  });
  try{
    const result=await task(tx.objectStore('authors'));
    await finished;
    return result;
  }catch(error){
    try{tx.abort();}catch{}
    await finished.catch(()=>{});
    throw error;
  }
}
async function trim(store,today){
  const idx=store.index('last');
  const stale=await request(idx.getAllKeys(IDBKeyRange.upperBound(today-R.limits.days)));
  for(const id of stale)store.delete(id);
  const count=await request(store.count());
  if(count>R.limits.sources){
    const oldest=await request(idx.getAllKeys(null,count-R.limits.sources));
    for(const key of oldest)store.delete(key);
  }
}
async function run(msg,sender){
  const today=R.day(),op=msg.op;
  const management=sender.url?.split(/[?#]/)[0]===chrome.runtime.getURL('discover.html');
  if(sender.tab?.incognito || (!management && op!=='write'))return {denied:true};
  if(op==='write'){
    const c=await chrome.storage.local.get({profilesEnabled:true,enabled:true,offSites:[]});
    if(!c.enabled || !c.profilesEnabled)return {paused:true};
    const host=new URL(sender.url).hostname;
    const site=FeedSieve.discovery.supported(host)?'substack':
      /^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/.test(host)?'x':null;
    if(!site || c.offSites.includes(site) || !Array.isArray(msg.entries) || msg.entries.length>40)return {denied:true};
    const batches=new Map();
    for(const s of msg.entries){
      if(!valid(s)||s.site!==site)continue;
      if(!batches.has(s.id))batches.set(s.id,[]);
      batches.get(s.id).push(s);
    }
    if(!batches.size)return {written:0};
    const result=await transaction(async store=>{
      let written=0,created=false;
      const lookups=Array.from(batches.keys(),id=>request(store.get(id)));
      const old=await Promise.all(lookups);
      let i=0;
      for(const batch of batches.values()){
        const prior=old[i++];
        const p=prior?R.prune(prior,today):R.fresh(batch[0]);
        if(!prior)created=true;
        let changed=false;
        for(const s of batch){
          const {post,body,tags,kind,data,change,bits,guard}=s.event;
          const event={post,body,tags,kind,data:!!data,change:!!change};
          if(Array.isArray(bits) && bits.length===6 && bits.every(n=>Number.isInteger(n)&&n>=0&&n<=4294967295)
            && typeof guard==='string' && /^[a-z0-9]{1,7}\.[a-z0-9]{1,7}$/.test(guard)){
            event.bits=bits;event.guard=guard;
          }
          if(R.append(p,{event},today)){
            written++;changed=true;
          }
        }
        if(changed)store.put(p);
      }
      if(created||cleaned!==today)await trim(store,today);
      return {written};
    });
    cleaned=today;
    return result;
  }
  if(!management)return {denied:true};
  if(op==='clear'||op==='delete'){
    if(op==='clear')await chrome.storage.local.set({profilesEnabled:false});
    await transaction(store=>request(op==='clear'?store.clear():store.delete(msg.id)));
    return {ok:true};
  }
  if(op==='read'){
    const ctx=R.context(await chrome.storage.local.get(FeedSieve.defaults),today);
    return transaction(async store=>{
      // Bound the working set. Only summaries and the last 30 chart days leave the worker.
      const profiles=[];
      let range;
      for(;;){
        const block=await request(store.getAll(range,24));
        for(const p of block){
          const n=p.events.length;
          R.prune(p,today);
          if(!p.events.length){store.delete(p.id);continue;}
          if(n!==p.events.length)store.put(p);
          const summary=R.summarize(p,ctx);
          if(summary){
            summary.series=summary.series.filter(d=>today-d.day<30);
            profiles.push(summary);
          }
        }
        if(block.length<24)break;
        range=IDBKeyRange.lowerBound(block.at(-1).id,true);
      }
      return {profiles};
    });
  }
  return {denied:true};
}
let serial=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.type!=='profiles' || sender.id!==chrome.runtime.id)return;
  serial=serial.then(()=>run(msg,sender)).then(respond,()=>respond({error:true})).catch(()=>{});
  return true;
});
