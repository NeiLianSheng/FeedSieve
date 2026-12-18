(() => {
  'use strict';
  const {adapter,key,defaults,evaluate}=FeedSieve;
  if (!adapter) return;
  const {t}=FeedSieveI18n;
  const stream=key==='x'||key==='substack';
  // Reuse existing classification results. No embedding request is made for a profile.
  const cards=new WeakMap(), watching=new Set(), pending=new Map();
  let profileTimer,writeTimer,profileTerms=[];
  function recording(){
    return stream && !chrome.extension.inIncognitoContext && settings?.profilesEnabled && settings.enabled &&
      !settings.offSites.includes(key) && !/^\/(?:i\/(?:chat|messages)|messages|chat|publish|settings|account)(?:\/|$)/i.test(location.pathname);
  }
  function flush(){
    clearTimeout(writeTimer);
    writeTimer=null;
    if(!recording()){pending.clear();return;}
    if(!pending.size)return;
    const entries=[...pending.values()].slice(0,40);
    for(const e of entries)pending.delete(e.id+'/'+e.event.post);
    chrome.runtime.sendMessage({type:'profiles',op:'write',entries}).catch(()=>{});
    if(pending.size)writeTimer=setTimeout(flush,500);
  }
  function logRow(row){
    if(!recording()||!row.item||!row.last)return;
    const sample=FeedSieve.discovery.snapshot(key,row.item,row.last);
    const record=FeedSieve.rep.entry(sample,profileTerms,row.item.text,FeedSieve.X.features(row.item),vectors.get(row.item.text));
    if(!record)return;
    const k=record.id+'/'+record.event.post;
    pending.set(k,record);
    row.logged=record.event.kind;
    if(pending.size>=32)flush();
    else if(!writeTimer)writeTimer=setTimeout(flush,2500);
  }
  function tick(){
    profileTimer=null;
    if(!recording() || document.hidden){watching.clear();return;}
    const now=performance.now();
    for(const row of watching){
      if(!row.el.isConnected || !(row.visible||row.noticeVisible)){watching.delete(row);continue;}
      if(now-row.start<1200)continue;
      const wait=shouldRun() && !row.last?.reason && row.last?.kind!=='repeat' &&
        FeedSieve.X.eligible(row.item) && !vectors.has(row.item.text) && now-row.start<4500;
      if(wait)continue;
      watching.delete(row);
      row.observed=true;
      logRow(row);
    }
    if(watching.size)profileTimer=setTimeout(tick,450);
  }
  function watch(row){
    if(!recording() || document.hidden || !(row.visible||row.noticeVisible)){
      watching.delete(row);return;
    }
    if(row.observed || watching.has(row))return;
    row.start=performance.now();
    watching.add(row);
    if(!profileTimer)profileTimer=setTimeout(tick,1250);
  }
  if(stream){
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){watching.clear();flush();}
      else for(const row of rows.values())watch(row);
    });
    addEventListener('pagehide',flush);
  }
  const recent=new Map();
  const rows=new Map(), dirty=new Set(), hosts=new WeakSet();
  const vectors=new Map(), near=new Set();
  let generation=0, embedding=false, semanticTimer, modelStatus='idle', retryAt=0;
  const proximity=stream?new IntersectionObserver(entries=>{
    for(const e of entries) {
      if(e.isIntersecting && rows.has(e.target))near.add(e.target);
      else near.delete(e.target);
    }
    queueSemantic();
  },{rootMargin:'300px 0px'}):null;
  function resetSemantic(){
    generation++;
    vectors.clear();
    clearTimeout(semanticTimer);
    semanticTimer=null;
    modelStatus='idle';
    retryAt=0;
  }
  function shouldRun(){
    return stream && settings?.enabled && !settings.offSites.includes(key) && settings.xMode!=='off'
      && settings.xSemantic!=='off' && !document.hidden;
  }
  function queueSemantic(delay=160){
    if(!shouldRun() || embedding || semanticTimer || retryAt>Date.now())return;
    semanticTimer=setTimeout(infer,delay);
  }
  async function infer(){
    semanticTimer=null;
    if(!shouldRun() || embedding)return;
    const eco=settings.xSemantic==='eco';
    const selected=new Set();
    for(const el of near){
      const r=rows.get(el);
      if(!r || !el.isConnected || (eco&&!r.visible) || !r.last || r.last.reason || r.last.kind==='repeat')continue;
      const {text}=r.item;
      if(vectors.has(text) || !FeedSieve.X.eligible(r.item))continue;
      selected.add(text);
      if(selected.size>=(eco?1:3))break;
    }
    if(!selected.size)return;
    const texts=[...selected],version=generation;
    embedding=true;
    modelStatus='running';
    try{
      const res=await chrome.runtime.sendMessage({type:'xEmbed',texts});
      if(version!==generation || url!==location.href)return;
      if(res?.busy)return;
      if(!res?.vectors || res.vectors.length!==texts.length)throw Error('Model unavailable');
      for(let i=0;i<texts.length;i++) {
        vectors.set(texts[i],FeedSieve.X.decode(res.vectors[i]));
        if(vectors.size>(eco?96:256))vectors.delete(vectors.keys().next().value);
      }
      modelStatus='ready';
      schedule();
    }catch{
      if(version===generation){
        modelStatus='error';
        retryAt=Date.now()+60000;
      }
    }finally{
      embedding=false;
      queueSemantic(eco?450:150);
    }
  }
  if(stream){
    document.addEventListener('visibilitychange',()=>queueSemantic());
    addEventListener('scroll',()=>{
      if(!semanticTimer)return;
      clearTimeout(semanticTimer);
      semanticTimer=null;
      queueSemantic(220);
    },{passive:true});
  }
  let settings, judge, timeline, scheduled=false, url=location.href;
  const exposure=stream ? new IntersectionObserver(entries=>{
    for(const e of entries) {
      const row=rows.get(e.target)||cards.get(e.target);
      if(!row)continue;
      if(row.el===e.target){
        row.visible=e.isIntersecting;
        if(e.isIntersecting && !row.el.hasAttribute('data-feedsieve-folded'))row.viewed=true;
      }else row.noticeVisible=e.isIntersecting;
      watch(row);
    }
    queueSemantic();
  }) : null;
  let stats={total:0,folded:0,split:0};
  const attr='data-feedsieve-folded';
  function hide(el,flag) {
    if (!el) return;
    if (flag) el.setAttribute(attr,'1');
    else el.removeAttribute(attr);
  }
  function clear(row) {
    if(row.view){
      exposure?.unobserve(row.view.host);
      cards.delete(row.view.host);
      row.noticeVisible=false;
    }
    hide(row.el,false);
    hide(row.item.meta,false);
    row.view?.host.remove();
    row.view=null;
  }
  function makeView(row) {
    const table=key==='hn';
    const host=document.createElement(table?'tr':row.el.tagName==='LI'?'li':'div');
    hosts.add(host);
    host.style.cssText='list-style:none;min-width:0;max-width:100%;box-sizing:border-box;display:'+(table?'table-row':'block')+'!important';
    let mount=host;
    if (host.tagName==='LI') mount=host.appendChild(document.createElement('div'));
    if (table) {
      const td=host.insertCell();
      td.colSpan=3;
      mount=td.appendChild(document.createElement('div'));
    }
    const root=mount.attachShadow({mode:'closed'});
    root.innerHTML=`
      <style>
      :host {color-scheme:light dark}
      section{margin:5px 10px;padding:7px 11px;display:flex;align-items:center;gap:9px;background:#edf6f2;border-radius:9px;
        color:#39635a;font:13px/1.5 system-ui,"Microsoft YaHei",sans-serif;text-align:left}
      b{color:#096852;font-weight:600;white-space:nowrap}
      span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
      p{font:13px/1.65 system-ui,sans-serif;white-space:pre-line;word-break:break-word;
        margin:4px 12px;padding:7px 10px;background:#edf6f2;color:#39635a;border-radius:8px}
      button{font:inherit;white-space:nowrap;border:0;background:transparent;padding:2px 4px;color:#006953;cursor:pointer}
      a{display:inline-block;margin-top:5px;color:inherit;font-weight:600}
      button:hover{text-decoration:underline}
      @media(prefers-color-scheme:dark){section,p{background:#193631;color:#bad7cf}button,b{color:#82e0c4}}
      </style>
      <section><b></b><span></span><button type="button"></button><button type="button"></button></section><p hidden></p>`;
    const [why,toggle]=root.querySelectorAll('button');
    const detail=root.querySelector('p'), label=root.querySelector('span');
    root.addEventListener('click',e=>e.stopPropagation());
    why.onclick=()=>{
      detail.hidden=!detail.hidden;
      why.textContent=t(detail.hidden?'查看理由':'收起理由');
      why.setAttribute('aria-expanded',String(!detail.hidden));
    };
    toggle.onclick=()=>{
      row.open=!row.open;
      refresh();
    };
    return {host,why,toggle,detail,label,brand:root.querySelector('b')};
  }
  function render(row,result) {
    const {el,item}=row;
    const {reason,note,split,match,badge,trail}=result;
    row.last=result;
    if(row.observed && row.logged==='kept' && (reason || result.kind==='repeat' || item.ad))logRow(row);
    if (!reason && !note) {
      if (row.view) clear(row);
      row.open=false;
      return;
    }
    const v=row.view ||= makeView(row);
    if (el.previousElementSibling!==v.host) el.before(v.host);
    const folded=!!reason && !row.open;
    if(stream && folded && !cards.has(v.host)){
      cards.set(v.host,row);
      exposure.observe(v.host);
    }
    hide(el,folded);
    hide(item.meta,folded);
    v.label.textContent=[t(badge||reason),split?t('视角有分歧'):trail?t('{0} 级信任',trail.hops):note&&!badge?t('信任视角'):''].filter(Boolean).join(' · ');
    if(v.host.lang!==FeedSieveI18n.language){
      v.host.lang=FeedSieveI18n.language;
      v.brand.textContent=t('净读');
      v.why.textContent=t(v.detail.hidden?'查看理由':'收起理由');
      v.why.setAttribute('aria-expanded',String(!v.detail.hidden));
    }
    v.why.hidden=!note;
    const detailKey=JSON.stringify([v.host.lang,note,match?.id,match?.text,match?.author]);
    if(v.key!==detailKey){
      v.key=detailKey;
      v.detail.textContent=note;
      if(match){
        const excerpt=match.text.length>160?match.text.slice(0,160)+'…':match.text;
        v.detail.append(document.createTextNode('\n'+t('对照 {0}　{1}',match.publication||match.author||t('另一条内容'),excerpt)));
        const compareUrl=key==='substack'?FeedSieve.discovery.safe(match.id,'substack'):/^\d+$/.test(match.id)?'https://x.com/i/status/'+match.id:'';
        if(compareUrl){
          const link=document.createElement('a');
          link.href=compareUrl;
          link.target='_blank';
          link.rel='noopener noreferrer';
          link.textContent=t('打开对照原文 ↗');
          v.detail.append(document.createElement('br'),link);
        }
      }
    }
    v.toggle.hidden=!reason;
    v.toggle.textContent=t(folded?'展开':'重新折叠');
    v.toggle.setAttribute('aria-expanded',String(!folded));
    if (folded) stats.folded++;
    if (split) stats.split++;
    if(result.kind==='repeat') stats.repeats++;
    if(result.semantic) stats.semantic++;
    if(result.kind==='change') stats.changes++;
    if(trail) stats.paths++;
  }
  function detach(row,remember) {
    watching.delete(row);
    exposure?.unobserve(row.el);
    proximity?.unobserve(row.el);
    near.delete(row.el);
    if(stream && remember && row.viewed){
      const record=FeedSieve.discovery.snapshot(key,row.item,row.last);
      if(record){
        recent.set(record.href,{at:Date.now(),record});
        if(recent.size>200)recent.delete(recent.keys().next().value);
      }
    }
    if(remember && row.viewed && row.last && !row.last.reason && row.last.kind!=='repeat')
      timeline?.remember(row.item);
    clear(row);
  }
  function refresh() {
    scheduled=false;
    const changed=url!==location.href;
    url=location.href;
    if(changed) {timeline?.clear(); resetSemantic(); recent.clear();}
    for(const [id,r] of recent)if(Date.now()-r.at>1800000)recent.delete(id);
    const seen=new Set();
    const enabled=settings.enabled && !settings.offSites.includes(key);
    const nodes=enabled ? (adapter.cards?adapter.cards():Array.from(document.querySelectorAll(adapter.selector))) : [];
    const current=new Set(nodes);
    for (const [el,row] of rows) if (!current.has(el)) {
      detach(row,enabled && !changed);
      rows.delete(el);
    }
    stats={total:nodes.length,folded:0,split:0,repeats:0,changes:0,paths:0,semantic:0};
    for (const el of nodes) {
      let row=rows.get(el);
      if (!row || changed || dirty.has(el) || key==='hn' || key==='substack') {
        const item=adapter.read(el);
        if (row && (changed || ['id','text','author','meta'].some(k=>row.item[k]!==item[k]))) {
          detach(row,!changed && item.id!==row.item.id);
          row=null;
        }
        if (!row) {
          rows.set(el,row={el,open:false});
          exposure?.observe(el);
          proximity?.observe(el);
        }
        row.item=item;
      }
    }
    const batch=timeline?.analyze(nodes.map(el=>rows.get(el).item),vectors);
    nodes.forEach((el,i)=>{
      const row=rows.get(el);
      render(row,batch ? batch[i] : judge(row.item,seen));
    });
    dirty.clear();
    queueSemantic();
  }
  function schedule() {
    if (scheduled) return;
    scheduled=true;
    setTimeout(refresh,90);
  }
  const observer=new MutationObserver(records=>{
    if (url!==location.href) schedule();
    for (const r of records) {
      const el=r.target.nodeType===1 ? r.target : r.target.parentElement;
      if (!el || hosts.has(el)) continue;
      let parent=el.closest(adapter.selector);
      if(key==='substack'&&!parent){
        for(let p=el;p;p=p.parentElement)if(rows.has(p)){parent=p;break;}
      }
      if (parent) {
        dirty.add(parent);
        schedule();
      } else if (r.type==='childList') {
        for (const node of [...r.addedNodes,...r.removedNodes]) {
          if (node.nodeType===1 && (hosts.has(node) || rows.has(node) || node.matches(adapter.selector) ||
            node.querySelector(adapter.selector) || (key==='hn' && node.tagName==='TR'))) {schedule(); break;}
        }
      }
    }
  });
  function configure(next) {
    if(stream){
      if(!next.profilesEnabled || !next.enabled || next.offSites.includes(key)){
        watching.clear();pending.clear();
      }
      profileTerms=FeedSieve.rep.keywords(next,key);
    }
    resetSemantic();
    recent.clear();
    settings=next;
    judge=evaluate(next,key);
    if(stream) timeline=FeedSieve.X.timeline(next,key);
    observer.disconnect();
    refresh();
    if (settings.enabled && !settings.offSites.includes(key)) observer.observe(document.documentElement,{
      subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['post-title','author','promoted','is-promoted','href','data-author','data-testid']
    });
  }
  chrome.storage.local.get(defaults).then(next=>{
    FeedSieveI18n.set(next.language);
    configure(next);
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      if(changes.language){
        // Repaint existing rows without resetting the comparison history or vector cache.
        FeedSieveI18n.set(changes.language.newValue);
        schedule();
      }
      if(changes.profilesEnabled||changes.interests){
        if(changes.profilesEnabled)settings.profilesEnabled=!!changes.profilesEnabled.newValue;
        if(changes.interests)settings.interests=changes.interests.newValue||[];
        if(stream)profileTerms=FeedSieve.rep.keywords(settings,key);
        if(!recording()){watching.clear();pending.clear();}
        else if(changes.profilesEnabled)for(const row of rows.values())watch(row);
      }
      if(Object.keys(changes).some(k=>!['language','savedSources','interests','profilesEnabled','halfLife'].includes(k)))chrome.storage.local.get(defaults).then(configure);
    });
    chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
      if (msg.type==='stats') respond({...stats,key,modelStatus,cached:vectors.size});
      if(msg.type==='forgetProfile' && stream){
        for(const [k,v] of pending)if(v.id===msg.id)pending.delete(k);
        for(const r of rows.values())if(FeedSieve.discovery.snapshot(key,r.item,r.last)?.source===msg.id){
          watching.delete(r);r.observed=true;r.logged='ignored';
        }
        respond(true);
      }
      if (msg.type==='recommendations' && stream && settings.enabled && !settings.offSites.includes(key) && url===location.href &&
        !/^\/(?:i\/(?:chat|messages)|messages|chat|publish|settings|account)(?:\/|$)/i.test(location.pathname)){
        flush();
        const samples=Array.from(recent.values()).filter(r=>Date.now()-r.at<1800000).map(r=>r.record);
        for(const row of rows.values()){
          const sample=FeedSieve.discovery.snapshot(key,row.item,row.last);
          if(sample)samples.push(sample);
        }
        respond({key,samples:samples.slice(-400)});
      }
      if (msg.type==='resetX' && timeline) {
        timeline.clear();
        recent.clear();
        resetSemantic();
        refresh();
        respond(true);
      }
      if (msg.type==='authors') {
        const names=Array.from(rows.values(),row=>row.item.author).filter(a=>a && a.length<=80);
        respond({key,names:[...new Set(names)].slice(0,200)});
      }
    });
    addEventListener('hashchange',schedule);
    addEventListener('popstate',schedule);
    window.navigation?.addEventListener('navigatesuccess',schedule);
    setInterval(()=>{if(settings.peers.length || (timeline && settings.xMode!=='off')) schedule();},60000);
  });
})();
