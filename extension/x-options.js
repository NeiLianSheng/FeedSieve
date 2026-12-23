'use strict';
const help={
  fold:'折叠重复转述，保留识别到的新数字、来源和不同意见。可随时展开原文或查看对照。',
  mark:'显示转述提示和对照理由，保留相似内容。在 X 和 Substack 上由内容增量接管通用去重规则。',
  off:'停用相似度比对，恢复通用去重设置。信任链仍可显示推荐路径。'
};
for(const button of $('modes').children) button.onclick=()=>save({xMode:button.dataset.mode});
for(const button of $('semModes').children) button.onclick=()=>save({xSemantic:button.dataset.speed});
const speedHelp={
  balanced:'比较不同措辞和跨语言内容。相似度达到 0.90 时检查是否重复。每批最多 3 条，向屏幕外预读 300 像素。',
  eco:'只处理屏幕内的内容，每次 1 条，缓存减至 96 条。折叠阈值提高至 0.94。模型加载时占用的内存与均衡模式相近。',
  off:'不再调用本地模型，仅使用文字和链接规则。已加载的模型由 Chrome 在后台空闲时回收。'
};
$('goTrust').onclick=()=>location.hash='trust';
let example='same';
$('compareAuthor').value='@bob';
function setExample(id){
  example=id;
  const base=t('星云数据库发布了新版索引引擎，查询延迟降低 30%。');
  $('before').value=base;
  $('after').value=t({same:'快讯：{0}转发周知',update:'{0}更新：第二次实测降低了 38%。',counter:'{0}我不同意，这个测试没有控制缓存。'}[id],base);
}
for(const id of ['before','after'])$(id).oninput=()=>example=null;
let revision=0, comparison;
function preview(vectors){
  const a={text:$('before').value,id:'1',author:''};
  const b={text:$('after').value,id:'2',author:$('compareAuthor').value};
  const site=$('edgeSite').value;
  const [left,right]=F.X.timeline(config,site).analyze([a,b],vectors);
  const label=r=>r.reason?t('折叠 · ')+t(r.reason):r.badge?t('保留 · ')+t(r.badge):t('保留');
  const out=$('compareOutput');
  out.replaceChildren(node('b','', 'A　'+label(left)+'\nB　'+label(right)));
  const disabled=!config.enabled || config.offSites.includes(site);
  const info=disabled?t('当前过滤已暂停。'):config.xMode==='off'?t('增量识别已关闭。'):vectors?t('未检测到高相似度转述。'):t('文字规则未发现重复。');
  out.append(document.createTextNode([left.note,right.note].filter(Boolean).join('\n') || info));
  if(!vectors){
    comparison=null;
    revision++;
    $('compareStatus').textContent='';
    $('compareLocal').disabled=disabled || config.xMode==='off' || config.xSemantic==='off';
  }
}
$('compareLab').oninput=()=>preview();
$('compareLocal').onclick=async()=>{
  const current=++revision;
  const texts=[$('before').value,$('after').value];
  const status=$('compareStatus');
  if(!texts.every(text=>F.X.eligible({text}))){
    status.textContent=t('请使用有完整正文的句子，避免过短、截断或超过 600 字符。');
    return;
  }
  $('compareLocal').disabled=true;
  status.textContent=t('正在本机计算向量…');
  try{
    const res=await chrome.runtime.sendMessage({type:'xEmbed',texts});
    if(current!==revision)return;
    if(res?.busy){status.textContent=t('正在处理时间线，请稍后重试。');return;}
    if(!res?.vectors)throw Error();
    if(res.vectors.some(v=>!v)){status.textContent=t('包含未知符号或超过 96 个词元，本次仅使用文字规则。');return;}
    const vec=res.vectors.map(F.X.decode);
    comparison={vectors:new Map(texts.map((text,i)=>[text,vec[i]])),score:F.X.cosine(...vec).toFixed(3),
      load:res.cold?res.initMs:null,ms:res.ms};
    displayComparison();
  }catch{
    if(current===revision)status.textContent=t('模型暂不可用，已保留文字规则。请检查插件文件。');
  }finally{
    if(current===revision)$('compareLocal').disabled=false;
  }
};
$('cross').onclick=()=>{
  example=null;
  $('before').value='暴雨导致机场取消了今天的全部航班。';
  $('after').value='All flights at the airport were canceled today because of heavy rain.';
  preview();
  $('compareLocal').click();
};
for(const id of ['same','update','counter']){
  $(id).onclick=()=>{setExample(id);preview();};
}
function edgeLabel(site,id){return site==='substack'?id:'@'+id;}
$('edgeSite').onchange=()=>{
  $('from').value=$('to').value=$('compareAuthor').value='';
  $('to').placeholder=$('edgeSite').value==='x'?t('@用户名'):t('域名或 @账号');
  preview();
};
function displayComparison(){
  const {vectors,score,load,ms}=comparison;
  preview(vectors);
  $('compareStatus').textContent=t('余弦相似度 {0} · {1}两条共 {2} ms',score,load==null?'':t('加载 {0} ms · ',load),ms);
}
function renderIncrement(languageOnly){
  for(const [id,label] of [['learnManual','学习手动屏蔽的帖子'],['learnRules','学习屏蔽词和广告命中的帖子'],
    ['videoDedupe','比较视频画面'],['speechDedupe','比较音轨与字幕'],['localSpeech','无字幕时尝试本地语音识别']]){
    $(id).replaceChildren(toggle(t(label),config[id],value=>save({[id]:value})));
    if(id==='localSpeech')$(id).querySelector('input').disabled=!config.speechDedupe;
  }
  $('to').placeholder=$('edgeSite').value==='x'?t('@用户名'):t('域名或 @账号');
  for(const button of $('semModes').children) button.setAttribute('aria-pressed',String(button.dataset.speed===config.xSemantic));
  $('semHelp').textContent=config.xMode==='off'?t('内容增量已停用，模型不会运行。'):t(speedHelp[config.xSemantic]);
  for(const button of $('modes').children) button.setAttribute('aria-pressed',String(button.dataset.mode===config.xMode));
  $('modeHelp').textContent=t(help[config.xMode]);
  $('chainSwitch').replaceChildren(toggle(t('多级信任链'),config.xChain,v=>save({xChain:v})));
  const area=$('edges');
  area.replaceChildren();
  for(const edge of config.xEdges){
    const entry=node('div','entry flex');
    const body=node('div','grow');
    const site=edge.site||'x';
    body.append(node('b','',t(F.sites[site][0])+' · '+(edge.from?edgeLabel(site,edge.from):t('我'))+' → '+edgeLabel(site,edge.to)),
      node('small','',(edge.topics||t('全部话题'))+' · '+edge.reason));
    const del=node('button','',t('删除'));
    del.onclick=()=>save({xEdges:config.xEdges.filter(e=>e.id!==edge.id)},t('已删除推荐关系'));
    entry.append(body,del);
    area.append(entry);
  }
  if(languageOnly && comparison && !example)displayComparison();
  else preview();
}
$('edge').onsubmit=async event=>{
  event.preventDefault();
  const value=k=>$(k).value.trim();
  const site=$('edgeSite').value;
  const from=F.X.identity(site,value('from')),to=F.X.identity(site,value('to'));
  if(!to || (value('from')&&!from)) return toast(site==='x'?t('请输入有效的 X 用户名'):t('请输入支持的刊物域名或 @账号'));
  if(from===to) return toast(t('不能自己推荐自己'));
  if(!value('why')) return toast(t('请填写推荐理由'));
  if(config.xEdges.length>=500) return toast(t('最多支持 500 条推荐关系'));
  const topics=value('scope');
  if(config.xEdges.some(e=>(e.site||'x')===site && e.from===from && e.to===to && F.norm(e.topics)===F.norm(topics))) return toast(t('已有相同推荐关系和话题'));
  const edge={id:crypto.randomUUID(),site,from,to,topics,reason:value('why')};
  if(await save({xEdges:[...config.xEdges,edge]},t('已添加推荐关系'))){
    $('compareAuthor').value=edgeLabel(site,to);
    $('from').value=edgeLabel(site,to);
    $('to').value='';
    $('why').value='';
    preview();
  }
};
function peerLink(peer,site='x'){
  const field=site==='x'?'xSource':'subSource';
  const label=site==='x'?'X':'Substack';
  const form=node('form','linkForm');
  form.append(node('strong','',t('关联 {0} 推荐人',label)),node('small','',t('请自行核实来源。只有你已信任该推荐人时，启用的有效推荐才会加入信任链。留空保存可解绑。')));
  const line=node('div','flex');
  const input=node('input');
  input.placeholder=site==='x'?t('@推荐人'):t('刊物域名或 @账号');
  input.setAttribute('aria-label',t('关联 {0} 推荐人',label));
  input.maxLength=120;
  input.value=peer[field]?edgeLabel(site,peer[field]):'';
  line.append(input,node('button','action',t('保存关联')));
  form.append(line);
  form.onsubmit=e=>{
    e.preventDefault();
    const source=F.X.identity(site,input.value);
    if(input.value.trim() && !source) return toast(t('请输入有效的 {0} 来源',label));
    save({peers:config.peers.map(p=>p.id===peer.id?{...p,[field]:source}:p)},source?t('已关联推荐人'):t('已解除关联'));
  };
  return form;
}
