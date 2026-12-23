import './profile-store.mjs';
import './context-menu.mjs';
import './v2ex-daily.js';
import './adguard.mjs';
import './network-ads.mjs';
import * as ort from './local/ort.mjs';
import {tokenizer} from './local/tokenizer.mjs';
const asset=file=>chrome.runtime.getURL('local/'+file);
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths={wasm:asset('ort-wasm-simd-threaded.wasm')};
ort.env.logLevel='error';
const load=async (file,opts)=>{
  const r=await fetch(asset(file),opts);
  if(!r.ok)throw Error('missing '+file);
  return r.arrayBuffer();
};
let model=null, runs=0, queue=Promise.resolve(), waiting=0, idleTimer;
const shards=new Map(), tokens=new Map();
function release(){
  clearTimeout(idleTimer);
  queue=queue.then(async()=>{
    const previous=model;
    model=null;
    shards.clear();
    tokens.clear();
    if(previous)await previous.session.release();
  }).catch(()=>{});
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && (changes.xSemantic?.newValue==='off' || changes.xMode?.newValue==='off' ||
    changes.enabled?.newValue===false || changes.offSites?.newValue?.includes('x') || changes.offSites?.newValue?.includes('substack')))release();
});
async function setup(){
  const [bytes,vocab]=await Promise.all([load('encoder.ort'),load('vocab.bin')]);
  const session=await ort.InferenceSession.create(new Uint8Array(bytes),{
    executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:false,
    enableMemPattern:false,executionMode:'sequential',extra:{session:{disable_prepacking:'1'}}
  });
  return {session,encode:tokenizer(vocab)};
}
function put(map,key,value,max){
  map.delete(key);
  map.set(key,value);
  if(map.size>max)map.delete(map.keys().next().value);
}
async function gather(ids){
  const input=new Uint8Array(ids.length*384), missing=new Map();
  ids.forEach((id,i)=>{
    const hit=tokens.get(id);
    if(hit){input.set(hit,i*384);return;}
    if(!missing.has(id))missing.set(id,[]);
    missing.get(id).push(i);
  });
  const todo=[...missing.keys()];
  async function readRows(){
    while(todo.length){
      const id=todo.pop(),shard=id>>>12;
      const start=(id&4095)*384;
      const opts={headers:{Range:'bytes='+start+'-'+(start+383)}};
      const table=shards.get(shard)||new Uint8Array(await load('rows-'+shard+'.bin',opts));
      // Some browsers ignore range headers on local files.
      if(table.length>384)put(shards,shard,table,2);
      const row=table.length===384?table:table.slice(start,start+384);
      if(row.length!==384)throw Error('incomplete token');
      put(tokens,id,row,4096);
      for(const i of missing.get(id))input.set(row,i*384);
    }
  }
  await Promise.all(Array.from({length:Math.min(todo.length,6)},readRows));
  return input;
}
async function embed(text){
  const ids=model.encode(text);
  if(!ids)return null;
  const n=ids.length;
  const vectors=await gather(ids);
  const feeds={
    tokens:new ort.Tensor('uint8',vectors,[1,n,384]),
    attention_mask:new ort.Tensor('int64',new BigInt64Array(n).fill(1n),[1,n]),
    token_type_ids:new ort.Tensor('int64',new BigInt64Array(n),[1,n])
  };
  const {last_hidden_state:out}=await model.session.run(feeds);
  const sum=new Float32Array(384);
  const data=out.data;
  for(let i=0;i<data.length;i++)sum[i%384]+=data[i];
  out.dispose();
  const length=Math.hypot(...sum);
  if(!length || !Number.isFinite(length))return null;
  for(let i=0;i<384;i++)sum[i]/=length;
  runs++;
  return btoa(String.fromCharCode(...new Uint8Array(sum.buffer)));
}
async function execute(texts){
  const start=performance.now(),cold=!model;
  if(!model)model=await setup();
  const ready=performance.now(),vectors=[];
  for(const text of texts)vectors.push(await embed(text));
  return {vectors,cold,initMs:Math.round(ready-start),ms:Math.round(performance.now()-ready),runs};
}
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.type!=='xEmbed' || sender.id!==chrome.runtime.id)return;
  if(!Array.isArray(msg.texts)||!msg.texts.length||msg.texts.length>4||
    msg.texts.some(t=>typeof t!=='string'||t.length>600))return;
  if(waiting>=5){respond({busy:true});return;}
  clearTimeout(idleTimer);
  waiting++;
  queue=queue.then(()=>execute(msg.texts)).then(respond,error=>{
    console.warn('FeedSieve model unavailable',error.message);
    respond({error:true});
  }).finally(()=>{
    waiting--;
    if(!waiting)idleTimer=setTimeout(release,25000);
  });
  return true;
});
