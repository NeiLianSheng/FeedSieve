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
const sampleText='星云数据库发布了新版索引引擎，查询延迟降低 30%。';
$('before').value=sampleText;
$('compareAuthor').value='@bob';
$('after').value='快讯：'+sampleText+'转发周知';
let revision=0;
function preview(vectors){
  const a={text:$('before').value,id:'1',author:''};
  const b={text:$('after').value,id:'2',author:$('compareAuthor').value};
  const site=$('edgeSite').value;
  const [left,right]=F.X.timeline(config,site).analyze([a,b],vectors);
  const label=r=>r.reason?'折叠 · '+r.reason:r.badge?'保留 · '+r.badge:'保留';
  const out=$('compareOutput');
  out.replaceChildren(node('b','', 'A　'+label(left)+'\nB　'+label(right)));
  const disabled=!config.enabled || config.offSites.includes(site);
  const info=disabled?'当前过滤已暂停。':config.xMode==='off'?'增量识别已关闭。':vectors?'未检测到高相似度转述。':'文字规则未发现重复。';
  out.append(document.createTextNode([left.note,right.note].filter(Boolean).join('\n') || info));
  if(!vectors){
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
    status.textContent='请使用有完整正文的句子，避免过短、截断或超过 600 字符。';
    return;
  }
  $('compareLocal').disabled=true;
  status.textContent='正在本机计算向量…';
  try{
    const res=await chrome.runtime.sendMessage({type:'xEmbed',texts});
    if(current!==revision)return;
    if(res?.busy){status.textContent='正在处理时间线，请稍后重试。';return;}
    if(!res?.vectors)throw Error();
    if(res.vectors.some(v=>!v)){status.textContent='包含未知符号或超过 96 个词元，本次仅使用文字规则。';return;}
    const vec=res.vectors.map(F.X.decode);
    preview(new Map(texts.map((t,i)=>[t,vec[i]])));
    status.textContent='余弦相似度 '+F.X.cosine(...vec).toFixed(3)+' · '+(res.cold?'加载 '+res.initMs+' ms · ':'')+'两条共 '+res.ms+' ms';
  }catch{
    if(current===revision)status.textContent='模型暂不可用，已保留文字规则。请检查插件文件。';
  }finally{
    if(current===revision)$('compareLocal').disabled=false;
  }
};
$('cross').onclick=()=>{
  $('before').value='暴雨导致机场取消了今天的全部航班。';
  $('after').value='All flights at the airport were canceled today because of heavy rain.';
  preview();
  $('compareLocal').click();
};
for(const [id,text] of Object.entries({same:'快讯：'+sampleText+'转发周知',update:sampleText+'更新：第二次实测降低了 38%。',counter:sampleText+'我不同意，这个测试没有控制缓存。'})){
  $(id).onclick=()=>{$('before').value=sampleText;$('after').value=text;preview();};
}
function edgeLabel(site,id){return site==='substack'?id:'@'+id;}
$('edgeSite').onchange=()=>{
  $('from').value=$('to').value=$('compareAuthor').value='';
  $('to').placeholder=$('edgeSite').value==='x'?'@用户名':'域名或 @账号';
  preview();
};
function renderIncrement(){
  for(const button of $('semModes').children) button.setAttribute('aria-pressed',String(button.dataset.speed===config.xSemantic));
  $('semHelp').textContent=config.xMode==='off'?'内容增量已停用，模型不会运行。':speedHelp[config.xSemantic];
  for(const button of $('modes').children) button.setAttribute('aria-pressed',String(button.dataset.mode===config.xMode));
  $('modeHelp').textContent=help[config.xMode];
  $('chainSwitch').replaceChildren(toggle('多级信任链',config.xChain,v=>save({xChain:v})));
  const area=$('edges');
  area.replaceChildren();
  for(const edge of config.xEdges){
    const entry=node('div','entry flex');
    const body=node('div','grow');
    const site=edge.site||'x';
    body.append(node('b','',F.sites[site][0]+' · '+(edge.from?edgeLabel(site,edge.from):'我')+' → '+edgeLabel(site,edge.to)),
      node('small','',(edge.topics||'全部话题')+' · '+edge.reason));
    const del=node('button','','删除');
    del.onclick=()=>save({xEdges:config.xEdges.filter(e=>e.id!==edge.id)},'已删除推荐关系');
    entry.append(body,del);
    area.append(entry);
  }
  preview();
}
$('edge').onsubmit=async event=>{
  event.preventDefault();
  const value=k=>$(k).value.trim();
  const site=$('edgeSite').value;
  const from=F.X.identity(site,value('from')),to=F.X.identity(site,value('to'));
  if(!to || (value('from')&&!from)) return toast(site==='x'?'请输入有效的 X 用户名':'请输入支持的刊物域名或 @账号');
  if(from===to) return toast('不能自己推荐自己');
  if(!value('why')) return toast('请填写推荐理由');
  if(config.xEdges.length>=500) return toast('最多支持 500 条推荐关系');
  const topics=value('scope');
  if(config.xEdges.some(e=>(e.site||'x')===site && e.from===from && e.to===to && F.norm(e.topics)===F.norm(topics))) return toast('已有相同推荐关系和话题');
  const edge={id:crypto.randomUUID(),site,from,to,topics,reason:value('why')};
  if(await save({xEdges:[...config.xEdges,edge]},'已添加推荐关系')){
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
  form.append(node('strong','','关联 '+label+' 推荐人'),node('small','','请自行核实来源。只有你已信任该推荐人时，启用的有效推荐才会加入信任链。留空保存可解绑。'));
  const line=node('div','flex');
  const input=node('input');
  input.placeholder=site==='x'?'@推荐人':'刊物域名或 @账号';
  input.setAttribute('aria-label','关联 '+label+' 推荐人');
  input.maxLength=120;
  input.value=peer[field]?edgeLabel(site,peer[field]):'';
  line.append(input,node('button','action','保存关联'));
  form.append(line);
  form.onsubmit=e=>{
    e.preventDefault();
    const source=F.X.identity(site,input.value);
    if(input.value.trim() && !source) return toast('请输入有效的 '+label+' 来源');
    save({peers:config.peers.map(p=>p.id===peer.id?{...p,[field]:source}:p)},source?'已关联推荐人':'已解除关联');
  };
  return form;
}
