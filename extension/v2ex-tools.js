(() => {
  'use strict';
  if(FeedSieve.key!=='v2ex')return;
  const {t}=FeedSieveI18n;
  const utf8=new TextDecoder('utf-8',{fatal:true});
  function decode(raw){
    if(raw.length>8192 || raw.length%4===1 || (raw.includes('=') && raw.length%4))return;
    const encoded=raw.replace(/-/g,'+').replace(/_/g,'/').replace(/=+$/,'');
    try{
      const bytes=atob(encoded);
      if(btoa(bytes).replace(/=+$/,'')!==encoded)return;
      const text=utf8.decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)));
      if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text) || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text))return;
      return text;
    }catch{return;}
  }
  // Dynamic pages refresh the whole feed. Retry only text nodes whose content changed.
  const decoded=new WeakMap();
  function decodedText(body){
    const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
    const results=new Set();
    while(walker.nextNode() && results.size<20){
      const node=walker.currentNode;
      if(node.parentElement.closest('a,script,style,textarea,[contenteditable],[hidden],[data-feedsieve-folded]'))continue;
      let cached=decoded.get(node);
      if(cached?.source!==node.data){
        const values=new Set();
        for(const [token] of node.data.matchAll(/[A-Za-z0-9+/_-]{6,}={0,2}/g)){
          const text=decode(token);
          if(text)values.add(text);
          if(values.size>=20)break;
        }
        cached={source:node.data,values};
        decoded.set(node,cached);
      }
      for(const value of cached.values){
        results.add(value);
        if(results.size>=20)break;
      }
    }
    return [...results];
  }
  // A sibling keeps the original text, native event handlers and filtering inputs intact.
  function showDecoded(body,panels){
    const lines=decodedText(body),old=panels.get(body);
    const key=JSON.stringify([FeedSieveI18n.language,lines]);
    if(old?.key===key && old.el.isConnected)return;
    old?.el.remove();
    panels.delete(body);
    if(!lines.length)return;
    const el=document.createElement('details');
    el.dataset.fsV2='decoded';
    el.lang=FeedSieveI18n.language;
    el.open=true;
    const title=document.createElement('summary');
    title.textContent=t('Base64 解码');
    el.append(title);
    for(const text of lines){
      const line=document.createElement('div');
      line.textContent=text;
      el.append(line);
    }
    const toggle=body.nextElementSibling;
    (toggle?.dataset.fsV2==='toggle'?toggle:body).after(el);
    panels.set(body,{key,el});
  }
  function badge(anchor,name,send,notify){
    const el=document.createElement('span');
    el.dataset.fsV2='member';
    const root=el.attachShadow({mode:'closed'});
    const style=document.createElement('style');
    style.textContent='button{font:12px/1.6 system-ui;color:inherit;background:transparent;cursor:pointer;border:0;'+
      'border-radius:5px;padding:1px 5px;max-width:12em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}'+
      'button:hover,:host([data-marked]) button{background:rgba(30,151,120,.14)}button:focus-visible{outline:2px solid currentColor}';
    const button=document.createElement('button');
    button.type='button';
    button.onclick=async e=>{
      if(!e.isTrusted)return;
      e.stopPropagation();
      if(!await send({type:'v2exEditor',name}))notify(t('未能打开标签编辑器。'));
    };
    root.append(style,button);
    anchor.after(el);
    return {el,name,key:'v2exTag:'+name.toLowerCase(),paint(member){
      const label=member?.tag || (member?t('有备注'):t('＋标签'));
      if(el.lang===FeedSieveI18n.language && button.textContent===label && el.hasAttribute('data-marked')===!!member)return;
      el.lang=FeedSieveI18n.language;
      el.toggleAttribute('data-marked',!!member);
      button.title=t('编辑 @{0} 的标签和备注',name);
      button.setAttribute('aria-label',button.title);
      button.textContent=label;
    }};
  }
  FeedSieve.createV2Tools=notify=>{
    const active=()=>!!chrome.runtime?.id;
    async function read(keys){
      if(!active())return;
      try{return await chrome.storage.local.get(keys);}catch{return;}
    }
    async function send(msg){
      if(!active())return false;
      try{return await chrome.runtime.sendMessage(msg);}catch{return false;}
    }
    const badges=new Map(),panels=new Map(),tags=new Map();
    const daily=FeedSieve.v2Daily({read,notify,active});
    const regular=!chrome.extension.inIncognitoContext;
    function changed(changes){
      for(const [key,change] of Object.entries(changes)){
        if(!tags.has(key))continue;
        tags.set(key,change.newValue||null);
        for(const b of badges.values())if(b.key===key)b.paint(change.newValue);
      }
    }
    function update(nodes,settings){
      daily(regular && settings?.v2exCheckIn===true);
      const topic=/^\/t\/\d+\/?$/.test(location.pathname);
      const members=regular && settings?.v2exMembers,decode=topic && settings?.v2exDecode;
      const anchors=new Set(),bodies=new Set(),missing=new Set();
      if(topic && members){
        const owner=document.querySelector('#Main .header small a[href^="/member/"]');
        if(owner)anchors.add(owner);
      }
      if(decode)for(const el of document.querySelectorAll('#Main .topic_content')){
        if(!el.closest('[hidden],[data-feedsieve-folded]'))bodies.add(el);
      }
      if(members || decode)for(const el of nodes){
        if(el.closest('[hidden],[data-feedsieve-folded]'))continue;
        if(members){
          const author=el.querySelector('strong a[href^="/member/"]:not(.reply_content *,.item_title *)');
          if(author)anchors.add(author);
        }
        if(decode){
          const reply=el.querySelector('.reply_content');
          if(reply)bodies.add(reply);
        }
      }
      for(const [body,panel] of panels)if(!bodies.has(body)){
        panel.el.remove();
        panels.delete(body);
      }
      for(const body of bodies)showDecoded(body,panels);
      for(const [anchor,b] of badges)if(!anchors.has(anchor) || !b.el.isConnected || anchor.pathname!=='/member/'+b.name){
        b.el.remove();
        badges.delete(anchor);
      }
      if(!members)tags.clear();
      for(const anchor of anchors){
        const name=anchor.pathname.match(/^\/member\/(\w{1,64})$/)?.[1];
        if(!name)continue;
        if(!badges.has(anchor))badges.set(anchor,badge(anchor,name,send,notify));
        const b=badges.get(anchor);
        if(!tags.has(b.key)){
          tags.set(b.key,undefined);
          missing.add(b.key);
        }
        b.paint(tags.get(b.key));
      }
      if(missing.size)read([...missing]).then(data=>{
        if(!data)return;
        for(const key of missing)if(tags.has(key) && tags.get(key)===undefined)tags.set(key,data[key]||null);
        for(const b of badges.values())if(missing.has(b.key))b.paint(tags.get(b.key));
      });
    }
    return {update,changed};
  };
})();
