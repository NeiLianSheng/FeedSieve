import './i18n.js';
import './engine.js';
import './discovery.js';
import './x-blocks.js';
import {defaults,download,guards,verifiedCache} from './ubol.mjs';

// The bundled filter owns ID 1, scope exceptions use 2–3 and subscriptions start at 4.
const id=1;
const settings={enabled:true,ad:true,networkAds:false,offSites:[],customSites:[],
  ubolEnabled:false,ubolAuto:true,ubolSelected:defaults};
const requestDomains=[
  'doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com',
  'amazon-adsystem.com','adnxs.com','adsrvr.org','openx.net','pubmatic.com','rubiconproject.com',
  'ads-twitter.com','ads.reddit.com','ads-api.reddit.com'
];
function rules({enabled,ad,networkAds,offSites,customSites}){
  if(!enabled || !ad || !networkAds)return [];
  // DNR domain conditions also include subdomains. An explicit pause takes precedence.
  const allowed=new Set(),paused=new Set();
  const add=(host,on)=>(on?allowed:paused).add(host);
  for(const [host,site] of FeedSieveBlocks.hosts)add(host,!offSites.includes(site));
  const substack=!offSites.includes('substack');
  add('substack.com',substack);
  for(const source of FeedSieve.discovery.starters)add(new URL(source.profile).hostname,substack);
  if(!offSites.includes('web'))allowed.add('youtube.com');
  for(const site of customSites)add(site.host,site.enabled);
  if(!allowed.size)return [];
  const condition={initiatorDomains:[...allowed],requestDomains,domainType:'thirdParty',
    resourceTypes:['script','image','sub_frame','xmlhttprequest','ping']};
  if(paused.size)condition.excludedInitiatorDomains=[...paused];
  return [{id,action:{type:'block'},condition}];
}

const alarm='ubol-update',cacheName='feedsieve-ubol',day=86400000;
const dnr=chrome.declarativeNetRequest,local=chrome.storage.local;
// Cache Storage requires HTTP(S) keys. These are local keys only, never fetched.
const key=slot=>'https://feedsieve.invalid/ubol/'+slot;
let installed,controller,pending=Promise.resolve();
async function replace(base,rows){
  const addRules=[...base];
  if(rows?.length)addRules.push(...guards(base[0].condition),...rows);
  const removeRuleIds=installed===0?[1,2,3]:(await dnr.getDynamicRules()).map(r=>r.id);
  await dnr.updateDynamicRules({removeRuleIds,addRules});
  installed=rows?.length||0;
}
async function restore(base,data){
  if(!data)return replace(base);
  if(installed===data.count){
    // Site changes only need to replace the scope and the bundled rule.
    await dnr.updateDynamicRules({removeRuleIds:[1,2,3],addRules:[...base,...guards(base[0].condition)]});
    return true;
  }
  const cache=await caches.open(cacheName);
  let rows;
  try{
    if(data.slot!==0 && data.slot!==1)throw Error('cache');
    const response=await cache.match(key(data.slot));
    if(!response)throw Error('cache');
    rows=await verifiedCache(await response.json(),data.count,dnr);
  }catch{
    await replace(base);
    await caches.delete(cacheName);
    await local.remove('ubolData');
    await local.set({ubolIssue:'failed'});
    return false;
  }
  await replace(base,rows);
  return true;
}
async function sync(trigger,signal){
  const config=await local.get({...settings,ubolData:null,ubolIssue:''});
  const base=rules(config),active=config.ubolEnabled && base.length>0;
  if(!active || !config.ubolAuto)await chrome.alarms.clear(alarm);
  else if(!await chrome.alarms.get(alarm))chrome.alarms.create(alarm,{periodInMinutes:1440});
  const data=config.ubolData;
  const cached=await restore(base,active && data);
  if(!config.ubolEnabled){
    if(data || config.ubolIssue || trigger==='enable'){
      await caches.delete(cacheName);
      await local.remove(['ubolData','ubolIssue']);
    }
    return;
  }
  if(config.ubolIssue==='busy')await local.set({ubolIssue:''});
  if(!active || signal.aborted)return;
  const same=cached && JSON.stringify(data.ids)===JSON.stringify(config.ubolSelected);
  const requested=trigger==='manual' || (trigger==='enable' && !cached);
  const due=config.ubolAuto && (!same || Date.now()-data.checked>=day || trigger==='alarm');
  if(!requested && !due)return;
  await local.set({ubolIssue:'busy'});
  let staged;
  try{
    const next=await download(config.ubolSelected,signal,cached?data:null);
    if(signal.aborted)return;
    const checked=Date.now();
    if(!next){
      await local.set({ubolData:{...data,checked},ubolIssue:''});
      return;
    }
    const {rules:rows,...meta}=next;
    const cache=await caches.open(cacheName),slot=data?.slot===1?0:1;
    // Stage a separate copy before Chrome atomically validates and replaces the rules.
    staged=()=>cache.delete(key(slot));
    await cache.put(key(slot),new Response(JSON.stringify(rows)));
    if(signal.aborted)return;
    await replace(base,rows);
    try{
      await local.set({ubolData:{...meta,count:rows.length,slot,checked},ubolIssue:''});
    }catch(error){
      installed=undefined;
      await restore(base,data);
      throw error;
    }
    staged=null;
    if(data)await cache.delete(key(data.slot)).catch(()=>{});
  }catch(error){
    if(!signal.aborted)await local.set({ubolIssue:['quota','empty','missing'].includes(error.message)?error.message:'failed'});
  }finally{
    if(staged)await staged().catch(()=>{});
    if(signal.aborted)await local.set({ubolIssue:signal.reason==='timeout'?'failed':''});
  }
}
function schedule(trigger){
  controller?.abort();
  const request=controller=new AbortController();
  pending=pending.then(async()=>{
    if(request.signal.aborted)return;
    const timer=setTimeout(()=>request.abort('timeout'),90000);
    try{await sync(trigger,request.signal);}
    catch(error){
      // Do not leave a stale scope active after an unsuccessful pause or site edit.
      await replace([]);
      await local.set({ubolIssue:'failed'});
      console.error('Could not apply ad filtering rules',error);
    }finally{clearTimeout(timer);request.abort();}
  }).catch(error=>console.error('Could not sync ad filtering',error));
  return pending;
}
chrome.runtime.onInstalled.addListener(()=>schedule('start'));
chrome.runtime.onStartup.addListener(()=>schedule('start'));
chrome.alarms.onAlarm.addListener(event=>{if(event.name===alarm)schedule('alarm');});
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && Object.keys(changes).some(key=>Object.hasOwn(settings,key)))
    schedule(changes.ubolSelected?'manual':changes.ubolEnabled?'enable':'settings');
});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.type!=='updateUbol' || sender.id!==chrome.runtime.id || sender.tab?.incognito ||
    sender.url?.split('#')[0]!==chrome.runtime.getURL('options.html'))return;
  schedule('manual').then(()=>reply(true));
  return true;
});
