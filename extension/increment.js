(() => {
  'use strict';
  const F=FeedSieve, {t}=FeedSieveI18n;
  const handle=value=>/^@?[a-z0-9_]{1,15}$/i.test(String(value||'').trim())?F.account(value):'';
  const topics=s=>s.split(/[,，]/).map(F.norm).filter(Boolean);
  const matches=(words,text)=>!words.length || words.some(w=>text.includes(w));
  function identity(site,value){
    if(site==='x')return handle(value);
    const id=F.norm(value);
    return /^@[a-z0-9._-]{1,64}$/.test(id) || (/^[\w.-]+\.[a-z]+$/.test(id) && F.discovery?.supported(id))?id:'';
  }

  // Shortest enabled path wins. A cycle or ten parallel paths never create extra weight.
  function graph(c,site='x') {
    const key=value=>identity(site,value);
    const edges=new Map(), blocked=new Map();
    function add(from,to,scope,why,until=Infinity){
      if(!to || from===to) return;
      if(!edges.has(from)) edges.set(from,[]);
      edges.get(from).push({to,words:topics(scope),why,until});
    }
    for(const o of c.opinions) {
      if(o.site!==site) continue;
      const id=key(o.author);
      if(o.vote==='keep') add('',id,o.topics,o.reason);
      else {
        if(!blocked.has(id)) blocked.set(id,[]);
        blocked.get(id).push(topics(o.topics));
      }
    }
    for(const e of c.xEdges) {
      if((e.site||'x')!==site || (e.from && !key(e.from))) continue;
      add(key(e.from),key(e.to),e.topics,e.reason);
    }
    for(const p of c.peers) {
      const from=key(site==='x'?p.xSource:p.subSource);
      if(!from || !p.enabled) continue;
      for(const o of p.list) if(o.site===site && o.vote==='keep')
        add(from,key(o.author),o.topics,p.name+' · '+o.reason,o.date+F.lifetime);
    }
    return item=>{
      const target=key(item.author);
      if(!c.xChain || !target || !edges.has('')) return null;
      const text=item.topicMatch || F.norm(item.text);
      const label=id=>site==='x'?'@'+id:id;
      const queue=[{id:'',path:[]}], visited=new Set(['']);
      for(const {id,path} of queue) {
        for(const e of edges.get(id)||[]) {
          if(visited.has(e.to) || e.until<=Date.now() || !matches(e.words,text)) continue;
          if(blocked.get(e.to)?.some(words=>matches(words,text))) continue;
          visited.add(e.to);
          const route=[...path,e];
          if(e.to===target) {
            const names=[t('我'),...route.map(step=>label(step.to))].join(' → ');
            return {hops:route.length, names, detail:names+'\n'+route.map(step=>
              label(step.to)+' · '+(step.words.join(' / ') || t('全部话题'))+' · '+step.why).join('\n')};
          }
          if(route.length<3) queue.push({id:e.to,path:route});
        }
      }
      return null;
    };
  }

  const urls=/https?:\/\/[^\s，。！？、；）】]+/giu;
  const markers=[
    ['不同观点',/质疑|误导|不实|假消息|辟谣|反对|错误|更正|否认|并非|不支持|未能|无法|没有|存疑|不|未|无|[?？]|\b(?:disagree|disputed|false|wrong|misleading|debunked|correction|incorrect|denies|not|never|no|however|but|cannot|without|fake)\b|n['’]t\b/giu],
    ['后续进展',/进展|后续|更新|修复|撤回|暂停|延迟|取消|恢复|推迟|上线|下线|已确认|\b(?:update[ds]?|postponed|delayed|cancell?ed|fixed|resolved|reverted|retracted|confirmed)\b/giu],
    ['补充材料',/实测|证据|附录|复现|报告|来源|原文|论文|截图|\b(?:evidence|source|benchmark|report|study|reproduced|proof)\b/giu]
  ];
  const canonicalLink=raw=>{
    try{
      const u=new URL(raw.replace(/[.,;!]+$/,''));
      for(const k of [...u.searchParams.keys()]) if(/^(utm_.*|fbclid|gclid)$/i.test(k)) u.searchParams.delete(k);
      return u.href;
    }catch{return raw;}
  };
  // Limit normalization to common reporting phrases. Similarity alone cannot establish equivalence.
  function simplify(raw) {
    return raw
      .replace(/^(?:(?:快讯|刚刚|转发|转推|重磅消息|最新消息|消息速递|分享|围观|breaking(?: news)?\b|just in\b|icymi\b|rt\b)\s*[:：!！,，\-|]*\s*)+/iu,'')
      .replace(/(?:大家怎么看|速看|转发周知|值得一看|快来看看|请转发|转发扩散|please share|check it out)[。!！.\s]*$/iu,'')
      .replace(/(?:正式|已经|现已|刚刚)?(?:正式)?(?:发布了|推出了|推出|发布)/gu,'发布')
      .replace(/(?:降低了?|下降了?|减少了?|下滑了?)\s*(?=\d)/gu,'降低')
      .replace(/(?:提升了?|提高了?|增加了?|增长了?|上升了?)\s*(?=\d)/gu,'提升')
      .replace(/(?:正式|已经|现已)(?:开放|开通)/gu,'开放')
      .replace(/\b(?:has just|has now|have just|have now)\s+/g,'')
      .replace(/\b(?:has |have )?(?:released|releases|launched|launches|rolled out)\b/g,'release')
      .replace(/\b(?:officially|just)\s+(?=release\b)/g,'')
      .replace(/\b(?:dropped|decreased|fell|declined) (?:by )?(?=\d)/g,'down ')
      .replace(/\b(?:rose|increased|grew|climbed) (?:by )?(?=\d)/g,'up ')
      .replace(/[\s,，。!！、:：;；“”"'‘’【】()[\]（）#]+/gu,' ').trim()
      .replace(/(\p{Script=Han})\s+|\s+(?=\p{Script=Han})/gu,'$1')
      .replace(/\.$/,'');
  }
  const cache=new WeakMap();
  function features(item) {
    if(cache.has(item)) return cache.get(item);
    const raw=item.text||'';
    const body=F.norm(raw.replace(urls,' '));
    if(!body || body.length>1800) return null;
    const core=simplify(body);
    const units=core.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}_])+/gu)||[];
    const grams=new Set();
    for(let i=0;i<units.length;i++) {
      const ch=units[i];
      if(/^\p{Script=Han}$/u.test(ch)) {
        if(i) grams.add(units[i-1]+ch);
      } else grams.add(ch);
    }
    const minChars=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(core)?9:14;
    if(core.replace(/\s/g,'').length<minChars || grams.size<4) return null;
    const links=[...new Set([...(item.links||[]),...(raw.match(urls)||[])].map(canonicalLink))].sort();
    const signals=markers.map(([,rx])=>(body.match(rx)||[]).join('/'));
    const nums=(body.match(/[+-]?\d+(?:[.,:/-]\d+)*[%万亿年月日倍时秒元]?/g)||[]).join('|');
    const names=(raw.match(/\b[A-Z][A-Za-z0-9]{2,}\b/g)||[]).filter(w=>!['The','This','Our','Today','New','All','Just','Now','Breaking'].includes(w));
    const result={core,grams,names,links:links.join('\n'),signals,nums,extra:item.extra || /…$|\.{3}$/.test(body)};
    cache.set(item,result);
    return result;
  }
  function compare(a,b,overlapCount) {
    const [small,big]=a.grams.size<b.grams.size?[a.grams,b.grams]:[b.grams,a.grams];
    let common=overlapCount ?? 0;
    if(overlapCount==null) for(const k of small) if(big.has(k)) common++;
    const overlap=common/small.size;
    const similarity=2*common/(big.size+small.size);
    if(common<5 || (similarity<.54 && overlap<.83)) return null;
    const changes=[];
    for(let i=0;i<markers.length;i++) if(a.signals[i]!==b.signals[i])
      changes.push(a.signals[i]?markers[i][0]:'表述变化');
    if(a.nums!==b.nums) changes.push('数字变化');
    if(a.links!==b.links) changes.push(a.links?'来源变化':'链接不同');
    if(a.extra || b.extra) changes.push('含媒体、引用或截断内容');
    // Changed names, polarity, or one extra substantive word must survive even a very high overlap.
    const duplicate=!changes.length && a.core===b.core;
    if(!duplicate && !changes.length) changes.push('补充或改写');
    return {similarity,duplicate,changes:[...new Set(changes)]};
  }
  const describe=item=>item.publication || (handle(item.author)?'@'+handle(item.author):t('另一条内容'));
  function difference(r,ref) {
    const a=r.f, b=ref.f;
    const lines=[];
    if(a.nums!==b.nums) {
      const prior=b.nums.split('|').filter(Boolean), now=a.nums.split('|').filter(Boolean);
      const added=now.filter(v=>!prior.includes(v));
      const removed=prior.filter(v=>!now.includes(v));
      if(added.length&&!removed.length) lines.push(t('新增数字　')+added.join(t('、')).slice(0,65));
      else lines.push(t('数字对照　')+(prior.join(t('、'))||t('无')).slice(0,55)+' → '+(now.join(t('、'))||t('无')).slice(0,55));
    }
    if(a.links!==b.links && a.links) {
      const other=new Set(b.links.split('\n'));
      const url=a.links.split('\n').find(link=>!other.has(link));
      if(url) lines.push(t('不同链接　')+url.slice(0,95));
    }
    const clauses=r.item.text.split(/[。！？\n]|[.!?]\s+/).map(s=>s.trim()).filter(Boolean);
    const extra=clauses.find(s=>s.length>3 && !b.core.includes(simplify(F.norm(s))));
    if(extra && clauses.length>1) lines.push(t('差异片段　')+extra.slice(0,90));
    return lines.join('\n');
  }
  const join=(...lines)=>lines.filter(Boolean).join('\n');
  // Pair scores are weakly keyed; evicting vectors also releases comparisons.
  const similarities=new WeakMap();
  function cosine(a,b){
    if(!a||!b)return -1;
    let prior=similarities.get(a);
    if(!prior)similarities.set(a,prior=new WeakMap());
    if(prior.has(b))return prior.get(b);
    let score=0;
    for(let i=0;i<384;i++)score+=a[i]*b[i];
    prior.set(b,score);
    return score;
  }
  // Use the same checks for temporary comparisons and saved examples. Persist
  // only the comparison keys, never the caption, link or named entities.
  const eventKey=t=>t.replace(/cancell?ed/g,'取消').replace(/postponed/g,'推迟').replace(/delayed/g,'延迟')
    .replace(/confirmed/g,'已确认').replace(/fixed/g,'修复').replace(/update[ds]?/g,'更新')
    .replace(/evidence/g,'证据').replace(/study/g,'研究').replace(/report/g,'报告');
  const tagKey=t=>(t.match(/@[\w]{1,15}|\b(?:usd|eur|gbp|cny|jpy)\b|[$¥€£]/gi)||[]).sort().join(',');
  const up=/增加|上涨|上升|提升|增长|提高|上调|涨价|翻倍|开放|允许|支持|扩大|上昇|増加|\b(?:increas\w*|up|rise|rises|rose|grow\w*|grew|gains?|higher|allow\w*|expand\w*|open\w*)\b/i;
  const down=/减少|降低|下降|下调|下跌|收缩|关闭|禁止|反对|缩减|減少|下落|\b(?:decreas\w*|drop\w*|down|fell|fall\w*|declin\w*|lower|ban\w*|clos\w*|reduc\w*)\b/i;
  function semanticGuard(a,b){
    if(a.extra||b.extra)return '媒体或截断';
    if(a.nums!==b.nums)return '数字变化';
    if(a.links!==b.links)return '来源变化';
    if(a.names.some(w=>!b.names.includes(w)) && b.names.some(w=>!a.names.includes(w)))return '可能涉及不同实体';
    if(a.signals[0] || b.signals[0])return '否定或疑问';
    if(eventKey(a.signals[1])!==eventKey(b.signals[1]) || eventKey(a.signals[2])!==eventKey(b.signals[2]))return '进展或材料有变化';
    const caution=/否定|推翻|澄清|反驳|被迫|辟谣|谣言|但是|然而|あくまで|ません|ない|反対|아니|않|반대|\b(?:nein|nicht|kein|never|nunca|sin|pas|aucun|non|ni|нет|не|sem|denied|rejects?|refutes?|unlikely|allegedly|rumou?rs?|instead|except|unless|yet)\b/iu;
    if(caution.test(a.core)||caution.test(b.core))return '可能存在限定或反驳';
    if(tagKey(a.core)!==tagKey(b.core))return '账号或金额单位不同';
    if((up.test(a.core)&&down.test(b.core))||(up.test(b.core)&&down.test(a.core)))return '变化方向不同';
    const size=s=>s.replace(/\s/g,'').length;
    if(Math.max(size(a.core),size(b.core))>3.7*Math.min(size(a.core),size(b.core)))return '篇幅差异较大';
    return '';
  }
  const guardCache=new WeakMap();
  function learningKey(item){
    if(!guardCache.has(item))guardCache.set(item,makeKey(item));
    return guardCache.get(item);
  }
  function makeKey(item){
    if(item.protected || !eligible(item))return;
    const f=features(item);
    if(semanticGuard(f,f))return;
    const key=F.rep.hash(JSON.stringify([f.nums,f.links,[...(item.domains||[])].sort(),
      f.signals.slice(1).map(eventKey),tagKey(f.core),up.test(f.core),down.test(f.core),[...f.names].sort()]));
    return {key,size:f.core.replace(/\s/g,'').length};
  }
  function decode(data){
    if(!data)return null;
    const raw=atob(data);
    return raw.length===1536?new Float32Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer):null;
  }
  function eligible(item) {
    const f=features(item);
    return !!f && !f.extra && item.text.length<=600;
  }
  function compareVectors(a,b,threshold){
    const score=cosine(a.vec,b.vec);
    if(score<.83)return null;
    const guard=semanticGuard(a.f,b.f);
    return {similarity:score,semantic:true,guard,duplicate:!guard && score>=threshold,
      changes:[guard||'语义相近']};
  }
  function timeline(settings,site='x') {
    const c={...F.defaults,...settings};
    const active=c.enabled && !c.offSites.includes(site);
    const mode=active?c.xMode:'off';
    const basic=F.evaluate({...c,repeat:mode==='off' && c.repeat},site);
    const trust=graph(c,site);
    // Only detached, previously visible representatives remain in memory, never DOM nodes.
    const history=new Map();
    function remember(item) {
      if(mode==='off'||!item.id)return;
      // A media-only original can still be identified by a later quote.
      if(!features(item) && (site!=='x'||item.text?.length>1800))return;
      history.delete(item.id);
      history.set(item.id,{item,at:Date.now()});
      while(history.size>200) history.delete(history.keys().next().value);
    }
    function prepare(item,seen,index,vectors) {
      const result=basic(item,seen);
      if(active && !result.manual && !result.pinned && c.postRules){
        const rule=c.postRules.match(item,vectors,c.xSemantic==='eco'?.94:.90);
        if(rule)return {item,index,rank:0,result:{manual:true,rule,note:'',reason:FeedSieveBlocks.describe(rule)}};
      }
      const path=active && !result.reason?trust(item):null;
      if(path) {
        result.trail=path;
        result.note=join(path.detail,result.note);
      }
      const rank=result.pinned?5:path?4-path.hops:0;
      const f=mode!=='off' && !result.reason?features(item):null;
      const vec=f && c.xSemantic!=='off' && vectors?.get(item.text);
      return {item,result,rank,f,index,vec};
    }
    function analyze(items,vectors) {
      const seen=new Set(), current=items.map((item,i)=>prepare(item,seen,i,vectors));
      const threshold=c.xSemantic==='eco'?.94:.90;
      if(mode==='off') return current.map(r=>r.result);
      const byGram=new Map(),embedded=[];
      function index(r){
        if(r.vec)embedded.push(r);
        for(const token of r.f.grams) {
          if(!byGram.has(token)) byGram.set(token,[]);
          byGram.get(token).push(r);
        }
      }
      const sources=site==='x' && items.some(item=>item.quote?.bare)?new Set():null;
      function includeSource({item,result}){
        if(!sources || result.reason || result.kind==='repeat' || item.ad)return;
        if(item.id)sources.add(item.id);
        if(item.quote)sources.add(item.quote.id);
      }
      for(const item of items) history.delete(item.id);
      for(const [id,entry] of history) {
        if(Date.now()-entry.at>1800000) {history.delete(id);continue;}
        const old=prepare(entry.item,seen,-1,vectors);
        includeSource(old);
        if(old.f) index(old);
      }
      // Use feed order for change labels. Only equivalent posts compete on trust.
      const groups=new Map();
      for(const r of current) {
        if(!r.f) continue;
        let best=null;
        const candidates=new Map();
        for(const token of r.f.grams) for(const a of byGram.get(token)||[])
          candidates.set(a,(candidates.get(a)||0)+1);
        for(const [a,n] of candidates) {
          if(n<5) continue;
          if(a.item.id && a.item.id===r.item.id) continue;
          const cmp=compare(r.f,a.f,n);
          if(!cmp) continue;
          if(cmp.duplicate) {best={a,cmp};break;}
          if(!best || cmp.similarity>best.cmp.similarity) best={a,cmp};
        }
        if(r.vec && !best?.cmp.duplicate) {
          let nearest;
          for(const a of embedded) {
            if(a.item.id && a.item.id===r.item.id)continue;
            const cmp=compareVectors(r,a,threshold);
            if(!cmp)continue;
            if(cmp.duplicate && groups.has(a)){
              // Prevent chaining weak similarities through a single common member.
              if(!groups.get(a).every(v=>v.f.core===r.f.core || compareVectors(r,v,threshold)?.duplicate)) continue;
            }
            if(!nearest || (+cmp.duplicate > +nearest.cmp.duplicate) ||
              (cmp.duplicate===nearest.cmp.duplicate && cmp.similarity>nearest.cmp.similarity))nearest={a,cmp};
          }
          if(nearest && (nearest.cmp.duplicate||!best||nearest.cmp.guard))best=nearest;
        }
        if(best?.cmp.duplicate) {
          const group=groups.get(best.a)||[best.a];
          group.push(r);
          groups.set(best.a,group);
        } else {
          index(r);
          if(best) r.change=best;
        }
      }
      const winners=new Map();
      for(const [base,list] of groups) {
        const winner=list.reduce((w,r)=>r.rank>w.rank?r:w);
        winners.set(base,winner);
        winner.change=base.change;
        for(const r of list) {
          if(r===winner || r.index<0 || r.result.pinned) continue;
          const why=t(winner.rank>r.rank?'优先保留信任路径更短的来源。':'优先保留先出现的版本。');
          r.result.match=winner.item;
          r.result.kind='repeat';
          const semantic=r.f.core!==winner.f.core;
          const score=semantic?cosine(r.vec,winner.vec):0;
          if(semantic && (score<threshold || semanticGuard(r.f,winner.f))) {
            delete r.result.kind;
            delete r.result.match;
            continue;
          }
          r.result.semantic=semantic;
          r.result.badge=semantic?'语义重复':'相似转述';
          if(mode==='fold') r.result.reason=r.result.badge;
          const explanation=semantic?t('本地向量相似度 {0}，达到阈值 {1}。',score.toFixed(3),threshold.toFixed(2)):t('去掉转发套话、统一常见发布措辞后正文相同。');
          r.result.note=join(explanation+why,winner.result.trail?.names,r.result.note);
        }
      }
      for(const r of current) {
        if(!r.change || r.result.kind==='repeat') continue;
        const {a,cmp}=r.change;
        const ref=winners.get(a)||a;
        r.result.kind=cmp.semantic && !cmp.guard?'related':'change';
        r.result.badge=cmp.changes[0];
        r.result.match=ref.item;
        const comment=cmp.semantic?t('本地向量相似度 {0}。',cmp.similarity.toFixed(3))+(cmp.guard?t('{0}，保留两条。',t(cmp.guard)):t('未达到折叠阈值，保留两条。')):
          t('与 {0} 的文字有重合。保留原因为{1}。',describe(ref.item),cmp.changes.map(key=>t(key)).join(t('、')));
        r.result.note=join(comment,difference(r,ref),r.result.note);
      }
      if(sources)for(const r of current){
        const {item,result}=r,q=item.quote;
        if(q?.bare && !item.text && !item.ad && !result.reason && !result.pinned && sources.has(q.id)){
          result.kind='repeat';
          result.badge='重复引用';
          if(mode==='fold')result.reason=result.badge;
          result.note=join(t('同一条原帖已在本页出现，这次引用没有附加评论或媒体。'),result.note);
          result.match={id:q.id,author:'@'+q.author,text:''};
        }
        includeSource(r);
      }
      return current.map(r=>r.result);
    }
    return {analyze,remember,clear:()=>history.clear()};
  }
  F.X={timeline,graph,handle,identity,describe,compare,features,eligible,decode,cosine,semanticGuard,learningKey};
})();
