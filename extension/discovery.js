(() => {
  'use strict';
  const F=FeedSieve, {t}=FeedSieveI18n;
  const starters=[
    ['magazine.sebastianraschka.com','Ahead of AI','Sebastian Raschka','机器学习','追溯模型架构的技术来源，适合想从论文走到实现的读者。','how-us-and-chinese-llms-build-on','中美大模型如何借鉴彼此的设计'],
    ['www.interconnects.ai','Interconnects AI','Nathan Lambert','开源模型','从模型训练和评估看开源生态，帮助判断热门指标能说明什么。','can-you-trust-hugging-face-downloads','Hugging Face 下载量能衡量成功吗？'],
    ['newsletter.pragmaticengineer.com','The Pragmatic Engineer','Gergely Orosz','软件工程','关注工程团队的实际决策、基础设施和大型系统故障。','the-pulse-why-did-outlook-email-go','Outlook 邮件服务为什么中断了 24 小时？'],
    ['www.oneusefulthing.org','One Useful Thing','Ethan Mollick','AI 应用','从研究和实践看 AI 怎样改变日常工作与组织协作。','the-organizational-ai-gap','个人使用 AI 与组织落地之间的差距']
  ].map(([host,name,by,category,why,slug,title])=>({
    id:'substack:'+host,site:'substack',name,by,category,why,profile:'https://'+host+'/',
    samples:[{title,href:'https://'+host+'/p/'+slug}]
  }));
  const supported=h=>/^(?:[a-z0-9-]+\.)*substack\.com$/i.test(h)||starters.some(s=>new URL(s.profile).hostname===h);
  function safe(value,site){
    try{
      const u=new URL(value);
      if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
      if(site==='x'?u.hostname!=='x.com':!supported(u.hostname))return '';
      return u.origin+u.pathname;
    }catch{return '';}
  }
  const evidence=/实测|实验|基准测试|数据集|源代码|论文|复现|原始数据|调查报告|技术报告|故障复盘|\b(?:research|study|experiment|data set|dataset|methodology|benchmarks?|evidence|source code|postmortem|replication|analysis|measurements?)\b/i;
  function snapshot(site,item,result){
    if(!item.id || !item.text?.trim() || !result)return;
    let source,profile,name,href;
    if(site==='x'){
      const id=F.X.handle(item.author);
      if(!id||!/^\d+$/.test(item.id))return;
      name='@'+id;
      source='x:'+id;
      profile='https://x.com/'+id;
      href=profile+'/status/'+item.id;
    }else{
      profile=safe(item.profile,site);
      href=safe(item.id,site);
      if(!profile||!href||!item.author)return;
      source=site+':'+F.norm(item.author);
      name=item.publication||item.author;
    }
    const repeat=result.kind==='repeat';
    const rejected=!!item.ad || !!(result.reason&&!repeat);
    const title=(item.title||item.text).replace(/\s+/g,' ').trim();
    const data=!!item.links?.length || evidence.test(item.text);
    const change=result.kind==='change' && ['补充材料','来源变化','后续进展','数字变化'].includes(result.badge);
    return {site,source,profile,name:name.slice(0,90),href,
      title:rejected||repeat?'':title.slice(0,180),
      text:rejected||repeat?'':item.text.slice(0,480),
      repeat,rejected,data,change,hops:result.trail?.hops||0,pinned:!!result.pinned&&!item.protected};
  }
  function rank(records,interests=[]){
    const words=interests.map(F.norm).filter(Boolean);
    const groups=new Map(), distinct=new Map();
    for(const r of records){
      if(!r || !safe(r.profile,r.site)||!safe(r.href,r.site))continue;
      const key=r.site==='x'?'x:'+r.href.split('/').pop():r.href;
      const old=distinct.get(key);
      if(!old||r.rejected||(!old.rejected&&r.repeat))distinct.set(key,r);
    }
    for(const r of distinct.values()){
      if(!groups.has(r.source))groups.set(r.source,{
        id:r.source,profile:r.profile,name:r.name,site:r.site,total:0,samples:[],duplicates:0,blocked:0
      });
      const g=groups.get(r.source);
      if(r.name.length>g.name.length)g.name=r.name;
      g.total++;
      if(r.rejected){g.blocked++;continue;}
      if(r.repeat){g.duplicates++;continue;}
      const text=F.norm(r.text);
      if(text.length<8 || !r.title)continue;
      if(g.samples.some(s=>s.normal===text)){g.duplicates++;continue;}
      const matches=words.filter(w=>text.includes(w));
      const value=8*!!matches.length+2*r.data+2*r.change+(r.hops?1/r.hops:0)+Number(r.pinned);
      g.samples.push({href:r.href,title:r.title,value,normal:text,matches,data:r.data,change:r.change,hops:r.hops,pinned:r.pinned});
    }
    const list=[];
    for(const g of groups.values()){
      const n=g.samples.length;
      if(!n)continue;
      const hits=g.samples.filter(s=>s.matches.length).length;
      if(words.length&&!hits)continue;
      const materials=g.samples.filter(s=>s.data).length;
      const updates=g.samples.filter(s=>s.change).length;
      const depth=Math.min(...g.samples.filter(s=>s.hops).map(s=>s.hops));
      const trusted=Number.isFinite(depth)||g.samples.some(s=>s.pinned);
      // Smooth small samples and cap the volume bonus. No follower/like inputs.
      g.score=(n+1)/(g.total+3)*40+Math.min(n,5)*3+materials/n*15+updates/n*10+
        (trusted?10/(Number.isFinite(depth)?depth:1):0)+(words.length?hits/n*25:0);
      g.count=n;
      g.ready=!!(n>=2 && n/g.total>=.5 && (hits||materials||updates||trusted));
      g.reasons=[hits?t('{0} 条命中兴趣',hits):'',materials?t('{0} 条含链接或研究线索',materials):'',
        updates?t('{0} 条提供变化线索',updates):'',Number.isFinite(depth)?t('{0} 级信任',depth):trusted?t('个人保留'):'',
        g.duplicates?t('{0} 条重复',g.duplicates):'',g.blocked?t('{0} 条过滤',g.blocked):''].filter(Boolean);
      g.samples.sort((a,b)=>b.value-a.value);
      g.samples=g.samples.slice(0,2);
      list.push(g);
    }
    return list.sort((a,b)=>Number(!!b.ready)-Number(!!a.ready)||b.score-a.score||a.name.localeCompare(b.name));
  }
  F.discovery={starters,supported,safe,snapshot,rank};
})();
