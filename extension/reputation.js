(() => {
  'use strict';
  const F=FeedSieve;
  const limits={days:90,sources:320,events:64,perDay:8};
  const DAY=86400000;
  function day(t=new Date()){
    return Math.floor(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/DAY);
  }
  const date=d=>new Date(d*DAY).toISOString().slice(0,10);
  // Non-cryptographic fingerprints for matching only, not anonymization.
  function hash(s){
    let a=2166136261,b=0x9e3779b9;
    for(let i=0;i<s.length;i++){
      const c=s.charCodeAt(i);
      a=Math.imul(a^c,16777619);
      b=Math.imul(b^c,2246822519);
    }
    return (a>>>0).toString(36)+'.'+(b>>>0).toString(36);
  }
  function keywords(config,site){
    const terms=new Set(config.interests.map(F.norm));
    const add=o=>{
      if((o.site||'x')===site)for(const w of o.topics.split(/[,，]/))terms.add(F.norm(w));
    };
    config.xEdges.forEach(add);
    config.opinions.forEach(add);
    for(const p of config.peers)if(p.enabled && (site==='x'?p.xSource:p.subSource))p.list.forEach(add);
    return [...terms].filter(Boolean).slice(0,512).map(t=>[t,hash(t)]);
  }
  // Pairwise comparisons retain 192 bits instead of 384 floating-point values.
  function sketch(vector){
    const bits=new Uint32Array(6);
    for(let i=0;i<192;i++)if(vector[i]>vector[i+192]) bits[i>>>5]|=1<<(i%32);
    return Array.from(bits);
  }
  function similar(left,right){
    let count=0;
    for(let i=0;i<6;i++){
      let x=left[i]^right[i];
      while(x){if(++count>16)return false;x&=x-1;}
    }
    return true;
  }
  function entry(record,terms,raw,features,vector){
    const s=record;
    if(!s || !['x','substack'].includes(s.site))return;
    const author=s.source.slice(s.site.length+1);
    if(!F.X.identity(s.site,author))return;
    const text=F.norm(raw??s.text);
    if(!s.rejected && !s.repeat && text.length<8)return;
    const post=hash(s.site==='x'?s.href.split('/').pop():s.href);
    const tags=[];
    for(const [t,id] of terms)if(text.includes(t)){
      tags.push(id);
      if(tags.length===8)break;
    }
    const kind=s.rejected?'blocked':s.repeat?'repeat':'kept';
    const body=features&&!features.extra?hash(features.core+'\n'+features.links):text?hash(text):'';
    const event={post,body,tags,kind,data:!!s.data,change:!!s.change};
    if(vector && features && !features.extra && kind==='kept'){
      event.bits=sketch(vector);
      const trend=features.core.match(/涨|降|提高|提升|上升|下降|减少|增加|降低|关闭|开放|\b(?:rise|rose|fell|fall|increase\w*|decrease\w*|open\w*|clos\w*|drop\w*)\b/gi);
      event.guard=hash(JSON.stringify([features.nums,features.links,features.signals,features.names,trend]));
    }
    return {site:s.site,id:s.source,name:s.name.slice(0,90),event};
  }
  function prune(p,today){
    p.events=p.events.filter(e=>e.day>today-limits.days);
    p.last=p.events.at(-1)?.day??-1;
    return p;
  }
  function append(p,s,today){
    const e=s.event;
    // A rediscovered post retains its original date. A late semantic rejection
    // can downgrade it on that same day, never turn it into a second exposure.
    const existing=p.events.find(v=>v.post===e.post);
    if(existing){
      if(existing.day!==today)return false;
      if(existing.kind==='kept' && e.kind!=='kept'){
        existing.kind=e.kind;
        return true;
      }
      return false;
    }
    const events=p.events;
    if(events.length>=limits.perDay && events[events.length-limits.perDay].day===today)return false;
    const copy={...e,day:today};
    if(copy.kind==='kept' && !copy.change){
      for(const v of events){
        if(v.kind==='blocked')continue;
        if(copy.body && v.body===copy.body || (v.day<today && v.bits && copy.bits &&
          v.guard===copy.guard && similar(v.bits,copy.bits))){
          copy.kind='repeat';break;
        }
      }
    }
    events.push(copy);
    if(events.length>limits.events)events.shift();
    p.last=today;
    return true;
  }
  function fresh(s){return {site:s.site,id:s.id,name:s.name,events:[],last:-1};}
  function mutedAuthors(c){
    return new Set(c.opinions.filter(o=>o.vote==='mute'&&!o.topics.trim())
      .map(o=>o.site+':'+F.X.identity(o.site,o.author)));
  }
  function context(c,today=day()){
    const graphs={},terms={};
    for(const site of ['x','substack']){
      graphs[site]=F.X.graph(c,site);
      terms[site]=keywords(c,site);
    }
    const interests=c.interests.map(w=>hash(F.norm(w)));
    const muted=mutedAuthors(c);
    const days=[7,14,30].includes(c.halfLife)?c.halfLife:14;
    return {c,graphs,terms,muted,interests,today,days};
  }
  function summarize(p,ctx){
    const {today,days,graphs,interests}=ctx;
    const author=p.id.slice(p.site.length+1);
    const profile=p.site==='x'?'https://x.com/'+author:
      author.startsWith('@')?'https://substack.com/'+author:'https://'+author+'/';
    if(!F.discovery.safe(profile,p.site))return;
    let mass=0,useful=0,kept=0,blocked=0,duplicates=0,data=0,updates=0,hits=0,last=-1;
    let material=0,gain=0,bonus=0,matched=0,route=null;
    const byDay=new Map(), paths=new Map();
    for(const e of p.events){
      const age=today-e.day;
      if(age<0||age>=limits.days)continue;
      last=Math.max(last,e.day);
      if(!byDay.has(e.day))byDay.set(e.day,{day:e.day,total:0,kept:0});
      const bucket=byDay.get(e.day);
      bucket.total++;
      // Reduce the influence of bursts after three observations per day.
      const weight=Math.pow(.5,age/days)/Math.max(1,Math.ceil(bucket.total/3));
      mass+=weight;
      if(e.kind==='blocked'){blocked++;continue;}
      if(e.kind==='repeat'){duplicates++;continue;}
      kept++;bucket.kept++;useful+=weight;
      if(e.data){data++;material+=weight;}
      if(e.change){updates++;gain+=weight;}
      if(e.tags.some(v=>interests.includes(v))){hits++;matched+=weight;}
      const k=e.tags.join(',');
      if(!paths.has(k))paths.set(k,graphs[p.site]({author,topicMatch:{includes:w=>e.tags.includes(hash(w))}}));
      const path=paths.get(k);
      if(path){
        bonus+=weight/[0,1,2,4][path.hops];
        if(!route||path.hops<route.hops)route=path;
      }
    }
    if(last<0)return;
    const series=[...byDay.values()];
    const active=series.filter(d=>d.kept>0).length;
    // Regularization limits the impact of sparse or stale evidence. Trust cannot
    // outweigh a history dominated by filtered posts or repeated claims.
    const rate=(useful+1.5)/(mass+3);
    const score=Math.round(100*(.56*rate+(.14*material+.14*gain+.10*bonus+.06*matched)/(mass+2)));
    const hold=ctx.muted.has(p.id)?'该来源已被你屏蔽':
      today-last>=45?'最近 45 天没有新样本':
      active<2?'需要在至少两天看到不同的保留内容':
      kept<3?'还需要积累至少 3 条不同的保留内容':
      useful<1.5?'近期保留内容权重不足':
      rate<.55?'近期重复或过滤内容占比较高':
      material+gain+matched+bonus<.45?'近期缺少资料、增量、兴趣或信任线索':'';
    const ready=!hold;
    return {id:p.id,site:p.site,name:p.name,profile,last,age:today-last,score,ready,
      total:kept+blocked+duplicates,count:kept,days:series.length,active,duplicates,blocked,data,
      updates,hits,route:route?.names,series,mass,rate,hold,muted:ctx.muted.has(p.id)};
  }
  function combine(live,stored,c,today=day()){
    const ctx=stored.some(p=>p.events)?context(c,today):{muted:mutedAuthors(c)};
    const base=F.discovery.rank(live,c.interests);
    const index=new Map(base.map(s=>[s.id,s]));
    const histories=[],ranked=[];
    for(const p of stored){
      const history=p.events?summarize(p,ctx):p;
      if(!history)continue;
      histories.push(history);
      if(!c.profilesEnabled || !c.enabled || c.offSites.includes(p.site))continue;
      const s=index.get(p.id);
      if(history.muted){index.delete(p.id);continue;}
      if(s)s.history=history;
      if(history.days<2)continue;
      if(!s && (!history.ready || (c.interests.length&&!history.hits)))continue;
      // Use the persistent estimate once, without adding live counts to it.
      // Current-page samples provide links; they are never extra historical votes.
      const row=s||{id:p.id,name:p.name,site:p.site,profile:history.profile,
        reasons:[FeedSieveI18n.t('来自跨天档案，本次没有匹配的代表文章')],samples:[],history};
      row.ready=history.ready && (!s || s.count/s.total>=.5);
      row.score=history.score;
      index.set(p.id,row);
    }
    for(const s of index.values()){
      if(!ctx.muted.has(s.id) && !c.offSites.includes(s.site) && c.enabled){
        if(c.profilesEnabled && (!s.history||s.history.days<2))s.score=s.score*.68;
        ranked.push(s);
      }
    }
    const order=(a,b)=>Number(!!b.ready)-Number(!!a.ready)||b.score-a.score||a.name.localeCompare(b.name);
    return {ranked:ranked.sort(order),histories:histories.sort(order)};
  }
  F.rep={day,date,limits,keywords,entry,prune,append,fresh,context,summarize,combine,hash};
})();
