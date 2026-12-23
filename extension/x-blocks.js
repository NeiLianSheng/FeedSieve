(() => {
  'use strict';
  const hosts=new Map(Object.entries({
    'instagram.com':'instagram','www.instagram.com':'instagram',
    'x.com':'x','www.x.com':'x','twitter.com':'x','www.twitter.com':'x','mobile.twitter.com':'x',
    'reddit.com':'reddit','old.reddit.com':'reddit','www.reddit.com':'reddit',
    'weibo.com':'weibo','www.weibo.com':'weibo','s.weibo.com':'weibo','www.zhihu.com':'zhihu',
    'tieba.baidu.com':'tieba','news.ycombinator.com':'hn',
    'v2ex.com':'v2ex','www.v2ex.com':'v2ex','edge.v2ex.com':'v2ex'
  }));
  const siteForHost=host=>hosts.get(host) || (FeedSieve.discovery?.supported(host)?'substack':undefined);
  const scope=host=>siteForHost(host)||'web:'+host;
  const validScope=site=>typeof site==='string' && (Object.hasOwn(FeedSieve.sites,site) && site!=='web' ||
    /^web:[a-z0-9._:[\]-]{1,253}$/i.test(site));
  const limits={author:80,keyword:64,similar:600,domain:253};
  const internal=/(?:^|\.)(?:x\.com|twitter\.com|t\.co|twimg\.com)$/i;
  function domain(value,site){
    if(!value || !/^https?:\/\//i.test(value))return '';
    try{
      const url=new URL(value);
      const host=url.hostname.replace(/^www\./,'').replace(/\.$/,'');
      if(!host.includes('.') || (site==='x' && internal.test(host)) || !/^[a-z0-9.-]+$/.test(host))return '';
      return host;
    }catch{return '';}
  }
  // Read only what the card exposes. Never follow a shortened link.
  const instagramHost=/(?:^|\.)(?:instagram\.com|cdninstagram\.com|fbcdn\.net)$/i;
  function linkDomain(link,site='x'){
    if(!link)return '';
    if(site==='instagram'){
      if(link.hostname==='l.instagram.com'){
        const host=domain(new URL(link.href).searchParams.get('u'));
        return instagramHost.test(host)?'':host;
      }
      // The ad tracking host isn't the destination shop.
      if(instagramHost.test(link.hostname) ||
         (/(^|\.)facebook\.com$/i.test(link.hostname) && link.pathname.startsWith('/ads/')))return '';
    }
    if(site!=='x'){
      if((site==='web' && (link.hostname===location.hostname || link.hostname.replace(/^www\./,'')===location.hostname.replace(/^www\./,''))) || siteForHost(link.hostname)===site || (site==='zhihu' && /(^|\.)zhihu\.com$/.test(link.hostname)) ||
        (site==='reddit' && /(^|\.)reddit\.com$/.test(link.hostname)))return '';
      return domain(link.href,site);
    }
    if(link.hostname!=='t.co')return domain(link.href,site);
    for(const value of [link.getAttribute('data-expanded-url'),link.title,link.textContent.trim()]){
      if(!value || /\s/.test(value))continue;
      const host=domain(/^https?:\/\//i.test(value)?value:'https://'+value,site);
      if(host)return host;
    }
    return '';
  }
  function handle(value,site){
    const id=FeedSieve.account(value);
    if(site!=='instagram' && site!=='x'){
      return id.length<=limits.author && !/^(?:\[deleted\]|\[removed\]|匿名用户|匿名|unknown)$|[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(id)?id:'';
    }
    return (site==='instagram'?/^(?!\.)(?!.*\.\.)[a-z0-9._]{1,30}(?<!\.)$/:/^[a-z0-9_]{1,15}$/).test(id)?id:'';
  }
  function valid(rule,site='x'){
    if(rule?.kind==='igBadge')return site==='instagram' && ['suggested','sponsored','adlink'].includes(rule.value);
    if(!rule || !Object.hasOwn(limits,rule.kind) || typeof rule.value!=='string')return false;
    const {kind,value}=rule;
    if(!value.trim())return false;
    if(kind==='author')return handle(value,site)===value;
    if(value.length>limits[kind])return false;
    if(kind==='domain')return domain('https://'+value,site)===value;
    return !!FeedSieve.norm(value);
  }
  const same=(a,b)=>a.kind===b.kind && FeedSieve.norm(a.value)===FeedSieve.norm(b.value);
  function change(list,rule,hide,site='x'){
    if(!valid(rule,site))return null;
    const next=list.filter(r=>!same(r,rule));
    if(hide)next.unshift({kind:rule.kind,value:rule.value});
    if(next.length>300 || next.filter(r=>r.kind==='similar').length>20)return null;
    return next;
  }
  function describe(rule){
    const {t}=FeedSieveI18n;
    switch(rule.kind){
      case 'igBadge':return rule.value==='suggested'?t('Instagram 推荐帖'):
        rule.value==='sponsored'?t('Instagram 赞助标签'):t('Instagram 广告跳转链接');
      case 'author':return t('已屏蔽作者 @{0}',rule.value);
      case 'keyword':return t('已屏蔽关键词「{0}」',rule.value);
      case 'domain':return t('已屏蔽域名 {0}',rule.value);
      case 'similar':return t('已屏蔽相似内容「{0}」',rule.value.length>36?rule.value.slice(0,36)+'…':rule.value);
    }
  }
  function create(site='x'){
    const F=FeedSieve,X=F.X;
    const authors=new Map(),domains=new Map(),keywords=new Map(),samples=new Map(),badges=new Map();
    // Recheck the text only when a card or the rule list changes. Embeddings
    // can arrive later, so a negative text result must not suppress vector checks.
    let cache=new WeakMap();
    let list=[];
    function replace(rules){
      cache=new WeakMap();
      list=rules.filter(rule=>valid(rule,site));
      authors.clear();domains.clear();keywords.clear();samples.clear();badges.clear();
      for(const rule of list){
        const text=rule.value;
        if(rule.kind==='author')authors.set(text,rule);
        if(rule.kind==='igBadge')badges.set(text,rule);
        if(rule.kind==='domain')domains.set(text,rule);
        if(rule.kind==='keyword')keywords.set(F.norm(text),rule);
        if(rule.kind==='similar')samples.set(text,{rule,norm:F.norm(text),f:X.features({text})});
      }
    }
    function byText(item){
      const author=authors.get(handle(item.author,site));
      if(author)return {rule:author};
      if(badges.size)for(const badge of item.badges||[])if(badges.has(badge))return {rule:badges.get(badge)};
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
  globalThis.FeedSieveBlocks={hosts,siteForHost,scope,validScope,handle,linkDomain,valid,change,describe,create,limits};
})();
