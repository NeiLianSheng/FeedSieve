(() => {
  'use strict';
  if(FeedSieve.key!=='v2ex')return;
  const {t}=FeedSieveI18n;
  const views=new Map();
  let hot,hotKey;

  function part(tag,kind,text){
    const el=document.createElement(tag);
    el.dataset.fsV2=kind;
    el.lang=FeedSieveI18n.language;
    if(text)el.textContent=text;
    return el;
  }
  function jump(reply,ranked){
    const link=part('a',ranked?'top':'quote');
    link.href='#'+reply.id;
    link.title=t('查看第 {0} 楼',reply.floor);
    link.append(part('b','floor',(ranked?'':'↳ ')+'#'+reply.floor),
      part('span','user','@'+reply.author),part('span','excerpt',reply.excerpt));
    if(ranked){
      const count=part('span','thanks','♥ '+reply.thanks);
      count.setAttribute('aria-label',t('收到 {0} 次感谢',reply.thanks));
      link.append(count);
    }
    return link;
  }
  function showHot(replies,first){
    const best=replies.sort((a,b)=>b.thanks-a.thanks).slice(0,3);
    if(!best.length){
      hot?.remove();
      hot=null;
      hotKey=null;
      return;
    }
    const key=JSON.stringify([FeedSieveI18n.language,best]);
    if(key!==hotKey){
      hot?.remove();
      hot=part('nav','hot');
      hot.setAttribute('aria-label',t('本页热评'));
      hot.append(part('strong','heading',t('本页热评')),...best.map(r=>jump(r,true)));
      hotKey=key;
    }
    if(first.previousElementSibling!==hot)first.before(hot);
  }

  // Measure the rendered reply so wrapped lines, code and late-loading images count.
  function toggle(view,open){
    const {body,button}=view;
    body.toggleAttribute('data-fs-v2-short',!open);
    button.setAttribute('aria-expanded',String(open));
    const label=open?t('收起长回复'):t('展开长回复');
    if(button.textContent!==label)button.textContent=label;
  }
  function fit(body,long){
    const view=views.get(body);
    if(!view)return;
    if(!long){
      body.removeAttribute('data-fs-v2-short');
      view.button?.remove();
      view.button=null;
      return;
    }
    if(!view.button){
      const button=view.button=part('button','toggle');
      button.type='button';
      button.onclick=()=>{
        const open=body.hasAttribute('data-fs-v2-short');
        toggle(view,open);
        if(!open && button.getBoundingClientRect().top<0)body.scrollIntoView({block:'start'});
      };
      toggle(view,view.target || body.matches(':focus-within'));
    }
    if(body.nextElementSibling!==view.button)body.after(view.button);
  }
  // Clipping changes the observed box. Read sizes together, then write outside resize delivery.
  const pending=new Set();
  let frame;
  function measure(body){
    pending.add(body);
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=null;
      const heights=Array.from(pending,body=>[body,body.scrollHeight>24*parseFloat(getComputedStyle(body).fontSize)]);
      pending.clear();
      for(const [body,long] of heights)fit(body,long);
    });
  }
  const sizes=new ResizeObserver(entries=>{
    for(const {target} of entries)measure(target);
  });
  function remove(view){
    sizes.unobserve(view.body);
    pending.delete(view.body);
    view.body.removeAttribute('data-fs-v2-short');
    view.body.removeAttribute('data-fs-v2-target');
    view.body.removeEventListener('focusin',expandOnFocus);
    view.button?.remove();
    view.quote?.remove();
    views.delete(view.body);
  }
  function expandOnFocus(event){
    const view=views.get(event.currentTarget);
    if(view?.button)toggle(view,true);
  }
  function decorate(body,item,parent){
    let view=views.get(body);
    if(!view){
      views.set(body,view={body});
      sizes.observe(body);
      body.addEventListener('focusin',expandOnFocus);
    }
    const key=parent && JSON.stringify([FeedSieveI18n.language,parent]);
    if(view.key!==key){
      view.quote?.remove();
      view.quote=parent && jump(parent,false);
      view.key=key;
    }
    if(view.quote && body.previousElementSibling!==view.quote)body.before(view.quote);
    const targeted=item.protected && !view.target;
    view.target=item.protected;
    body.toggleAttribute('data-fs-v2-target',view.target);
    if(view.button){
      view.button.lang=FeedSieveI18n.language;
      toggle(view,targeted || !body.hasAttribute('data-fs-v2-short'));
      // A clipped box may keep the same size even when its text changes.
      if(view.text!==item.text || body.nextElementSibling!==view.button)measure(body);
    }
    view.text=item.text;
  }
  function clear(){
    for(const view of views.values())remove(view);
    showHot([]);
  }
  function reference(text,floors,authors){
    // A mention alone is ambiguous when the author has posted more than once.
    const ref=text.match(/^@(\w+)(?=\s|[#，,：:。!?！？]|$)\s*(?:#(\d+))?/);
    if(!ref)return;
    const name=ref[1].toLowerCase();
    const parent=ref[2]?floors.get(ref[2]):authors.get(name);
    if(parent?.author.toLowerCase()===name)return parent;
  }
  function update(nodes,rows,enabled){
    if(!enabled || !/^\/t\/\d+\/?$/.test(location.pathname))return clear();
    const floors=new Map(),authors=new Map(),current=new Map(),popular=[];
    let first;
    for(const el of nodes){
      if(!/^r_\d+$/.test(el.id))continue;
      const {item,view}=rows.get(el);
      const body=el.querySelector('.reply_content');
      if(!body)continue;
      first ||= view?.host || el;
      const visible=!body.closest('[hidden],[data-feedsieve-folded="1"]') && body.getClientRects().length;
      if(visible)current.set(body,{item,parent:reference(item.text,floors,authors)});
      const author=item.author.toLowerCase();
      if(!author)continue;
      const floor=el.querySelector('span.no:not(.reply_content *)')?.textContent.trim();
      const count=el.querySelector('.small.fade:not(.reply_content *)')?.textContent.trim();
      const reply=visible && /^\d+$/.test(floor) && item.text ? {
        id:el.id,floor,author:item.author,excerpt:item.text.replace(/\s+/g,' ').slice(0,120),
        thanks:/^\d+$/.test(count)?Number(count):0
      }:null;
      // Count hidden rows toward ambiguity without exposing their text.
      authors.set(author,authors.has(author)?null:reply);
      if(reply){
        floors.set(floor,reply);
        if(reply.thanks)popular.push(reply);
      }
    }
    // Finish visibility checks before inserting previews into the site's layout.
    for(const view of views.values())if(!current.has(view.body))remove(view);
    for(const [body,{item,parent}] of current)decorate(body,item,parent);
    showHot(popular,first);
  }
  FeedSieve.v2ex={update,clear};
})();
