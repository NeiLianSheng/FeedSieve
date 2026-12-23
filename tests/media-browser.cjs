const assert=require('node:assert/strict'),{chromium}=require('playwright');
const dir=require('node:path').resolve('extension');
const {queries:q}=require('./test-vectors.json');
// Generate a local synthetic recording, then play two distinct blob URLs.
// No account, live feed, microphone or camera is involved.
async function fixture(voice){
  const canvas=document.createElement('canvas');
  canvas.width=240;canvas.height=144;
  const paint=canvas.getContext('2d'),stream=canvas.captureStream(12);
  const ctx=new AudioContext(),out=ctx.createMediaStreamDestination();
  await ctx.resume();
  const tone=voice?ctx.createBufferSource():ctx.createOscillator();
  if(voice)tone.buffer=await ctx.decodeAudioData(Uint8Array.from(voice).buffer);
  else tone.type='sawtooth';
  tone.connect(out);
  stream.addTrack(out.stream.getAudioTracks()[0]);
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'});
  const silent=new MediaRecorder(new MediaStream(stream.getVideoTracks()),{mimeType:'video/webm;codecs=vp8'});
  const frames=[];
  silent.ondataavailable=e=>frames.push(e.data);
  const finished=new Promise(resolve=>silent.onstop=resolve);
  silent.start();
  const chunks=[];
  recorder.ondataavailable=e=>chunks.push(e.data);
  const stopped=new Promise(resolve=>recorder.onstop=resolve);
  recorder.start();
  tone.start();
  for(let i=0;i<10;i++){
    paint.fillStyle='#102842';paint.fillRect(0,0,240,144);
    paint.fillStyle='#f6d65a';paint.fillRect((i*41)%160,0,80,144);
    if(!voice)tone.frequency.value=[135,700,207,964,320,1150,155,819,301,1302][i];
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  recorder.stop();
  silent.stop();
  await Promise.all([stopped,finished]);
  stream.getTracks().forEach(track=>track.stop());
  await ctx.close();
  return Promise.all([chunks,frames].map(async parts=>Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()))));
}
async function test(){
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--autoplay-policy=no-user-gesture-required']});
  try{
    ctx.setDefaultTimeout(8000);
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    await ui.goto('chrome-extension://'+id+'/options.html#increment');
    await ui.waitForSelector('#videoDedupe input:checked');
    await ui.waitForSelector('#speechDedupe input:checked');
    await ui.waitForSelector('#localSpeech input:not(:checked)');
    const save=patch=>ui.evaluate(p=>chrome.storage.local.set(p),patch);
    await save({language:'en',xSemantic:'off',profilesEnabled:false});
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const tab=await ui.evaluate(async()=>(await chrome.tabs.query({active:true,currentWindow:true}))[0].id);
    const send=type=>ui.evaluate(([id,type])=>chrome.tabs.sendMessage(id,{type}),[tab,type]);
    const stats=()=>send('stats');
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'}));
    await p.goto('https://x.com/home');
    const wav=process.env.FEEDSIEVE_SPEECH_WAV;
    const [bytes,silent]=await p.evaluate(fixture,wav?Array.from(require('node:fs').readFileSync(wav)):null);
    const contrast=process.env.FEEDSIEVE_OTHER_WAV;
    const other=contrast?(await p.evaluate(fixture,Array.from(require('node:fs').readFileSync(contrast))))[0]:null;
    async function load(site,texts,subtitles=[]){
      await p.goto(site==='x'?'https://x.com/home':'https://www.instagram.com/');
      await p.evaluate(async ({site,bytes,texts,subtitles,other})=>{
        const main=document.querySelector('main');
        for(const [i,text] of texts.entries()){
          const post=document.createElement('article');
          post.id='post'+i;
          if(site==='x'){
            post.dataset.testid='tweet';
            post.innerHTML='<a href="/lab/status/'+(i+11)+'">@lab</a><div data-testid="tweetText">'+text+'</div>';
          }else post.innerHTML='<a href="/p/clip'+i+'/"><time></time></a><h1>'+text+'</h1>';
          const v=document.createElement('video');
          v.width=200;v.height=120;v.muted=true;
          const content=other && i===2?other:bytes;
          v.src=URL.createObjectURL(new Blob([new Uint8Array(content)],{type:'video/webm'}));
          if(subtitles[i]){
            const tr=v.addTextTrack('subtitles');
            tr.mode='hidden';
            tr.addCue(new VTTCue(0,4.8,subtitles[i]));
          }
          post.appendChild(v);main.appendChild(post);
          await new Promise((resolve,reject)=>{v.onloadeddata=resolve;v.onerror=()=>reject(Error(v.error.message))});
          if(!Number.isFinite(v.duration)){
            const seek=time=>new Promise(resolve=>{v.onseeked=resolve;v.currentTime=time});
            await seek(1000);await seek(0);
          }
          if(!Number.isFinite(v.duration))throw Error('Unknown test video duration');
        }
      },{site,bytes:subtitles.length?silent:bytes,texts,subtitles,other:site==='instagram'?other:null});
      await p.waitForTimeout(250);
    }
    const play=async i=>{
      await p.locator('#post'+i+' video').evaluate(v=>v.play());
      await p.waitForFunction(i=>{
        const v=document.querySelector('#post'+i+' video');
        return v.ended || v.paused;
      },i);
      await p.waitForTimeout(350);
    };
    const original='This interview looks at chips and the future of software in the data center.';
    await load('x',[original,original,'New information 41%']);
    assert.equal((await stats()).mediaCached,0);
    await play(0);
    assert.equal((await stats()).mediaCached,1);
    await play(1);
    const result=await stats();
    assert.equal(result.mediaMatches,1);
    assert.equal(result.folded,1);
    assert.equal(await p.locator('[data-feedsieve-folded]').getAttribute('id'),'post1');
    await play(2);
    assert.equal((await stats()).folded,1);
    assert.equal((await stats()).mediaMatches,2);
    await save({xMode:'mark'});await p.waitForTimeout(250);
    assert.equal((await stats()).folded,0);
    assert.equal((await stats()).mediaMatches,2);
    assert(await send('resetX'));
    assert.equal((await stats()).mediaCached,0);
    console.log('PASS real X playback, commentary, marking, counts and reset');
    await save({xMode:'fold',videoDedupe:false});
    await load('instagram',other?['','','']:['','']);
    await play(0);await play(1);
    assert.equal((await stats()).mediaMatches,1);
    assert.equal((await stats()).folded,0);
    if(other){
      await play(2);
      assert.equal((await stats()).mediaMatches,1);
      console.log('PASS different speech from same voice');
    }
    console.log('PASS Instagram audio-only fingerprint without hiding');
    await save({speechDedupe:false,videoDedupe:true});
    await load('instagram',['','']);
    await play(0);await play(1);
    assert.equal((await stats()).folded,1);
    console.log('PASS Instagram frames without audio');
    await save({speechDedupe:true,videoDedupe:false,xSemantic:'balanced'});
    await load('instagram',['',''],[q[0],q[1]]);
    await play(0);await play(1);
    assert.equal((await stats()).mediaMatches,1);
    await save({speechDedupe:false});await p.waitForTimeout(300);
    assert.equal((await stats()).mediaCached,0);
    assert.deepEqual(errors,[]);
    console.log('PASS translated subtitles on silent videos, controls and cleanup');
  }finally{await ctx.close()}
}
test().catch(err=>{console.error(err);process.exitCode=1});
