// Bounded, per-tab comparisons. No seek, download, microphone or raw recording.
(() => {
  'use strict';
  const F=FeedSieve,{t}=FeedSieveI18n;
  if(F.key && F.key!=='x' && F.key!=='instagram')return;
  const W=12,H=9,MAX=48,TTL=30*60*1000;
  // Spatial luminance plus temporal changes. A logo, title card or stationary
  // interview composition is not enough evidence by itself.
  function frame(rgba){
    const gray=new Uint8Array(W*H);
    let lo=255,hi=0;
    for(let i=0;i<gray.length;i++){
      const j=i*4,y=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2])>>8;
      gray[i]=y;
      lo=Math.min(lo,y);hi=Math.max(hi,y);
    }
    return hi-lo>=24?gray:null;
  }
  function distance(a,b){
    let sum=0;
    for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
    return sum/a.length;
  }
  function visual(a,b){
    let count=0,hits=0,motion=0,last;
    for(let i=0;i<8;i++){
      const x=a[i],y=b[i];
      if(!x || !y)continue;
      count++;
      if(distance(x,y)<=8)hits++;
      if(last && distance(last[0],x)>=6 && distance(last[1],y)>=6)motion++;
      last=[x,y];
    }
    return count>=6 && hits>=count-1 && motion>=3;
  }
  // Relative band levels discard playback gain. Ignore silent/flat windows.
  const edges=[80,150,230,330,460,610,800,1040,1340,1740,2230,2890,3730,4820,6200,8000];
  function spectrum(bins,hz){
    const bands=new Uint8Array(edges.length-1);
    let peak=0,low=255;
    for(let i=0;i<bands.length;i++){
      let value=0;
      for(let j=Math.round(edges[i]/hz);j<Math.round(edges[i+1]/hz) && j<bins.length;j++)
        value=Math.max(value,bins[j]);
      bands[i]=value;
      peak=Math.max(peak,value);low=Math.min(low,value);
    }
    if(peak<60 || peak-low<30)return null;
    for(let i=0;i<bands.length;i++)bands[i]=Math.min(140,peak-bands[i]);
    return bands;
  }
  function acoustic(a,b){
    let enough=false;
    for(const shift of [0,-1,1]){
      let count=0,hits=0,motion=0,total=0,prior;
      for(let i=0;i<a.length;i++){
        const x=a[i],y=b[i+shift];
        if(!x || !y)continue;
        const delta=distance(x,y);
        total+=delta;
        if(delta<17)hits++;
        if(prior && distance(prior[0],x)>8 && distance(prior[1],y)>8)motion++;
        prior=[x,y];count++;
      }
      if(count<12)continue;
      enough=true;
      if(motion>=5 && hits>=count*.8 && total/count<=10)return true;
    }
    return enough?false:null;
  }
  function compare(a,b){
    const sameDuration=Math.abs(a.duration-b.duration)<=Math.min(1.25,a.duration*.05);
    const frames=visual(a.frames,b.frames);
    const sound=acoustic(a.sound,b.sound);
    const captions=!!a.cues && a.cues===b.cues;
    const similar=!captions && a.vec && b.vec && a.figures===b.figures && F.X.cosine(a.vec,b.vec)>=.93;
    if(!frames && !sound && !captions && !similar)return;
    const conflict=(a.cues || b.cues) && !captions;
    // On long clips, an identical intro alone must never hide the rest.
    const later=a.duration<=7 && b.duration<=7 || [8,9].every(i=>
      a.frames[i] && b.frames[i] && distance(a.frames[i],b.frames[i])<=8);
    let precise=0;
    if(frames)for(let i=0;i<8;i++){
      if(a.frames[i] && b.frames[i] && distance(a.frames[i],b.frames[i])<4)precise++;
    }
    const fold=!!(sameDuration && later && frames && sound!==false && !conflict &&
      a.copy===b.copy && !a.partial && !b.partial &&
      (sound || (captions && !a.spoken && !b.spoken) ||
        (precise>=7 && !a.sound.some(Boolean) && !b.sound.some(Boolean))));
    const words=a.spoken || b.spoken;
    const badge=frames?(sound?'画面和音轨重复':'画面重复'):sound?'音轨重复':
      words?(captions?'语音内容重复':'语音内容相近'):(captions?'字幕重复':'字幕语义相近');
    return {badge,fold,score:(frames?4:0)+(sound?2:0)+(captions?1:0)+(fold?8:0)};
  }
  function captionsOf(video){
    for(const track of video.textTracks){
      if(!['captions','subtitles'].includes(track.kind) || !track.cues?.length)continue;
      const lines=[];
      for(let i=0;i<Math.min(12,track.cues.length);i++){
        const cue=track.cues[i];
        if(cue.startTime>30)break;
        if(cue.text)lines.push(cue.text.slice(0,300));
      }
      const text=lines.join(' ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,600);
      if(text.replace(/\s/g,'').length>=16 && /\p{L}/u.test(text))return text;
    }
  }
  // Never attach a MediaElementSource to the page's player: it would reroute
  // playback. Read only a disposable copy of the currently playing audio track.
  function audioReader(video){
    let stream,ctx,analyser;
    function close(){
      stream?.getTracks().forEach(track=>track.stop());
      if(ctx && ctx.state!=='closed')ctx.close().catch(()=>{});
    }
    try{
      if(!video.captureStream || video.srcObject || video.mediaKeys)return;
      stream=video.captureStream();
      stream.getVideoTracks().forEach(track=>track.stop());
      const [audio]=stream.getAudioTracks();
      if(!audio){close();return;}
      ctx=new AudioContext({latencyHint:'playback'});
      if(ctx.state==='suspended'){close();return 'suspended';}
      analyser=ctx.createAnalyser();
      analyser.fftSize=8192;
      analyser.smoothingTimeConstant=0;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const bins=new Uint8Array(analyser.frequencyBinCount);
      return {audio,close,read(){
        if(ctx.state!=='running'||audio.muted || audio.readyState!=='live')return null;
        analyser.getByteFrequencyData(bins);
        return spectrum(bins,ctx.sampleRate/analyser.fftSize);
      }};
    }catch{close()}
  }
  // Optional, offline only. Desktop Chromium supports explicit audio tracks
  // before processLocally. Never call start() without a live player track.
  async function transcribe(s,isCurrent){
    const SR=globalThis.SpeechRecognition,track=s.sound?.audio;
    if(!SR?.available || !('processLocally' in SR.prototype) || !track ||
       !navigator.userAgentData?.brands.some(b=>b.brand==='Chromium' && Number(b.version)>=139) ||
       navigator.userAgentData.mobile)return;
    const lang=/\p{Script=Han}/u.test(s.b.row.item.text)?'zh-CN':'en-US';
    try{
      if(await SR.available({langs:[lang],processLocally:true})!=='available' ||
         !isCurrent() || s.r.cues || track.kind!=='audio' || track.readyState!=='live')return;
      const recognizer=new SR();
      recognizer.processLocally=true;
      if(recognizer.processLocally!==true)return;
      recognizer.lang=lang;
      recognizer.interimResults=true;
      recognizer.onresult=e=>{
        if(isCurrent())s.words=e.results[0]?.[0]?.transcript?.trim().slice(0,600);
      };
      s.recognizer=recognizer;
      recognizer.start(track);
      s.deadline=setTimeout(()=>endSpeech(s),6500);
    }catch{/* Local recognition is optional. No server fallback. */}
  }
  function endSpeech(s){
    clearTimeout(s.deadline);
    if(!s.recognizer)return;
    s.recognizer.onresult=null;
    try{s.recognizer.abort()}catch{}
    s.recognizer=null;
  }
  function frameTime(r){
    if(r.next<8)return (r.next+.45)*Math.min(r.duration,6)/8;
    // Even a short clip can share an intro. Check beyond the six-second window.
    if(r.duration<=12)return 6+(r.duration-6)*(r.next===8 ? .25 : .7);
    return r.duration*(r.next===8 ? .55 : .72);
  }
  function create({schedule,send,active,signal}){
    const cache=new Map(),bindings=new Map();
    let config,session,seq=0,expiry,enabled=false;
    let waitingForGesture=false;
    const io=new IntersectionObserver(entries=>{
      for(const e of entries){
        const b=bindings.get(e.target);
        if(b)b.visible=e.isIntersecting && e.intersectionRatio>=.25;
      }
      select();
    },{threshold:[0,.25]});
    function stop(){
      if(!session)return;
      clearTimeout(session.timer);
      endSpeech(session);
      session.sound?.close();
      session=null;
    }
    function expire(){
      clearTimeout(expiry);
      const now=Date.now();
      for(const [key,r] of cache)if(now-r.at>=TTL)cache.delete(key);
      for(const b of bindings.values())if(b.record && cache.get(b.record.token)!==b.record)b.record=null;
      const first=cache.values().next().value;
      if(first)expiry=setTimeout(()=>{expire();schedule()},Math.max(1,first.at+TTL-now));
    }
    function clear(){
      stop();
      clearTimeout(expiry);
      cache.clear();
      for(const b of bindings.values())b.record=null;
    }
    function remove(row){
      const b=row.clip;
      if(!b)return;
      if(session?.b===b)stop();
      io.unobserve(b.video);
      bindings.delete(b.video);
      row.clip=null;
    }
    function configure(next){
      const on=next.enabled && !next.offSites.includes(F.key) && next.xMode!=='off' &&
        (next.videoDedupe || next.speechDedupe);
      if(!on || config?.videoDedupe!==next.videoDedupe || config?.speechDedupe!==next.speechDedupe ||
         config?.localSpeech!==next.localSpeech || config?.xSemantic!==next.xSemantic)clear();
      config=next;
      enabled=on;
      if(!on)for(const b of bindings.values())remove(b.row);
    }
    function watch(row){
      if(!enabled || /^\/(?:i\/(?:chat|messages)|messages|chat|direct)(?:\/|$)/i.test(location.pathname)){
        remove(row);
        return;
      }
      const videos=row.el.querySelectorAll('video');
      const video=videos.length===1?videos[0]:null;
      if(row.clip && (row.clip.video!==video || row.clip.src!==video?.currentSrc))remove(row);
      if(!video || row.clip || video.closest('form,[contenteditable="true"]'))return;
      if(bindings.has(video))remove(bindings.get(video).row);
      row.clip={row,video,src:video.currentSrc,visible:false,record:null};
      bindings.set(video,row.clip);
      io.observe(video);
    }
    function bestMatch(r){
      let best;
      for(const other of cache.values()){
        if(other.seq>=r.seq || other.token===r.token)continue;
        const m=compare(r,other);
        if(m && (!best || m.score>best.score))best=m;
      }
      if(best?.score!==r.match?.score || best?.badge!==r.match?.badge){
        r.match=best;
        schedule();
      }
    }
    function readCues(r,video,words){
      if(!config.speechDedupe || r.cues)return;
      const captions=captionsOf(video),text=captions || words;
      if(!text || text.replace(/\s/g,'').length<16)return;
      r.spoken=!captions;
      r.cues=F.rep.hash(F.norm(text));
      r.figures=F.rep.hash((text.match(/[+-]?\d+(?:[.,]\d+)*%?/g)||[]).join('|'));
      if(config.xSemantic!=='balanced' || !F.X.eligible({text}))return;
      send({type:'xEmbed',texts:[text]}).then(res=>{
        if(cache.get(r.token)!==r || !res?.vectors?.[0])return;
        r.vec=F.X.decode(res.vectors[0]);
        for(const item of cache.values())if(item.seq>=r.seq)bestMatch(item);
      }).catch(()=>{});
    }
    function bindRecord(b){
      const {video,row}=b,{item}=row;
      const token=item.token;
      const copy=F.rep.hash(JSON.stringify([F.norm(item.text),item.domains,item.links,item.quote?.id]));
      const r={token,seq:++seq,at:Date.now(),duration:video.duration,copy,
        partial:!!item.quote || /(?:…|\.\.\.)$/.test(item.text) ||
          !!row.el.querySelector('[data-testid="tweet-text-show-more-link"],[data-testid="quoteTweet"],[data-testid="cardPoll"],[data-testid="tweetPhoto"] img'),
        frames:Array(10).fill(null),sound:Array(24).fill(null),next:0};
      cache.delete(token);
      cache.set(token,r);
      if(cache.size>MAX)cache.delete(cache.keys().next().value);
      expire();
      b.record=r;
      if(cache.size===1)schedule();
      return r;
    }
    function playable(b){
      const v=b.video;
      return b.visible && v.isConnected && !v.paused && !v.ended && !v.seeking && !v.srcObject &&
        !v.mediaKeys && v.readyState>=2 && v.duration>=4 && Number.isFinite(v.duration) &&
        !b.row.item.ad && !b.row.last?.reason && !b.row.last?.pinned;
    }
    function select(){
      if(!enabled || signal.aborted)return;
      if(session && !document.hidden && playable(session.b))return;
      stop();
      if(document.hidden || !enabled || !active())return;
      for(const b of bindings.values()){
        const v=b.video;
        if(!playable(b))continue;
        if(b.src!==v.currentSrc){b.record=null;b.src=v.currentSrc;}
        const r=b.record||bindRecord(b);
        if(r.done || (r.next>=8 && v.currentTime<frameTime(r)))continue;
        session={b,r,last:-1,lastAt:performance.now()};
        sample();
        return;
      }
    }
    function sample(){
      if(!session || !active())return;
      const s=session,{b,r}=s,v=b.video;
      if(document.hidden || !playable(b) || b.src!==v.currentSrc || cache.get(r.token)!==r){stop();return;}
      const time=v.currentTime,span=Math.min(v.duration,6);
      // Aim for the same point in each audio window, correcting for timer
      // drift and playback speed. Avoid polling the whole video at frame rate.
      const step=span/24,slot=Math.floor(time/step+.05);
      const wait=((slot+1)*step-time)*1000/Math.max(.5,v.playbackRate||1);
      s.timer=setTimeout(sample,Math.min(300,Math.max(50,Math.round(wait))));
      if(time===s.last){
        if(performance.now()-s.lastAt>1500)stop();
        return;
      }
      s.last=time;
      s.lastAt=performance.now();
      if(r.next<8 && config.speechDedupe){
        const i=slot;
        if(i<24 && i>=0 && !r.sound[i]){
          // After an autoplay suspension, reuse the normal sampling ticks.
          // No extra timers or forced resume. A late start cannot yield 12 samples.
          if(s.sound===undefined && !r.skipAudio && (i<12 || r.sound.some(Boolean)) &&
             (!waitingForGesture || navigator.userActivation?.hasBeenActive)){
            waitingForGesture=false;
            const reader=audioReader(v);
            if(reader==='suspended'){
              waitingForGesture=!navigator.userActivation?.hasBeenActive;
              r.skipAudio=!waitingForGesture;
            }else s.sound=reader||null;
          }
          if(s.sound)r.sound[i]=s.sound.read();
        }
      }
      const at=frameTime(r);
      if(time<at)return;
      if(config.videoDedupe && !r.unreadable && time-at<.35){
        try{
          if(!s.ctx){
            const canvas=document.createElement('canvas');
            canvas.width=W;canvas.height=H;
            s.ctx=canvas.getContext('2d',{willReadFrequently:true});
          }
          s.ctx.drawImage(v,0,0,W,H);
          r.frames[r.next]=frame(s.ctx.getImageData(0,0,W,H).data);
        }catch{r.unreadable=true}
      }
      r.next++;
      if(r.next===1 || r.next===8)readCues(r,v,r.next===8?s.words:null);
      if(r.next===1 && config.speechDedupe && config.localSpeech && !r.cues && s.sound)
        void transcribe(s,()=>session===s && !document.hidden && !signal.aborted);
      if(r.next<8)return;
      r.done=r.duration<=7 || r.next===10 || !config.videoDedupe || r.unreadable;
      for(const item of cache.values())if(item.seq>=r.seq && item.next>=8)bestMatch(item);
      stop();
    }
    function onMedia(e){
      const b=bindings.get(e.target);
      if(!b)return;
      if(e.type==='emptied' || b.src!==b.video.currentSrc){
        if(session?.b===b)stop();
        if(b.record?.match)schedule();
        b.record=null;
        b.src=b.video.currentSrc;
      }
      if(e.type==='timeupdate' && (session || b.record?.done || !b.visible))return;
      select();
    }
    for(const type of ['playing','pause','ended','seeking','emptied','loadedmetadata','timeupdate'])
      document.addEventListener(type,onMedia,{capture:true,signal});
    document.addEventListener('visibilitychange',select,{signal});
    window.addEventListener('pagehide',stop,{signal});
    signal.addEventListener('abort',()=>{clear();io.disconnect();bindings.clear()},{once:true});
    function apply(row,result){
      const r=row.clip?.record,m=r?.match;
      if(!m || cache.get(r.token)!==r || result.reason || result.pinned || result.trail)return result;
      if(result.kind==='change' && result.badge!=='含媒体、引用或截断内容')return result;
      const fold=m.fold && config.xMode==='fold';
      return {...result,media:true,kind:m.fold?'repeat':'related',badge:m.badge,reason:fold?m.badge:'',
        note:t(m.fold?'多帧画面和时长匹配，未发现新增配文。':'仅部分线索匹配，已保留这条帖子。')};
    }
    return {configure,watch,remove,apply,clear,select,size:()=>cache.size};
  }
  F.media={create,frame,spectrum,compare,visual,acoustic};
})();
