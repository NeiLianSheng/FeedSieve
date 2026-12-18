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
    if(!recording()||!row.item||!row.last||row.last.manual)return;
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
  const hiddenPosts=new Set();
  const postRules=key==='x'?FeedSieveBlocks.create():null;
  let contextTarget,notice;
  function notify(message){
    notice?.remove();
    const el=notice=document.createElement('div');
    el.setAttribute('role','status');
    el.lang=FeedSieveI18n.language;
    el.textContent=message;
    el.style.cssText='position:fixed;z-index:2147483647;bottom:32px;left:50%;transform:translateX(-50%);padding:12px 20px;border-radius:12px;background:#20584c;color:white;font:14px/1.5 system-ui;pointer-events:none';
    document.body.append(el);
    setTimeout(()=>el.remove(),3000);
  }
  function capturePost(event){
    if(!event.isTrusted)return;
    contextTarget=null;
    if(!settings.enabled || settings.offSites.includes('x') ||
      event.target.closest?.('input,textarea,[contenteditable="true"]'))return;
    // Never suppress Chrome's own menu. Keep only a short-lived identity, not a DOM node.
    if(scheduled || url!==location.href)refresh();
    const row=rows.get(event.composedPath().find(node=>rows.has(node)));
    if(row){
      const link=event.target.closest?.('a[href]');
      const domain=FeedSieveBlocks.linkDomain(link);
      contextTarget={token:row.item.token,url,at:Date.now(),domain,
        unresolved:link?.hostname==='t.co' && !domain};
    }
  }
  async function setHidden(row,hide){
    const {token}=row.item;
    if(!row.el.isConnected || rows.get(row.el)!==row)return;
    if(chrome.extension.inIncognitoContext || typeof token==='symbol'){
      if(hide){
        hiddenPosts.add(token);
        if(chrome.extension.inIncognitoContext && hiddenPosts.size>500)hiddenPosts.delete(hiddenPosts.values().next().value);
      }
      else hiddenPosts.delete(token);
    }else{
      const saved=await chrome.runtime.sendMessage({type:'setXHidden',token,hide}).catch(()=>false);
      if(!saved)return notify(t('未能保存，请重试。'));
    }
    if(rows.get(row.el)===row)row.open=!hide;
    schedule();
  }
  async function setRule(rule,hide){
    let saved;
    if(chrome.extension.inIncognitoContext){
      const next=FeedSieveBlocks.change(postRules.list,rule,hide);
      if(next){postRules.replace(next);schedule();}
      saved=next?true:'limit';
    }else{
      saved=await chrome.runtime.sendMessage({type:'setXRule',rule,hide}).catch(()=>false);
    }
    if(saved==='limit')return notify(t('规则数量已达上限，请先在设置中移除旧规则。'));
    if(!saved)return notify(t('未能保存，请重试。'));
    notify(hide?FeedSieveBlocks.describe(rule):t('已撤销这条规则'));
  }
  function hideTarget({kind,selection}){
    const target=contextTarget;
    contextTarget=null;
    if(!settings.enabled || settings.offSites.includes('x'))return;
    if(!target)return notify(t('请在帖子上右击，再选择屏蔽。'));
    if(scheduled || url!==location.href)refresh();
    const row=Array.from(rows.values()).find(r=>r.item.token===target.token);
    if(!row || target.url!==location.href || Date.now()-target.at>60000)
      return notify(t('帖子已变化，请重新右击。'));
    if(kind==='post')return setHidden(row,true);
    const item=row.item;
    let value;
    if(kind==='author'){
      value=FeedSieve.X.handle(item.author);
      if(!value)return notify(t('未识别到这条帖子的作者。'));
    }else if(kind==='keyword'){
      value=selection?.replace(/\s+/g,' ').trim();
      if(!value || !FeedSieve.norm(item.text).includes(FeedSieve.norm(value)))
        return notify(t('请在主帖正文中选中文字后右击。'));
      if(selection.length>64)return notify(t('请选取不超过 64 个字符。'));
    }else if(kind==='domain'){
      const hosts=item.domains;
      if(target.unresolved || (target.domain && !hosts.includes(target.domain)) || !hosts.length)
        return notify(t('没有可识别的外部域名，请右击主帖中的外链。'));
      if(!target.domain && hosts.length!==1)return notify(t('帖子包含多个域名，请直接右击要屏蔽的链接。'));
      value=target.domain || hosts[0];
    }else if(kind==='similar'){
      value=item.text.trim();
      if(!value || value.length>600 || !FeedSieve.X.features({text:value}))
        return notify(t('正文过短或超过 600 字符，请改用关键词或单帖屏蔽。'));
    }else return;
    setRule({kind,value},true);
  }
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
    const limit=eco?1:3;
    // Share the existing inference budget and cache with explicit similarity rules.
    if(postRules && near.size)for(const text of postRules.samples.keys()){
      if(!vectors.has(text))selected.add(text);
      if(selected.size>=limit)break;
    }
    for(const el of near){
      if(selected.size>=limit)break;
      const r=rows.get(el);
      if(!r || !el.isConnected || (eco&&!r.visible) || !r.last || r.last.manual)continue;
      const useSample=postRules?.samples.size && !r.last.pinned;
      if(!useSample && (r.last.reason || r.last.kind==='repeat'))continue;
      const {text}=r.item;
      if(vectors.has(text) || !FeedSieve.X.eligible(useSample && r.item.extra?{text}:r.item))continue;
      selected.add(text);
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
        if(vectors.size>(eco?96:256)){
          for(const text of vectors.keys())if(!postRules?.samples.has(text)){vectors.delete(text);break;}
        }
      }
      modelStatus='ready';
      schedule();
    }catch{
      if(version===generation){
        modelStatus='error';
        retryAt=Date.now()+60000;
        publishStats();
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
  const attr='data-feedsieve-folded';
  // Count mounted cards, not notices or secondary nodes such as HN metadata.
  // A post opened temporarily has a notice but is no longer folded.
  function snapshotStats(){
    const stats={key,total:0,folded:0,split:0,repeats:0,changes:0,paths:0,semantic:0,modelStatus,cached:vectors.size};
    for(const [el,row] of rows){
      if(!el.isConnected)continue;
      stats.total++;
      if(el.getAttribute(attr)==='1')stats.folded++;
      const result=row.last;
      if(result?.split)stats.split++;
      if(result?.kind==='repeat')stats.repeats++;
      if(result?.semantic)stats.semantic++;
      if(result?.kind==='change')stats.changes++;
      if(result?.trail)stats.paths++;
    }
    return stats;
  }
  const subscribers=new Map();
  function publishStats(){
    if(!subscribers.size)return;
    const data=snapshotStats(), signature=JSON.stringify(data);
    for(const [port,previous] of subscribers){
      if(signature===previous)continue;
      try{port.postMessage(data);subscribers.set(port,signature);}
      catch{subscribers.delete(port);}
    }
  }
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='feedStats' || port.sender?.id!==chrome.runtime.id)return;
    subscribers.set(port,null);
    port.onDisconnect.addListener(()=>subscribers.delete(port));
    if(settings)publishStats();
  });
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
      <section><b></b><span></span><button type="button"></button><button type="button" hidden></button><button type="button"></button></section><p hidden></p>`;
    const [why,undo,toggle]=root.querySelectorAll('button');
    undo.onclick=()=>row.last?.rule?setRule(row.last.rule,false):setHidden(row,false);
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
    return {host,why,undo,toggle,detail,label,brand:root.querySelector('b')};
  }
  function render(row,result) {
    const {el,item}=row;
    const {reason,note,split,match,badge,trail}=result;
    if(result.manual && (!row.last?.manual || row.last.rule!==result.rule))row.open=false;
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
    v.label.title=result.manual?v.label.textContent:'';
    if(result.manual){
      v.undo.textContent=result.rule?t('撤销规则'):t('撤销屏蔽');
    }
    if(v.host.lang!==FeedSieveI18n.language){
      v.host.lang=FeedSieveI18n.language;
      v.brand.textContent=t('净读');
      v.why.textContent=t(v.detail.hidden?'查看理由':'收起理由');
      v.why.setAttribute('aria-expanded',String(!v.detail.hidden));
    }
    v.why.hidden=!note;
    v.undo.hidden=!result.manual;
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
  }
  function detach(row,remember) {
    if(typeof row.item.token==='symbol')hiddenPosts.delete(row.item.token);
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
    for (const el of nodes) {
      let row=rows.get(el);
      if (!row || changed || dirty.has(el) || key==='hn' || key==='substack') {
        const item=adapter.read(el);
        const sameContent=row && !changed && ['id','text','author','meta'].every(k=>row.item[k]===item[k]);
        if(key==='x' && !item.token){
          item.token=sameContent && typeof row.item.token==='symbol'?row.item.token:Symbol();
        }
        if (row && (!sameContent || item.token!==row.item.token)) {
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
    publishStats();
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
      let parent=rows.has(el)?el:el.closest(adapter.selector);
      if((key==='substack'&&!parent) || (key==='x' && parent && !rows.has(parent))){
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
    if(stream) timeline=FeedSieve.X.timeline(key==='x'?{...next,hiddenPosts,postRules}:next,key);
    observer.disconnect();
    refresh();
    if (settings.enabled && !settings.offSites.includes(key)) observer.observe(document.documentElement,{
      subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['post-title','author','promoted','is-promoted','href','data-author','data-testid',
        ...(key==='x'?['role','lang','dir','aria-haspopup','data-expanded-url','title']:[])]
    });
  }
  const persistPosts=key==='x' && !chrome.extension.inIncognitoContext;
  chrome.storage.local.get(persistPosts?{...defaults,xHidden:[],xRules:[]}:defaults).then(next=>{
    if(persistPosts){
      postRules.replace(next.xRules);
      delete next.xRules;
      for(const token of next.xHidden)hiddenPosts.add(token);
      delete next.xHidden;
    }
    if(key==='x')window.addEventListener('contextmenu',capturePost,true);
    FeedSieveI18n.set(next.language);
    configure(next);
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      if(persistPosts && changes.xRules){
        postRules.replace(changes.xRules.newValue||[]);
        schedule();
      }
      if(persistPosts && changes.xHidden){
        for(const token of hiddenPosts)if(typeof token==='string')hiddenPosts.delete(token);
        for(const token of changes.xHidden.newValue||[])hiddenPosts.add(token);
        schedule();
      }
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
      if(Object.keys(changes).some(k=>!['language','savedSources','interests','profilesEnabled','halfLife','xHidden','xRules'].includes(k)))chrome.storage.local.get(defaults).then(configure);
    });
    chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
      if (msg.type==='stats') respond(snapshotStats());
      if(msg.type==='hideXPost' && key==='x' && sender.id===chrome.runtime.id){
        hideTarget(msg);
        respond(true);
      }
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
