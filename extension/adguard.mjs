import './ad-rules.js';
// Accept literal element IDs, class names and Instagram sponsorship labels. Never
// evaluate a downloaded selector, regular expression, scriptlet or style.
const source='https://raw.githubusercontent.com/AdguardTeam/AdguardFilters/master/BaseFilter/sections/specific.txt';
const commonSource=source.replace('specific.txt','general_elemhide.txt');
const alarm='adguard-base';
const maxBytes=6*1024*1024;
const igDefault=FeedSieveAds.autoDefault;
export function extractLabels(text){
  const labels=new Set();
  for(const line of text.split(/\r?\n/)){
    if(!line.startsWith('instagram.com#$?#main ') || line.length>8192)continue;
    const group=line.match(/:has\(span:contains\(\/\(([^()]+)\)\/\)\)/)?.[1];
    if(!group?.startsWith('Sponsored|'))continue;
    for(const label of group.split('|')){
      if(/^[\p{L}\p{M} ]{2,48}$/u.test(label) && !/^(?:内容 内容|告 告)$/.test(label))labels.add(label);
    }
  }
  if(labels.size<5 || labels.size>200)throw Error('Unrecognized filter format');
  return [...labels];
}
async function download(url,signal){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-cache',signal});
  if(!r.ok || Number(r.headers.get('content-length'))>maxBytes)throw Error('Download failed');
  const reader=r.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,tail='',data='';
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>maxBytes){await reader.cancel();throw Error('Too large');}
    const lines=(tail+decoder.decode(value,{stream:true})).split('\n');
    tail=lines.pop();
    for(const line of lines)if(line.startsWith('instagram.com#$?#main ')||line.includes('##')||line.includes('#@#'))data+=line+'\n';
  }
  return data+tail+decoder.decode();
}
let pending,controller;
async function run(force){
  const {igAuto,igUpdated,igRemoved,agCount}=await chrome.storage.local.get({igAuto:igDefault,igUpdated:0,igRemoved:false,agCount:0});
  if(!igAuto || igRemoved || (!force && agCount && Date.now()-igUpdated<86400000))return false;
  const request=controller=new AbortController();
  const timer=setTimeout(()=>request.abort(),25000);
  try{
    const [generic,specific]=await Promise.all([commonSource,source].map(url=>download(url,request.signal)));
    const rules=FeedSieveAds.compile(generic,specific);
    if(rules.agCount<=rules.agCommon.length)throw Error('Missing site rules');
    // Site-specific label formats can change independently of cosmetic rules.
    let igLabels;
    try{igLabels=extractLabels(specific);}catch{igLabels=(await chrome.storage.local.get({igLabels:[]})).igLabels;}
    if(request.signal.aborted || !(await chrome.storage.local.get({igAuto:igDefault})).igAuto)return false;
    await chrome.storage.local.set({...rules,igLabels,igUpdated:Date.now(),igFailed:false});
    return true;
  }catch{
    request.abort();
    if((await chrome.storage.local.get({igAuto:igDefault})).igAuto)await chrome.storage.local.set({igFailed:true});
    return false;
  }finally{
    clearTimeout(timer);
    controller=null;
  }
}
function update(force=false){
  return pending||=run(force).finally(()=>{pending=null;});
}
async function schedule(){
  await chrome.alarms.clear('instagram-labels');
  const {igAuto,igRemoved}=await chrome.storage.local.get({igAuto:igDefault,igRemoved:false});
  if(!igAuto || igRemoved){
    controller?.abort();
    await chrome.alarms.clear(alarm);
    return;
  }
  if(!await chrome.alarms.get(alarm))chrome.alarms.create(alarm,{periodInMinutes:1440});
  await update();
}
if(globalThis.chrome?.alarms){
  chrome.runtime.onInstalled.addListener(schedule);
  chrome.runtime.onStartup.addListener(schedule);
  chrome.alarms.onAlarm.addListener(event=>{if(event.name===alarm)update(true);});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && (changes.igAuto || changes.igRemoved))schedule();});
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='updateIg' || sender.id!==chrome.runtime.id || sender.tab?.incognito ||
       sender.url?.split('#')[0]!==chrome.runtime.getURL('options.html'))return;
    update(true).then(reply,()=>reply(false));
    return true;
  });
}
