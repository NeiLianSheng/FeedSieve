(() => {
  'use strict';
  const {adapter,key,defaults,evaluate}=FeedSieve;
  if (!adapter) return;
  const {t}=FeedSieveI18n;
  const stream=key==='x'||key==='substack';
  const v2tools=FeedSieve.createV2Tools?.(notify);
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
    if(!recording()||!row.item||!row.last||row.last.manual||row.last.learned)return;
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
  const postRules=FeedSieveBlocks.create(key);
  const scope=FeedSieveBlocks.scope(location.hostname);
  const rulesKey=scope+'Rules',hiddenKey=scope+'Hidden',learnedKey=scope+'Learned';
  let customWords=false,adFeed=false;
  const hasWebRules=()=>hiddenPosts.size || postRules.list.length || customWords;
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
    if(!settings.enabled || settings.offSites.includes(key) ||
      event.target.closest?.('input,textarea,[contenteditable="true"]'))return;
    // Never suppress Chrome's own menu. Keep only a short-lived identity, not a DOM node.
    if(key==='web'){
      adapter.target(event.target);
      for(const el of rows.keys())dirty.add(el);
      refresh();
    }else if(key==='instagram'){
      adapter.target(event.target);
      for(const node of event.composedPath())if(rows.has(node))dirty.add(node);
      refresh();
    }else if(scheduled || url!==location.href)refresh();
    const path=event.composedPath();
    const row=rows.get(path.find(node=>rows.has(node))) ||
      (key==='hn' && Array.from(rows.values()).find(r=>r.item.meta && path.includes(r.item.meta)));
    if(row){
      const link=event.target.closest?.('a[href]');
      const domain=FeedSieveBlocks.linkDomain(link,key);
      contextTarget={token:row.item.token,url,at:Date.now(),domain,
        unresolved:!!link && !domain && (link.hostname==='t.co' || (key==='instagram' && link.hostname!==location.hostname))};
    }
  }
  async function setHidden(row,hide){
    const item=row.item,{token}=item;
    if(!row.el.isConnected || rows.get(row.el)!==row)return;
    if(chrome.extension.inIncognitoContext || typeof token==='symbol'){
      if(hide){
        hiddenPosts.add(token);
        if(typeof token==='symbol')notify(t('没有稳定的帖子标识，仅在当前页面屏蔽。'));
        if(chrome.extension.inIncognitoContext && hiddenPosts.size>500)hiddenPosts.delete(hiddenPosts.values().next().value);
      }
      else hiddenPosts.delete(token);
    }else{
      const saved=await chrome.runtime.sendMessage({type:'setHidden',token,hide}).catch(()=>false);
      if(!saved)return notify(t('未能保存，请重试。'));
      if(hide && settings.learnManual && canLearn() && FeedSieve.X.learningKey(item)){
        manualQueue.set(token,item);
        if(manualQueue.size>12)manualQueue.delete(manualQueue.keys().next().value);
      }else manualQueue.delete(token);
    }
    if(rows.get(row.el)===row)row.open=!hide;
    schedule();
  }
  async function setRule(rule,hide){
    let saved;
    if(chrome.extension.inIncognitoContext){
      const next=FeedSieveBlocks.change(postRules.list,rule,hide,key);
      if(next){postRules.replace(next);schedule();}
      saved=next?true:'limit';
    }else{
      saved=await chrome.runtime.sendMessage({type:'setRule',rule,hide}).catch(()=>false);
    }
    if(saved==='limit')return notify(t('规则数量已达上限，请先在设置中移除旧规则。'));
    if(!saved)return notify(t('未能保存，请重试。'));
    notify(hide?FeedSieveBlocks.describe(rule):t('已撤销这条规则'));
  }
  function hideTarget({kind,selection}){
    const target=contextTarget;
    contextTarget=null;
    if(!settings.enabled || settings.offSites.includes(key))return notify(t('此页面已暂停过滤。'));
    if(!target)return notify(key==='web'?t('请右击正文、链接、图片或视频。'):t('请在帖子上右击，再选择屏蔽。'));
    if(key==='web'){
      for(const el of rows.keys())dirty.add(el);
      refresh();
    }else if(scheduled || url!==location.href)refresh();
    const row=Array.from(rows.values()).find(r=>r.item.token===target.token);
    if(!row || target.url!==location.href || Date.now()-target.at>60000)
      return notify(t('帖子已变化，请重新右击。'));
    if(kind==='post')return setHidden(row,true);
    const item=row.item;
    let value;
    if(kind==='author'){
      value=FeedSieveBlocks.handle(item.author,key);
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
  const manualQueue=new Map(), ruleExamples=new Map(), nearNotices=new Set(), ignoredSeeds=new Set();
  let savedExamples=[];
  function loadExamples(list){
    savedExamples=[];
    for(const sample of list.slice(-12)){
      try{
        const vec=FeedSieve.X.decode(sample.vector);
        if(vec)savedExamples.push({token:sample.token,key:sample.key,size:sample.size,vec,source:'manual'});
      }catch{} // Ignore damaged local data without interrupting ordinary filtering.
    }
  }
  function canLearn(){
    return persistPosts && settings.enabled && !settings.offSites.includes(key) &&
      settings.xMode!=='off' && settings.xSemantic!=='off' &&
      !/^\/(?:i\/(?:chat|messages)|messages|chat|direct|publish|settings|account)(?:\/|$)/i.test(location.pathname);
  }
  function examples(){
    if(!canLearn())return [];
    const list=settings.learnManual?savedExamples.filter(s=>hiddenPosts.has(s.token)):[];
    if(settings.learnRules)list.push(...ruleExamples.values());
    return list;
  }
  function compatible(guard,s){
    return guard && guard.key===s.key && Math.max(guard.size,s.size)<=3.7*Math.min(guard.size,s.size);
  }
  function applyLearning(item,result,list){
    if(!list.length || result.reason || result.pinned || result.trail || result.kind==='change')return result;
    const vec=vectors.get(item.text);
    if(!vec)return result;
    const guard=FeedSieve.X.learningKey(item);
    if(!guard)return result;
    const threshold=settings.xSemantic==='eco'?.94:.90;
    let best,score=-1;
    for(const s of list){
      if(!compatible(guard,s))continue;
      const similarity=FeedSieve.X.cosine(vec,s.vec);
      if(similarity>=threshold && similarity>score){best=s;score=similarity;}
    }
    if(!best)return result;
    const badge=best.source==='manual'?'与手动屏蔽的帖子相似':best.source==='ad'?'与广告样本相似':'与屏蔽词样本相似';
    const detail=t('本地向量相似度 {0}，达到阈值 {1}。',score.toFixed(3),threshold.toFixed(2));
    return {...result,learned:best.source,exampleToken:best.token,badge,reason:settings.xMode==='fold'?badge:'',
      note:[detail,result.note].filter(Boolean).join('\n')};
  }
  async function forgetExample({learned,exampleToken:token}){
    if(learned==='manual'){
      const ok=await chrome.runtime.sendMessage({type:'learnHidden',token,hide:false}).catch(()=>false);
      if(!ok)return notify(t('未能保存，请重试。'));
    }else{
      ignoredSeeds.add(token);
      if(ignoredSeeds.size>100)ignoredSeeds.delete(ignoredSeeds.values().next().value);
      ruleExamples.delete(token);
      schedule();
    }
    notify(t('已忘记样本，原屏蔽仍然有效。'));
  }
  // Only explicit actions and direct rule hits can teach. Observe the visible
  // notice for a collapsed post, since its original element has display:none.
  function collectExamples(selected,limit){
    if(!canLearn())return;
    function collect(item,source){
      const {text,token}=item;
      const guard=FeedSieve.X.learningKey(item);
      if(!guard)return;
      if(!vectors.has(text)){selected.add(text);return;}
      const vec=vectors.get(text);
      if(!vec)return;
      if(source==='manual'){
        const vector=btoa(String.fromCharCode(...new Uint8Array(vec.buffer)));
        chrome.runtime.sendMessage({type:'learnHidden',token,hide:true,...guard,vector}).then(ok=>{
          if(!ok && hiddenPosts.has(token))notify(t('未能保存，请重试。'));
        }).catch(()=>{});
      }else{
        ruleExamples.set(token,{...guard,source,vec});
        schedule();
      }
    }
    if(settings.learnManual)for(const [token,item] of manualQueue){
      if(selected.size>=limit)return;
      collect(item,'manual');
      if(vectors.has(item.text))manualQueue.delete(token);
    }
    if(settings.learnRules)for(const row of nearNotices){
      if(selected.size>=limit || ruleExamples.size>=12)break;
      if(!row.seed || !row.el.isConnected || ruleExamples.has(row.item.token) || ignoredSeeds.has(row.item.token) ||
         (stream && settings.xSemantic==='eco' && !row.noticeVisible))continue;
      collect(row.item,row.seed);
    }
  }
  let generation=0, embedding=false, semanticTimer, modelStatus='idle', retryAt=0;
  const proximity=new IntersectionObserver(entries=>{
    for(const e of entries) {
      const row=cards.get(e.target);
      if(row){
        if(e.isIntersecting)nearNotices.add(row);
        else nearNotices.delete(row);
      }else if(e.isIntersecting && rows.has(e.target))near.add(e.target);
      else near.delete(e.target);
    }
    queueSemantic();
  },{rootMargin:stream?'300px 0px':'0px'});
  function resetSemantic(){
    generation++;
    ignoredSeeds.clear();
    ruleExamples.clear();
    manualQueue.clear();
    vectors.clear();
    clearTimeout(semanticTimer);
    semanticTimer=null;
    modelStatus='idle';
    retryAt=0;
  }
  function shouldRun(){
    return settings?.enabled && !settings.offSites.includes(key) && settings.xMode!=='off'
      && settings.xSemantic!=='off' && !document.hidden &&
      (stream || postRules.samples.size || manualQueue.size || nearNotices.size || examples().length);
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
    collectExamples(selected,limit);
    // Share the existing inference budget and cache with explicit similarity rules.
    if(selected.size<limit && near.size)for(const text of postRules.samples.keys()){
      if(!vectors.has(text))selected.add(text);
      if(selected.size>=limit)break;
    }
    const learned=examples();
    for(const el of near){
      if(selected.size>=limit)break;
      const r=rows.get(el);
      if(!r || !el.isConnected || (stream&&eco&&!r.visible) || !r.last || r.last.manual)continue;
      const useSample=postRules?.samples.size && !r.last.pinned;
      if(!useSample && (r.last.reason || r.last.kind==='repeat'))continue;
      const {text}=r.item;
      if(vectors.has(text))continue;
      if(!stream && !useSample){
        if(!learned.length || r.last.pinned)continue;
        const guard=FeedSieve.X.learningKey(r.item);
        if(!learned.some(s=>compatible(guard,s)))continue;
      }else if(!FeedSieve.X.eligible(useSample && r.item.extra?{text}:r.item))continue;
      selected.add(text);
    }
    if(!selected.size)return;
    const texts=[...selected],version=generation;
    embedding=true;
    modelStatus='running';
    publishStats();
    try{
      const res=await chrome.runtime.sendMessage({type:'xEmbed',texts});
      if(version!==generation || url!==location.href)return;
      if(res?.busy){modelStatus='idle';publishStats();return;}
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
  document.addEventListener('visibilitychange',()=>queueSemantic());
  addEventListener('scroll',()=>{
    if(!semanticTimer)return;
    clearTimeout(semanticTimer);
    semanticTimer=null;
    queueSemantic(220);
  },{passive:true});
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
  const ads=FeedSieveAds.forHost(location.hostname),adRows=new Map(),candidates=new Set();
  let adRules=new Set(),adRevision=0;
  // Match literal class names and IDs in changed subtrees, not downloaded CSS.
  // Never turn a login form, navigation area or page root into a folded row.
  const skipAd='html,body,main,nav,form,header,footer,dialog,input,textarea,select,button,script,style,link,meta,head,[role="main"],[role="navigation"],[role="dialog"],[contenteditable]';
  function scanAd(el){
    if(hosts.has(el))return false;
    let hit=el.id && adRules.has('#'+el.id);
    if(!hit)for(const name of el.classList)if(adRules.has('.'+name)){hit=true;break;}
    if(!hit)return candidates.delete(el);
    if(candidates.has(el))return true;
    if(candidates.size>=250 || el.matches(skipAd))return false;
    candidates.add(el);
    return true;
  }
  function scanBranch(root){
    let hit=scanAd(root);
    for(const el of root.querySelectorAll('[class],[id]'))if(scanAd(el))hit=true;
    return hit;
  }
  const adObserver=new MutationObserver(records=>{
    let changed=false;
    for(const record of records){
      if(record.type==='attributes'){
        if(scanAd(record.target))changed=true;
        continue;
      }
      for(const el of record.addedNodes)if(el.nodeType===1 && !hosts.has(el) && scanBranch(el))changed=true;
      if(candidates.size && (record.removedNodes.length || candidates.has(record.target)))changed=true;
    }
    if(changed)schedule();
  });
  function observeAds(){
    adObserver.disconnect();
    candidates.clear();
    if(!settings.enabled || !settings.ad || settings.offSites.includes(key) || !adRules.size)return;
    scanBranch(document.documentElement);
    adObserver.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['id','class']});
  }
  async function reloadAds(){
    const revision=++adRevision;
    const data=await chrome.storage.local.get(ads.keys);
    if(revision!==adRevision)return;
    const previous=candidates.size;
    adRules=ads.rules(data);
    ruleExamples.clear();
    observeAds();
    if(previous || candidates.size || adRows.size || rows.size)schedule();
  }
  function reconcileAds(current){
    const extra=new Set();
    for(const el of candidates){
      if(!el.isConnected){candidates.delete(el);continue;}
      if(adapter.inactive && el.closest(adapter.inactive))continue;
      if(current.has(el) || el.closest('form,nav,dialog,[contenteditable],[role="dialog"]') ||
         el.querySelector('main,nav,form,input,textarea,select,[contenteditable],[role="main"]'))continue;
      let parent=el.parentElement;
      while(parent && !current.has(parent) && !candidates.has(parent))parent=parent.parentElement;
      if(parent || Array.from(current).some(card=>el.contains(card)))continue;
      extra.add(el);
    }
    for(const [el,row] of adRows)if(!extra.has(el)){
      clear(row);
      adRows.delete(el);
    }
    for(const el of extra){
      if(!adRows.has(el))adRows.set(el,{el,item:{},cosmetic:true,open:false});
      render(adRows.get(el),{reason:'推广广告',badge:'AdGuard',note:''});
    }
  }
  const forcedDisplay=new WeakMap();
  // Count mounted cards, not notices or secondary nodes such as HN metadata.
  // A post opened temporarily has a notice but is no longer folded.
  function snapshotStats(){
    const stats={key,scope,total:0,folded:0,split:0,repeats:0,changes:0,paths:0,semantic:0,modelStatus,cached:vectors.size,
      samples:examples().length+postRules.samples.size,learned:0};
    for(const el of adRows.keys())if(el.isConnected){
      stats.total++;
      if(el.getAttribute(attr)==='1')stats.folded++;
    }
    for(const [el,row] of rows){
      if(!el.isConnected)continue;
      stats.total++;
      if(el.getAttribute(attr)==='1')stats.folded++;
      const result=row.last;
      if(result?.split)stats.split++;
      if(result?.kind==='repeat')stats.repeats++;
      if(result?.semantic)stats.semantic++;
      if(result?.learned)stats.learned++;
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
    if (flag){
      if(el.getAttribute(attr)!=='1')el.setAttribute(attr,'1');
      // A site's inline !important can win over the extension stylesheet.
      if(key==='instagram' && el.style.getPropertyPriority('display') && el.style.display!=='none'){
        forcedDisplay.set(el,el.style.display);
        el.style.setProperty('display','none','important');
      }
    }else{
      el.removeAttribute(attr);
      if(forcedDisplay.has(el)){
        if(el.style.display==='none')el.style.setProperty('display',forcedDisplay.get(el),'important');
        forcedDisplay.delete(el);
      }
    }
  }
  function clear(row) {
    if(row.view){
      exposure?.unobserve(row.view.host);
      proximity.unobserve(row.view.host);
      nearNotices.delete(row);
      row.seed=null;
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
    undo.onclick=()=>row.last?.learned?forgetExample(row.last):row.last?.rule?setRule(row.last.rule,false):setHidden(row,false);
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
      if(row.seed && ruleExamples.delete(item.token))schedule();
      if (row.view) clear(row);
      row.open=false;
      return;
    }
    const v=row.view ||= makeView(row);
    if (el.previousElementSibling!==v.host) el.before(v.host);
    const folded=!!reason && !row.open;
    if(stream && !row.cosmetic && folded && !cards.has(v.host)){
      cards.set(v.host,row);
      exposure.observe(v.host);
    }
    const seed=!row.cosmetic && settings.learnRules && canLearn() && !result.learned &&
      (result.seed || (result.rule?.kind==='keyword'?'keyword':
        result.rule?.kind==='igBadge' && result.rule.value!=='suggested'?'ad':null));
    if(seed && !row.seed){
      cards.set(v.host,row);
      proximity.observe(v.host);
    }else if(!seed && row.seed){
      proximity.unobserve(v.host);
      nearNotices.delete(row);
      if(ruleExamples.delete(item.token))schedule();
    }
    row.seed=seed;
    if((key==='instagram'||key==='web') && folded && !el.hasAttribute(attr)){
      for(const video of el.matches('video')?[el]:el.querySelectorAll('video'))if(!video.paused)video.pause();
    }
    hide(el,folded);
    hide(item.meta,folded);
    v.label.textContent=[t(badge||reason),split?t('视角有分歧'):trail?t('{0} 级信任',trail.hops):note&&!badge?t('信任视角'):''].filter(Boolean).join(' · ');
    v.label.title=result.manual?v.label.textContent:'';
    if(result.learned){
      v.undo.textContent=t('忘记样本');
    }else if(result.manual){
      v.undo.textContent=result.rule?t('撤销规则'):t('撤销屏蔽');
    }
    if(v.host.lang!==FeedSieveI18n.language){
      v.host.lang=FeedSieveI18n.language;
      v.brand.textContent=t('净读');
      v.why.textContent=t(v.detail.hidden?'查看理由':'收起理由');
      v.why.setAttribute('aria-expanded',String(!v.detail.hidden));
    }
    v.why.hidden=!note;
    v.undo.hidden=!result.manual && !result.learned;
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
    if(stream && remember && row.viewed && !row.last?.learned){
      const record=FeedSieve.discovery.snapshot(key,row.item,row.last);
      if(record){
        recent.set(record.href,{at:Date.now(),record});
        if(recent.size>200)recent.delete(recent.keys().next().value);
      }
    }
    if(remember && row.viewed && row.last && !row.last.learned && !row.last.reason && row.last.kind!=='repeat')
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
    adFeed=key==='web' && canLearn() && settings.learnRules &&
      (ruleExamples.size>0 || Array.from(candidates).some(el=>el.isConnected && adapter.isCard(el)));
    const nodes=enabled ? (adapter.cards?adapter.cards(hasWebRules(),adFeed):Array.from(document.querySelectorAll(adapter.selector))) : [];
    const current=new Set(nodes);
    reconcileAds(current);
    for (const [el,row] of rows) if (!current.has(el)) {
      detach(row,enabled && !changed && !(adapter.inactive && el.closest(adapter.inactive)));
      rows.delete(el);
    }
    for (const el of nodes) {
      let row=rows.get(el);
      if(row?.native){
        row.item=row.native;
        row.native=null;
      }
      if (!row || changed || dirty.has(el) || key==='hn' || key==='substack') {
        const item=adapter.read(el);
        if(!item.domains){
          const links=key==='substack'?(item.links||[]).flatMap(href=>{
            try{return [new URL(href)];}catch{return [];}
          }):el.querySelectorAll('a[href]');
          item.domains=[...new Set(Array.from(links,a=>FeedSieveBlocks.linkDomain(a,key)).filter(Boolean))];
        }
        if(!item.token && key!=='x' && key!=='instagram'){
          // Keep URLs and comment text out of the persistent single-post list.
          const identity=item.id?.split(/[?#]/)[0] ||
            (item.text && JSON.stringify([FeedSieve.account(item.author),FeedSieve.norm(item.text)]));
          if(identity)item.token='a:'+FeedSieve.rep.hash(identity);
        }
        const sameContent=row && !changed && ['id','text','author','username','profileName','uid','meta'].every(k=>row.item[k]===item[k]);
        if(!item.token){
          item.token=sameContent && typeof row.item.token==='symbol'?row.item.token:Symbol();
        }
        if (row && (!sameContent || item.token!==row.item.token)) {
          if(row.seed && item.token===row.item.token)ruleExamples.delete(item.token);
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
    if(stream || key==='instagram')FeedSieve.recoverLayout(nodes,rows,key);
    const batch=timeline?.analyze(nodes.map(el=>rows.get(el).item),vectors);
    const learned=examples();
    nodes.forEach((el,i)=>{
      const row=rows.get(el);
      let result=batch?batch[i]:judge(row.item,seen);
      if(candidates.has(el) && !result.reason && !result.pinned && !row.item.protected &&
         !el.closest('form,nav,dialog,[contenteditable],[role="dialog"]') &&
         !el.querySelector('form,input,textarea,[contenteditable]')){
        result={...result,reason:'推广广告',badge:'AdGuard',seed:'ad'};
      }
      // Non-stream sites share the inference queue but never record source profiles.
      if(!batch && !result.manual && !result.pinned){
        const rule=postRules.match(row.item,vectors,settings.xSemantic==='eco'?.94:.90);
        if(rule)result={manual:true,rule,note:'',reason:FeedSieveBlocks.describe(rule)};
      }
      render(row,applyLearning(row.item,result,learned));
    });
    FeedSieve.v2ex?.update(nodes,rows,enabled && settings.v2exReading);
    v2tools?.update(nodes,enabled?settings:null);
    dirty.clear();
    publishStats();
    if(key==='web')observePage();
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
      if(key==='web' && !hasWebRules() && !adFeed && !rows.size)continue;
      const el=r.target.nodeType===1 ? r.target : r.target.parentElement;
      if (!el || hosts.has(el)) continue;
      if(v2tools && el.closest('#Main .topic_content,#Main .header'))schedule();
      if(adapter.inactive && (r.attributeName==='inert' || r.attributeName==='hidden')){
        schedule();
        continue;
      }
      let parent=rows.has(el)?el:el.closest(adapter.selector);
      if((key==='instagram'||key==='web') && !rows.has(parent)){
        // Reels have no article element. Find the mounted slide, including when a video is replaced.
        for(let p=el;p;p=p.parentElement)if(rows.has(p)){parent=p;break;}
        if(!parent && el.matches('a[href]') && r.type==='attributes')schedule();
      }
      if((key==='substack'&&!parent) || (key==='x' && parent && !rows.has(parent))){
        for(let p=el;p;p=p.parentElement)if(rows.has(p)){parent=p;break;}
      }
      if (parent) {
        dirty.add(parent);
        schedule();
      } else if (r.type==='childList') {
        for (const node of [...r.addedNodes,...r.removedNodes]) {
          if (node.nodeType===1 && (hosts.has(node) || rows.has(node) || node.matches(adapter.selector) ||
            node.querySelector(adapter.selector) || (key==='hn' && node.tagName==='TR') ||
            (v2tools && (node.matches('.topic_content,.header') || node.querySelector('.topic_content,.header'))))) {schedule(); break;}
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
    if(key==='web'){
      const site=FeedSieve.webSettings(next,location.hostname);
      customWords=site.words.length>0;
      next={...next,offSites:site.enabled?[]:['web']};
      judge=FeedSieve.webJudge(next,location.hostname,hiddenPosts);
      for(const el of rows.keys())dirty.add(el);
    }else judge=evaluate({...next,hiddenPosts},key);
    settings=next;
    observeAds();
    if(stream) timeline=FeedSieve.X.timeline({...next,hiddenPosts,postRules},key);
    observer.disconnect();
    refresh();
    if(key!=='web')observePage();
  }
  function observePage(){
    if(key==='web' && ((!hasWebRules() && !adFeed) || settings.offSites.includes(key) || !settings.enabled)){
      observer.disconnect();
      return;
    }
    if(settings.enabled && !settings.offSites.includes(key)) observer.observe(document.documentElement,{
      subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['post-title','author','promoted','is-promoted','href','data-author','data-testid',
        ...(adapter.inactive?['inert','hidden']:[]),
        ...(key==='instagram'||key==='web'?['poster','src','dir','data-post-id','contenteditable']:[]),
        ...(key==='instagram'?['role','aria-label',attr]:[]),
        ...(key==='weibo'?['data-username','username','data-screen-name','nick-name','title','aria-label']:[]),
        ...(key==='x'?['role','lang','dir','aria-haspopup','data-expanded-url','title']:[])]
    });
  }
  const persistPosts=!chrome.extension.inIncognitoContext;
  const initial={...defaults,...(persistPosts?{[hiddenKey]:[],[rulesKey]:[],[learnedKey]:[]}:{}),...(key==='instagram'?{igLabels:[]}:{} )};
  chrome.storage.local.get(initial).then(next=>{
    if(key==='instagram')adapter.labels(next.igLabels);
    if(persistPosts){
      loadExamples(next[learnedKey]);
      delete next[learnedKey];
      postRules.replace(next[rulesKey]);
      delete next[rulesKey];
      for(const token of next[hiddenKey])hiddenPosts.add(token);
      delete next[hiddenKey];
    }
    window.addEventListener('contextmenu',capturePost,true);
    FeedSieveI18n.set(next.language);
    configure(next);
    reloadAds();
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      v2tools?.changed(changes);
      if(ads.keys.some(k=>changes[k]))reloadAds();
      if(key==='instagram' && changes.igLabels){
        ruleExamples.clear();
        adapter.labels(changes.igLabels.newValue||[]);
        for(const el of rows.keys())dirty.add(el);
        schedule();
      }
      if(persistPosts && changes[rulesKey]){
        ruleExamples.clear();
        postRules.replace(changes[rulesKey].newValue||[]);
        schedule();
      }
      if(persistPosts && changes[learnedKey]){
        loadExamples(changes[learnedKey].newValue||[]);
        schedule();
      }
      if(persistPosts && changes[hiddenKey]){
        for(const token of hiddenPosts)if(typeof token==='string')hiddenPosts.delete(token);
        for(const token of changes[hiddenKey].newValue||[])hiddenPosts.add(token);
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
      if(Object.keys(changes).some(k=>Object.hasOwn(defaults,k) && !['language','savedSources','interests','profilesEnabled','halfLife'].includes(k)))chrome.storage.local.get(defaults).then(configure);
    });
    chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
      if (msg.type==='stats') respond(snapshotStats());
      if(msg.type==='hidePost' && msg.site===scope && sender.id===chrome.runtime.id){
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
      if (msg.type==='authors' && key!=='web') {
        const names=Array.from(rows.values(),row=>row.item.author).filter(a=>a && a.length<=80);
        respond({key,names:[...new Set(names)].slice(0,200)});
      }
    });
    addEventListener('hashchange',schedule);
    addEventListener('popstate',schedule);
    window.navigation?.addEventListener('navigatesuccess',schedule);
    if(key!=='web')setInterval(()=>{if(settings.peers.length || (timeline && settings.xMode!=='off')) schedule();},60000);
  });
})();
