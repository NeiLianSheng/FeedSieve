const assert=require('node:assert/strict');
for(const file of ['i18n','engine','increment','reputation','media'])require('../extension/'+file+'.js');
FeedSieve.key='x';
global.document=new EventTarget();
global.location={pathname:'/home'};
global.window=new EventTarget();
let io,contexts=0,tracks=0,started=0,aborted=0,available='available',checks=0;
const timers=new Set(),alarms=new Map();
global.setTimeout=(fn,ms)=>{if(ms<=300)timers.add(fn);else alarms.set(fn,ms);return fn};
global.clearTimeout=fn=>{timers.delete(fn);alarms.delete(fn)};
let clock=0;
Date.now=()=>clock;
global.IntersectionObserver=class{
  constructor(cb){io=cb}
  observe(){}
  unobserve(){}
  disconnect(){}
};
let suspended=false,opens=0;
global.AudioContext=class{
  constructor(){opens++;contexts++;this.state=suspended?'suspended':'running';this.sampleRate=48000}
  close(){contexts--;return Promise.resolve()}
  createAnalyser(){return {frequencyBinCount:512,getByteFrequencyData(){}}}
  createMediaStreamSource(){return {connect(){}}}
};
const activation={hasBeenActive:false};
Object.defineProperty(global,'navigator',{value:{userActivation:activation,userAgentData:{brands:[{brand:'Chromium',version:'145'}]}}});
const launches=[];
global.SpeechRecognition=class{
  static async available(options){checks++;launches.push(options);return available}
  set processLocally(v){this.local=v}
  get processLocally(){return this.local}
  start(track){
    started++;
    launches.push([track?.kind,this.local,track?.readyState]);
    this.onresult({results:[[{transcript:'The storm has delayed every single flight today'}]]});
  }
  abort(){aborted++}
};
const ctl=new AbortController();
const media=FeedSieve.media.create({schedule(){},send:async()=>{},active:()=>true,signal:ctl.signal});
function row(token){
  const video={isConnected:true,paused:false,currentTime:.4,currentSrc:'blob:'+token,readyState:3,
    closest:()=>null,duration:6,textTracks:[],captureStream(){
      tracks++;
      const audio={kind:'audio',readyState:'live',stop(){tracks--}};
      return {getVideoTracks:()=>[],getAudioTracks:()=>[audio],getTracks:()=>[audio]};
    }};
  const r={item:{token,text:'Demo'},el:{querySelectorAll:()=>[video],querySelector:()=>null}};
  media.watch(r);
  io([{target:video,isIntersecting:true,intersectionRatio:1}]);
  return r;
}
function resources(n){
  assert.deepEqual([timers.size,contexts,tracks],[n,n,n]);
}
async function test(){
  const cfg={...FeedSieve.defaults,videoDedupe:false,xSemantic:'off'};
  media.configure(cfg);
  const first=row(0),second=row(1);
  resources(1);
  assert.equal(checks,0);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  resources(0);
  first.clip.video.paused=true;
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  resources(1);
  media.remove(first);media.remove(second);
  resources(0);
  function advance(row,time){
    row.clip.video.currentTime=time;
    for(const tick of [...timers])tick();
  }
  suspended=true;
  const baseline=opens,blocked=row('blocked');
  advance(blocked,.8);
  assert.deepEqual([opens-baseline,contexts,tracks,timers.size],[1,0,0,1]);
  media.remove(blocked);
  const next=row('next');
  advance(next,.9);
  assert.equal(opens-baseline,1);
  activation.hasBeenActive=true;
  suspended=false;
  advance(next,1.2);
  resources(1);
  assert.equal(opens-baseline,2);
  media.remove(next);
  suspended=true;
  const denied=row('still blocked');
  advance(denied,1.5);
  assert.equal(opens-baseline,3);
  media.remove(denied);
  activation.hasBeenActive=false;
  const late=row('late');
  activation.hasBeenActive=true;
  suspended=false;
  advance(late,4);
  assert.equal(opens-baseline,4);
  media.remove(late);
  resources(0);
  console.log('PASS suspended audio released, no repeated opens before interaction, single recovery on playback');
  media.configure({...cfg,localSpeech:true});
  async function play(id){
    const r=row(id);
    await Promise.resolve();
    const v=r.clip.video;
    for(let i=1;i<8;i++){
      v.currentTime=.4+.75*i;
      for(const tick of [...timers])tick();
    }
    resources(0);
    const res=media.apply(r,{});
    media.remove(r);
    return res;
  }
  await play(2);
  const match=await play(3);
  assert.equal(match.badge,'语音内容重复');
  assert.equal(match.reason,'');
  assert.equal(started,2);
  assert.equal(aborted,2);
  assert.deepEqual(launches.slice(0,2),[{langs:['en-US'],processLocally:true},['audio',true,'live']]);
  available='downloadable';
  await play(4);
  assert.equal(started,2);
  const cancelled=row(5);
  media.remove(cancelled);
  await Promise.resolve();
  resources(0);
  assert.equal(started,2);
  media.configure(cfg);
  for(let i=6;i<66;i++)media.remove(row(i));
  assert.equal(media.size(),48);
  resources(0);
  assert.equal(alarms.size,1);
  const [[expire,after]]=alarms;
  assert.equal(after,30*60*1000);
  clock+=after;
  expire();
  assert.equal(media.size(),0);
  row(66);
  ctl.abort();
  resources(0);
  assert.equal(alarms.size,0);
  assert.equal(media.size(),0);
  console.log('PASS simulated offline speech, disabled and missing packs, one player, hidden tabs, 48 records, TTL and abort');
}
test().catch(e=>{console.error(e);process.exitCode=1});
