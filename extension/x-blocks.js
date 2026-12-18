(() => {
  'use strict';
  const limits={author:15,keyword:64,similar:600,domain:253};
  const internal=/(?:^|\.)(?:x\.com|twitter\.com|t\.co|twimg\.com)$/i;
  function domain(value){
    if(!value || !/^https?:\/\//i.test(value))return '';
    try{
      const url=new URL(value);
      const host=url.hostname.replace(/^www\./,'').replace(/\.$/,'');
      if(!host.includes('.') || internal.test(host) || !/^[a-z0-9.-]+$/.test(host))return '';
      return host;
    }catch{return '';}
  }
  // Read only what the card exposes. Never follow a shortened link.
  function linkDomain(link){
    if(!link)return '';
    if(link.hostname!=='t.co')return internal.test(link.hostname)?'':domain(link.href);
    for(const value of [link.getAttribute('data-expanded-url'),link.title,link.textContent.trim()]){
      if(!value || /\s/.test(value))continue;
      const host=domain(/^https?:\/\//i.test(value)?value:'https://'+value);
      if(host)return host;
    }
    return '';
  }
  function valid(rule){
    if(!rule || !Object.hasOwn(limits,rule.kind) || typeof rule.value!=='string')return false;
    const {kind,value}=rule;
    if(!value.trim() || value.length>limits[kind])return false;
    if(kind==='author')return /^[a-z0-9_]+$/.test(value);
    if(kind==='domain')return domain('https://'+value)===value;
    return !!FeedSieve.norm(value);
  }
  const same=(a,b)=>a.kind===b.kind && FeedSieve.norm(a.value)===FeedSieve.norm(b.value);
  function change(list,rule,hide){
    if(!valid(rule))return null;
    const next=list.filter(r=>!same(r,rule));
    if(hide)next.unshift({kind:rule.kind,value:rule.value});
    if(next.length>300 || next.filter(r=>r.kind==='similar').length>20)return null;
    return next;
  }
  function describe(rule){
    const {t}=FeedSieveI18n;
    switch(rule.kind){
      case 'author':return t('已屏蔽作者 @{0}',rule.value);
      case 'keyword':return t('已屏蔽关键词「{0}」',rule.value);
      case 'domain':return t('已屏蔽域名 {0}',rule.value);
      case 'similar':return t('已屏蔽相似内容「{0}」',rule.value.length>36?rule.value.slice(0,36)+'…':rule.value);
    }
  }
  function create(){
    const F=FeedSieve,X=F.X;
    const authors=new Map(),domains=new Map(),keywords=new Map(),samples=new Map();
    // Recheck the text only when a card or the rule list changes. Embeddings
    // can arrive later, so a negative text result must not suppress vector checks.
    let cache=new WeakMap();
    let list=[];
    function replace(rules){
      cache=new WeakMap();
      list=rules.filter(valid);
      authors.clear();domains.clear();keywords.clear();samples.clear();
      for(const rule of list){
        const text=rule.value;
        if(rule.kind==='author')authors.set(text,rule);
        if(rule.kind==='domain')domains.set(text,rule);
        if(rule.kind==='keyword')keywords.set(F.norm(text),rule);
        if(rule.kind==='similar')samples.set(text,{rule,norm:F.norm(text),f:X.features({text})});
      }
    }
    function byText(item){
      const author=authors.get(X.handle(item.author));
      if(author)return {rule:author};
      for(const host of item.domains||[])if(domains.has(host))return {rule:domains.get(host)};
      const text=F.norm(item.text);
      for(const [word,rule] of keywords)if(text.includes(word))return {rule};
      if(!samples.size || !text)return {};
      const f=X.features({text:item.text});
      for(const s of samples.values()){
        if(text===s.norm)return {rule:s.rule};
        if(!f || !s.f)continue;
        const overlap=X.compare(f,s.f);
        if(overlap && (overlap.duplicate || (overlap.similarity>=.84 && !X.semanticGuard(f,s.f))))return {rule:s.rule};
      }
      return {f};
    }
    function match(item,vectors,threshold){
      if(!list.length || item.protected)return;
      if(!cache.has(item))cache.set(item,byText(item));
      const {rule,f}=cache.get(item);
      const a=vectors?.get(item.text);
      if(rule || !f || !a)return rule;
      for(const [source,s] of samples){
        const b=vectors.get(source);
        if(b && s.f && X.cosine(a,b)>=threshold && !X.semanticGuard(f,s.f))return s.rule;
      }
    }
    return {replace,match,samples,get list(){return list;}};
  }
  globalThis.FeedSieveBlocks={linkDomain,valid,change,describe,create,limits};
})();
