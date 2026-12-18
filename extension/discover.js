'use strict';
const D=F.discovery;
let records=[],selected='ranked',loaded=false;
let profiles=[],historyError=false,version=0,display;
const R=F.rep;
const privateWindow=chrome.extension.inIncognitoContext;
async function archive(op,params={}){
  const result=await chrome.runtime.sendMessage({type:'profiles',op,...params});
  if(!result || result.error || result.denied)throw Error('档案不可用');
  return result;
}
async function reloadHistory(){
  const v=++version;
  try{
    const response=privateWindow?{profiles:[]}:await archive('read');
    if(v!==version)return;
    historyError=false;
    profiles=response.profiles;
  }catch{
    profiles=[];historyError=true;
  }
  render();
}
function askErase(s){
  $('confirmTitle').textContent=s?'删除 '+s.name+' 的档案？':'清空所有档案并暂停记录？';
  $('confirmText').textContent=s?'此操作不可撤销。重新浏览该来源时可再次积累记录。':'此操作不可撤销。收藏、过滤规则和信任关系将保留。你可以随时重新开启。';
  $('applyErase').onclick=async()=>{
    $('confirmation').close();
    try{
      if(s){
        const tabs=await chrome.tabs.query({});
        await Promise.all(tabs.map(t=>chrome.tabs.sendMessage(t.id,{type:'forgetProfile',id:s.id}).catch(()=>{})));
      }
      await archive(s?'delete':'clear',s?{id:s.id}:{});
      await reloadHistory();
      toast(s?'已删除此档案':'已清空并暂停记录');
    }catch{toast('未能删除，请重新打开推荐页');}
  };
  $('confirmation').showModal();
}
function historyBlock(h,full){
  const box=node('div','historyBlock');
  const top=node('div','flex');
  const label=h.muted?'个人屏蔽':h.days<2?'积累中':h.ready?'跨天推荐':'继续观察';
  top.append(node('strong','grow',label+' · '+h.days+' 天 / '+h.total+' 条'),node('strong','score','信誉 '+h.score+' / 100'));
  box.append(top);
  const info=[h.count+' 条保留',h.duplicates+' 条重复',h.blocked+' 条过滤',h.updates+' 条增量'];
  box.append(node('small','',info.join(' · ')));
  if(h.route)box.append(node('small','trail',h.route));
  if(full){
    box.append(node('small','',h.data+' 条资料线索 · '+h.hits+' 条命中兴趣 · 最近记录 '+R.date(h.last)));
    box.append(node('small','', '衰减后样本权重 '+h.mass.toFixed(1)+' · 平滑保留率 '+Math.round(h.rate*100)+'%'));
    box.append(node('small','trail',h.hold || '多日有新内容，近期保留率和推荐线索达到要求'));
    const bars=node('div','bars');
    const day=R.day();
    for(let d=day-29;d<=day;d++){
      const bucket=h.series.find(x=>x.day===d);
      const bar=node('div','bar');
      if(bucket){
        bar.style.height=(bucket.total*5+3)+'px';
        const kept=node('div','kept');
        kept.style.height=(bucket.kept/bucket.total*100)+'%';
        bar.append(kept);
      }
      bar.title=R.date(d)+(bucket?' · 保留 '+bucket.kept+' / '+bucket.total:' · 无记录');
      bars.append(bar);
    }
    box.append(bars,node('small','legend','近 30 天 · 绿色为保留，灰色为重复或过滤'));
  }
  return box;
}
const byPlatform=r=>!$('platform').value||r.site===$('platform').value;
function link(label,url,site,cls){
  const el=node('a',cls,label),dest=D.safe(url,site);
  if(dest){el.href=dest;el.target='_blank';el.rel='noopener noreferrer';}
  return el;
}
function card(s,index){
  const el=node('article','panel');
  const head=node('div','flex'), info=node('div','grow');
  const saved=config.savedSources.some(v=>v.id===s.id);
  const mark=node('button','bookmark',saved?'已收藏':'收藏');
  mark.setAttribute('aria-pressed',String(saved));
  mark.onclick=async()=>{
    const {id,name,site,profile}=s;
    const next=saved?config.savedSources.filter(v=>v.id!==id):[{id,name,site,profile},...config.savedSources];
    if(await save({savedSources:next},saved?'已取消收藏':'已收藏来源'))render();
  };
  const details=[F.sites[s.site][0],s.category,s.by,selected==='profiles'?s.id.split(':')[1]:s.total?'本页 '+s.count+' / '+s.total+' 条不同内容':''].filter(Boolean);
  info.append(node('h2','',s.name),node('small','',details.join(' · ')));
  const symbol=selected==='ranked'?String(index+1).padStart(2,'0'):s.name.replace(/^@/,'').charAt(0).toUpperCase();
  head.append(node('div','avatar',symbol),info,mark);
  el.append(head);
  if(selected==='profiles')el.append(historyBlock(s,true));
  else if(s.history && s.history.days>1)el.append(historyBlock(s.history,false));
  if(s.why||s.reasons)el.append(node('p','',s.why||s.reasons.join(' · ')||(s.count===1?'目前仅有一条可读样本，建议先读原文。':'有多条保留内容，可先核对原文。')));
  if(s.samples?.length){
    const refs=node('div','refs');
    for(const post of s.samples.slice(0,selected==='read'?1:2)){
      const a=link(post.title,post.href,s.site,'sample');
      a.title=post.title;
      refs.append(a);
    }
    el.append(refs);
  }
  const visit=node('div','visit');
  const pub=s.site==='substack'&&!new URL(s.profile).pathname.startsWith('/@');
  visit.append(link(pub?'前往刊物主页 ↗':'查看作者主页 ↗',s.profile,s.site));
  if(pub)visit.append(link('浏览往期文章',new URL('/archive',s.profile).href,s.site));
  if(selected==='profiles'){
    const del=node('button','delete','删除档案');
    del.onclick=()=>askErase(s);
    visit.append(del);
  }
  el.append(visit);
  return el;
}
function render(reuse=false){
  if(!config)return;
  if(!reuse || !display)display=R.combine(records,profiles,config);
  const rows=display.ranked;
  $('historyPanel').hidden=selected!=='profiles';
  $('archiveControls').hidden=privateWindow;
  $('archiveSwitch').replaceChildren(toggle('跨天信誉',config.profilesEnabled,v=>save({profilesEnabled:v})));
  $('halfLife').value=String(config.halfLife);
  $('archiveState').textContent=historyError?'档案不可用，使用本页样本':!config.profilesEnabled?'已暂停 · 档案仍可查看':!config.enabled?'全局过滤已暂停':'已开启 · '+profiles.length+' 个来源';
  $('storageStatus').textContent=privateWindow?'无痕窗口不读取或记录长期档案。':profiles.length+' / 320 个来源 · 每个来源最多 64 条 · 每次打开或刷新时重算';
  $('erase').disabled=!profiles.length;
  const q=F.norm($('sourceFilter').value);
  const all=rows.filter(byPlatform);
  const lists={ranked:all.filter(s=>s.ready),read:all.filter(s=>!s.ready),
    profiles:display.histories.filter(s=>byPlatform(s)&&F.norm(s.id+' '+s.name).includes(q)),
    starter:D.starters, saved:config.savedSources.filter(byPlatform).map(s=>rows.find(v=>v.id===s.id)||s)};
  if(!loaded){if(selected!=='profiles')selected=lists.ranked.length?'ranked':lists.read.length?'read':'starter';loaded=true;}
  for(const b of document.querySelectorAll('[data-list]'))b.setAttribute('aria-pressed',String(b.dataset.list===selected));
  $('platform').hidden=selected==='starter';
  $('explain').textContent={
    ranked:'优先参考跨天记录，附上当前页面可读样本。',
    profiles:'按记录日期衰减。信任路径按当前规则计算。',
    read:'样本、推荐线索不足或重复偏多，先读原文再决定是否长期关注。',
    starter:'人工精选的 AI 与工程刊物，独立于兴趣筛选。部分文章需付费。',
    saved:'只保存在本机，不会替你关注、订阅或付费。'
  }[selected];
  const out=$('list');
  const candidates=lists[selected];
  out.replaceChildren(...candidates.slice(0,40).map(card));
  if(!candidates.length){
    const banner=node('div','panel empty');
    banner.append(node('h2','',selected==='profiles'?'暂无匹配的档案':selected==='saved'?'还没有收藏来源':'暂时没有符合条件的来源'),
      node('small','',selected==='profiles'?'浏览 X 或 Substack 后刷新。第二天有新内容时开始跨天比较。':selected==='saved'?'点击来源旁的「收藏」即可保存。':'打开 X 时间线或 Substack 文章列表，浏览几条内容后刷新推荐。也可减少兴趣词。'));
    const starter=node('button','','浏览精选刊物 →');
    starter.onclick=()=>switchTo('starter');
    banner.append(starter);out.append(banner);
  }
  if(candidates.length>40){
    let shown=40;
    const more=node('button','action','显示更多');
    more.onclick=()=>{
      for(const s of candidates.slice(shown,shown+40))more.before(card(s,shown++));
      if(shown>=candidates.length)more.remove();
    };
    out.append(more);
  }
}
function switchTo(name){selected=name;render(true);}
async function refresh(){
  $('refresh').disabled=true;
  try{
    const tabs=await chrome.tabs.query({currentWindow:true});
    const result=[];
    for(let i=0;i<tabs.length;i+=8){
      result.push(...await Promise.all(tabs.slice(i,i+8).map(t=>chrome.tabs.sendMessage(t.id,{type:'recommendations'}).catch(()=>null))));
    }
    const live=result.filter(r=>r?.samples?.length);
    records=live.flatMap(r=>r.samples);
    const n=new Set(records.map(r=>r.href)).size;
    loaded=false;await reloadHistory();
    $('counts').textContent=n?live.length+' 个页面 · '+n+' 条样本':'当前窗口暂无页面样本';
  }finally{$('refresh').disabled=false;}
}
for(const button of document.querySelectorAll('[data-list]'))button.onclick=()=>switchTo(button.dataset.list);
$('platform').onchange=()=>render(true);
$('sourceFilter').oninput=()=>render(true);
$('viewProfiles').onclick=()=>switchTo('profiles');
$('cancelErase').onclick=()=>$('confirmation').close();
$('erase').onclick=()=>askErase();
$('halfLife').onchange=()=>save({halfLife:Number($('halfLife').value)});
$('refresh').onclick=refresh;
chrome.storage.local.get(F.defaults).then(async c=>{
  config=c;
  wireWords('interests');
  chrome.storage.onChanged.addListener(async(changes,area)=>{
    if(area!=='local')return;
    config=await chrome.storage.local.get(F.defaults);
    tokens('interests');
    if(changes.interests && selected==='starter' && records.length)selected='ranked';
    if(changes.enabled||changes.offSites){records=[];$('counts').textContent='网站设置已变更，请刷新推荐';}
    if(changes.savedSources)render();
    else await reloadHistory();
  });
  await refresh();
});
