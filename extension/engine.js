(() => {
  'use strict';
  const sites = {
    x: ['X / Twitter','时间线、搜索及帖子回复'],
    instagram: ['Instagram','首页帖子、图片和 Reels 短视频'],
    substack: ['Substack','文章列表、刊物归档和 Notes'],
    reddit: ['Reddit','新版和旧版的帖子列表'],
    weibo: ['微博','桌面版信息流与综合搜索'],
    zhihu: ['知乎','推荐、关注与热榜'],
    tieba: ['百度贴吧','吧内主题列表'],
    v2ex: ['V2EX','首页、节点列表与主题回复'],
    hn: ['Hacker News','新闻列表'],
    web: ['其他网站','右键屏蔽，按网站单独保存规则']
  };
  const rules = {
    ad: ['推广广告','识别平台标注的广告和赞助帖','megaphone',true],
    bait: ['诱导互动','转发抽奖、互粉互赞、评论领资料','heart',true],
    spam: ['营销引流','加群领福利、付费带单、稳赚承诺','link',true],
    hype: ['夸张标题','震惊体、故弄玄虚的悬念标题','spark',false],
    repeat: ['重复内容','当前列表中只保留首次出现的相同长文本','copy',false],
    short: ['灌水短评','只含“顶”“打卡”“沙发”等的短帖','bubble',false]
  };
  const {t}=FeedSieveI18n;
  const defaults = {language:'auto', enabled:true, muted:[], kept:[], opinions:[], peers:[], offSites:[],customSites:[],
    weiboBlockEnabled:true,weiboAuthors:[
      '奥卡姆剃刀','陈震同学','吴小杰WJie','前HR本人','猩猩吸猩猩','简直笑哭了',
      '飞象网项立刚','大象观点','猫贰Max','IT大智','五桶工坊','子午侠士',
      '朱海辉Tech','张子钿','小蒜苗长','Navis-慢点评测','南归孤夷','正直的磊哥',
      '张轩宇2027','一针见车','黑评VVV','折腾de老猫','是奶霸','爱叨叨的Steven',
      '未来的学习笔记','50老黄兔','李爷无为','桂哥猎手VIP777','新渠道李霸天','东方电影传奇',
      '饭团先生Ffans','笑看红绿','贾佳HondaYes','钊哥科普','林步里','互联网料哥',
      '电车总裁','帆视界-EV','吴师傅MasterWu','桥边男孩May','收集老照片','李英航',
      '灰产圈_','科技先生','首席线索官','高辉_000157','生产队巡查员','趣你的书小生',
      '朱朱董事长','老林的佛系车库','邓凳Max','基准线Ing','隔b老周','冒个大泡泡2024',
      '博宝丽设计工作室','挖掘机小晴天','逐光智研所','大河之南111','岚论','老凡笔记-',
      'AD手机摄影版','可颂八分酥','第十一张相片','丁声基','奥德赛_M','春哥爱说车',
      '文活武使','清风明月小酒','卡尔Peter','车界新风尚','李子肠Lee','熊哥AI逆袭笔记'
    ],
    v2exReading:true,v2exDecode:true,v2exMembers:true,v2exCheckIn:false,
    profilesEnabled:true,halfLife:14,learnManual:true,learnRules:true,
    videoDedupe:true,speechDedupe:true,localSpeech:false,
    xMode:'fold', xChain:true, xEdges:[], xSemantic:'balanced', savedSources:[], interests:[],
    ...Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,v[3]]))};
  const patterns = {
    bait: /(?:转发|转推|轉發|点赞|點贊|关注|關注|评论|評論|留言|回复|回覆).{0,12}(?:抽奖|抽獎|抽送|抽\d+位|送现金|领(?:取)?(?:资料|福利|链接|源码|教程|完整版)|领取红包)|(?:互粉互赞|互赞互粉|关注必回|有粉必回|互关必回|扣[1一]领取)|\b(?:rt|retweet|repost|like|follow|tag (?:a|\d+) friends?)\b.{0,35}\b(?:to win|to enter|giveaway|for a chance to win)\b|\b(?:follow for follow|like for like|comment ["'“]?\w+["'”]? (?:and i.ll|to get))\b/iu,
    spam: /(?:加我(?:微信|微|vx|v信)|扫码进群|扫码加群|私信(?:我)?(?:领|拿|获取|入群|进群|加群)|进群(?:领|免费|获取)|免费带单|老师带单|稳赚不赔|躺赚[0-9千万百]|日赚\d{3,}|(?:加|联系)(?:vx|v信|薇信)[:：\d]|(?:限时|限量)免费领取)|\b(?:dm me (?:to (?:join|claim)|for (?:access|signals|free))|join (?:my|our) (?:free |vip )?(?:telegram|whatsapp|signals group)|guaranteed (?:profits?|returns?)|earn \$\d+ (?:daily|per day))\b/iu,
    hype: /^(?:震惊[!！:：]|惊呆了|不看后悔|必看[!！]|全网炸了)|(?:99%的人都不知道|看完我沉默了|最后一个绝了|千万别让.{1,8}知道|删前速看|错过再等一年)|\b(?:you won.t believe|what happens next will|doctors hate this|this one weird trick)\b/iu,
    short: /^(?:顶+|顶一下|路过|沙发|板凳|前排|打卡|占楼|蹲一个|来了|已阅|留名|吃瓜|666+|\+1|first|bump|following|nice post|great post|gm|lfg)[\p{P}\s\p{Extended_Pictographic}\uFE0F]*$/iu
  };
  const norm = value => String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim();
  const account = value => norm(value).replace(/^(?:@|\/?u\/)/,'');
  function compile(config) {
    const c = {...defaults,...config};
    const list = k=>c[k].map(norm).filter(Boolean);
    const muted = list('muted'), kept = list('kept');
    return (item, seen = new Set(), source)=>{
      const text = norm(item.text);
      if (!c.enabled || item.protected || kept.some(w=>text.includes(w))) return '';
      const word = muted.find(w=>text.includes(w));
      if (word) {if(source)source.seed='keyword';return t('屏蔽词「{0}」',word);}
      if (c.ad && item.ad) {if(source)source.seed='ad';return rules.ad[0];}
      for (const key of ['bait','spam','hype','short']) {
        if (c[key] && patterns[key].test(text)) return rules[key][0];
      }
      if (c.repeat && text.length >= 24) {
        if (seen.has(text)) return rules.repeat[0];
        seen.add(text);
      }
      return '';
    };
  }
  // Exchange data only. Imported opinions cannot change personal rules or enable themselves.
  function validateOpinions(list) {
    if (!Array.isArray(list) || !list.length || list.length > 500) throw Error('请提供 1 至 500 条判断');
    return list.map(o=>{
      const valid = (s,n)=>typeof s === 'string' && s.length <= n && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
      if (!o || !valid(o.site,12) || !Object.hasOwn(sites,o.site) ||
          !valid(o.author,80) || !account(o.author) || !valid(o.reason,100) || !o.reason.trim() ||
          !['keep','mute'].includes(o.vote) || !valid(o.topics,160) ||
          !Number.isSafeInteger(o.date) || o.date <= 0 || o.date > Date.now()+60000) throw Error('判断记录格式有误');
      const {site,author,topics,vote,reason,date}=o;
      return {site,author,topics,vote,reason,date};
    });
  }
  const lifetime = 90*86400000;
  function evaluate(config,site) {
    const c = {...defaults,...config}, basic=compile(c), index=new Map();
    const weiboAuthors=site==='weibo' && c.weiboBlockEnabled
      ? new Set(c.weiboAuthors.map(account).filter(Boolean)) : null;
    function add(list,source) {
      for (const o of list) {
        if (o.site!==site) continue;
        const id=account(o.author);
        if (!index.has(id)) index.set(id,[]);
        index.get(id).push({...o,source,words:o.topics.split(/[,，]/).map(norm).filter(Boolean)});
      }
    }
    add(c.opinions,'');
    for (const p of c.peers) if (p.enabled) add(p.list,p.name);
    return (item,seen)=>{
      if (!c.enabled || c.offSites.includes(site)) return {reason:'',note:''};
      if(c.hiddenPosts?.has(item.token))return {reason:'已手动屏蔽',manual:true,note:''};
      const text=norm(item.text),author=account(item.author);
      const hits=(index.get(author) || []).filter(o=>
        (!o.source || Date.now()-o.date < lifetime) && (!o.words.length || o.words.some(w=>text.includes(w))));
      const own=hits.filter(o=>!o.source);
      const keep=own.some(o=>o.vote==='keep') || c.kept.some(w=>text.includes(norm(w)) && norm(w));
      const source={};
      const blocked=weiboAuthors && (weiboAuthors.has(author) ||
        weiboAuthors.has(account(item.username)) || weiboAuthors.has(account(item.profileName)) ||
        weiboAuthors.has(item.uid));
      const reason=item.protected || keep ? '' : own.length ? '个人屏蔽' :
        blocked ? '微博作者黑名单' : basic(item,seen,source);
      const split=new Set(hits.map(o=>o.vote)).size>1;
      const note=hits.map(o=>(o.source || t('我'))+' · '+(t(o.vote==='keep'?'推荐':'少看'))+' · '+o.reason).join('\n');
      return {...source,reason,note,split,pinned:!!(item.protected || keep)};
    };
  }
  function webSettings(config,host){
    const site=config.customSites.find(s=>s.host===host);
    return {enabled:site?site.enabled:!config.offSites.includes('web'),words:site?.words||[]};
  }
  function webJudge(config,host,hiddenPosts){
    const {words}=webSettings(config,host);
    const muted=words.map(norm).filter(Boolean),keep=config.kept.map(norm).filter(Boolean);
    return item=>{
      if(hiddenPosts?.has(item.token))return {reason:'已手动屏蔽',manual:true,note:''};
      const text=norm(item.text);
      if(keep.some(w=>text.includes(w)))return {pinned:true};
      const hit=muted.find(w=>text.includes(w));
      return hit?{reason:t('屏蔽词「{0}」',hit),seed:'keyword'}:{};
    };
  }
  globalThis.FeedSieve = {sites,rules,defaults,norm,account,compile,evaluate,validateOpinions,lifetime,webSettings,webJudge};
})();
