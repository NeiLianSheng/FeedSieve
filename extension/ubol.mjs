// Only consume the Chromium build's declarative data. Never interpret filter text,
// redirects, response modifications or JavaScript from the upstream extension.
export const defaults=['ublock-filters','easylist','easyprivacy','pgl','ublock-badware','urlhaus-full','chn-0'];
const release='https://api.github.com/repos/uBlockOrigin/uBOL-home/releases/latest';
const raw='https://raw.githubusercontent.com/uBlockOrigin/uBOL-home/';
const validId=id=>typeof id==='string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
const validCount=n=>Number.isSafeInteger(n) && n>=0 && n<=100000;
export function catalog(data){
  if(!Array.isArray(data) || !data.length || data.length>150)throw Error('catalog');
  const seen=new Set();
  return data.map(({id,name,rules})=>{
    if(!validId(id) || seen.has(id) || typeof name!=='string' || !name || name.length>180 ||
      !validCount(rules?.plain) || !validCount(rules.regex))throw Error('catalog');
    seen.add(id);
    return {id,name,plain:rules.plain,regex:rules.regex};
  });
}

// A high priority allow outside the selected sites avoids duplicating the same
// domain lists in thousands of rules and preserves upstream initiator constraints.
export function guards({initiatorDomains,excludedInitiatorDomains}){
  const allow=(id,condition)=>({id,priority:10000,action:{type:'allow'},condition});
  const result=[allow(2,{excludedInitiatorDomains:initiatorDomains})];
  if(excludedInitiatorDomains?.length)result.push(allow(3,{initiatorDomains:excludedInitiatorDomains}));
  return result;
}
const fields=new Set(['urlFilter','regexFilter','isUrlFilterCaseSensitive','requestDomains','excludedRequestDomains',
  'initiatorDomains','excludedInitiatorDomains','domainType','resourceTypes','excludedResourceTypes','requestMethods','excludedRequestMethods']);
const protectedTypes=['main_frame','media'];
function validCondition(c){
  if(Array.isArray(c) || ('urlFilter' in c && 'regexFilter' in c) ||
     ('resourceTypes' in c && 'excludedResourceTypes' in c) ||
     ('requestMethods' in c && 'excludedRequestMethods' in c))return false;
  for(const [key,value] of Object.entries(c)){
    if(key==='isUrlFilterCaseSensitive'){
      if(typeof value!=='boolean')return false;
    }else if(key==='domainType'){
      if(value!=='firstParty' && value!=='thirdParty')return false;
    }else if(key==='urlFilter' || key==='regexFilter'){
      if(typeof value!=='string' || !value.trim())return false;
    }else if(!Array.isArray(value) || !value.length || value.some(v=>typeof v!=='string' || !v.trim()))return false;
  }
  return true;
}
export async function compile(input,supported){
  const rules=[];
  for(const {action,condition,priority=1} of input){
    if(!condition || typeof condition!=='object' || !action || !Number.isInteger(priority) || priority<1 || priority>=10000)
      throw Error('invalid rule');
    if(!['block','allow'].includes(action.type) || Object.keys(condition).some(k=>!fields.has(k)))continue;
    if(!validCondition(condition))throw Error('invalid rule');
    if(!condition.urlFilter && !condition.regexFilter && !condition.requestDomains?.length && !condition.initiatorDomains?.length)continue;
    const c={...condition};
    if(c.resourceTypes){
      c.resourceTypes=c.resourceTypes.filter(type=>!protectedTypes.includes(type));
      if(!c.resourceTypes.length)continue;
    }else c.excludedResourceTypes=[...new Set([...(c.excludedResourceTypes||[]),...protectedTypes])];
    if(c.regexFilter && !await supported(c.regexFilter,!!c.isUrlFilterCaseSensitive))continue;
    rules.push({id:4+rules.length,priority,action:{type:action.type},condition:c});
  }
  return {rules,skipped:input.length-rules.length};
}
// Rebuild from the same allowlist even for older caches. Never pass cached
// action objects, rule IDs or extra fields straight to the browser.
export async function verifiedCache(input,count,dnr){
  const max=dnr.MAX_NUMBER_OF_DYNAMIC_RULES||5000;
  if(!Array.isArray(input) || !input.length || input.length!==count || count+3>max)throw Error('cache');
  const {rules,skipped}=await compile(input,regexCheck(dnr));
  if(skipped)throw Error('cache');
  checkQuota(rules,max);
  return rules;
}
const regexCheck=dnr=>async(regex,isCaseSensitive)=>
  (await dnr.isRegexSupported({regex,isCaseSensitive})).isSupported;
export function checkQuota(rules,max){
  if(rules.length+3>max || rules.filter(r=>r.condition.regexFilter).length>1000)throw Error('quota');
}

async function json(url,signal,limit){
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
  if(!response.ok || Number(response.headers.get('content-length'))>limit)throw Error('download');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let text='';
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if((limit-=value.byteLength)<0){await reader.cancel();throw Error('size');}
    text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
}
export async function download(ids,signal,previous){
  if(!Array.isArray(ids) || !ids.length || ids.length>150 || !ids.every(validId))throw Error('selection');
  const {tag_name:version}=await json(release,signal,256*1024);
  if(typeof version!=='string' || !/^\d{4}\.\d{1,4}\.\d{1,4}(?:\.\d{1,10})?$/.test(version))throw Error('version');
  if(previous?.version===version && JSON.stringify(previous.ids)===JSON.stringify(ids))return null;
  const base=raw+version+'/chromium/rulesets/';
  const lists=catalog(await json(base+'ruleset-details.json',signal,256*1024));
  const jobs=[];
  let total=0;
  for(const id of new Set(ids)){
    const list=lists.find(x=>x.id===id);
    if(!list)throw Error('missing');
    total+=list.plain+list.regex;
    if(total>60000)throw Error('quota');
    if(list.plain)jobs.push(['main/'+id,list.plain]);
    if(list.regex)jobs.push(['regex/'+id,list.regex]);
  }
  const parts=[];
  let index=0;
  async function next(){
    while(index<jobs.length){
      const i=index++,[file,size]=jobs[i];
      const rows=await json(base+file+'.json',signal,6*1024*1024);
      if(!Array.isArray(rows) || rows.length!==size)throw Error('incomplete');
      parts[i]=rows;
    }
  }
  await Promise.all([next(),next(),next(),next()]);
  const dnr=chrome.declarativeNetRequest;
  const {rules,skipped}=await compile(parts.flat(),regexCheck(dnr));
  if(!rules.length)throw Error('empty');
  checkQuota(rules,dnr.MAX_NUMBER_OF_DYNAMIC_RULES||5000);
  return {version,lists,ids,rules,skipped};
}
