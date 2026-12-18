function page(){
  const name=location.hash.slice(1).split('?')[0];
  const tab=['trust','sites','increment'].includes(name)?name:'filters';
  $('lab').hidden=tab==='increment';
  $('compareLab').hidden=tab!=='increment';
  for(const section of document.querySelectorAll('main section')) section.hidden=section.id!==tab;
  for(const a of document.querySelectorAll('nav a')) a.classList.toggle('active',a.hash==='#'+tab);
  if(name==='words') $('words').scrollIntoView();
  else window.scrollTo(0,0);
}
function test(){
  const site=$('testNetwork').value;
  const item={author:$('testAuthor').value,text:$('testText').value};
  const {reason,note,split}=site==='x'?F.X.timeline(config).analyze([item])[0]:F.evaluate(config,site)(item);
  const label=!config.enabled || config.offSites.includes(site)?t('过滤已停用'):
    reason?t('折叠 · ')+t(reason):t('保留');
  $('result').textContent=[label,split?t('视角有分歧'):'',note].filter(Boolean).join('\n');
  $('result').classList.toggle('fold',!!reason);
}
function examples(text){
  $('testText').value=text;
  test();
}
function record(o,remove){
  const el=node('div','entry flex');
  const info=node('div','grow');
  info.append(node('b',o.vote,o.vote==='keep'?t('保留'):t('少看')),document.createTextNode(t(F.sites[o.site][0])+' · '+o.author));
  info.append(node('div','',o.reason));
  const expired=!remove && Date.now()-o.date>=F.lifetime;
  info.append(node('small','',(o.topics || t('所有话题'))+' · '+new Date(o.date).toLocaleDateString(FeedSieveI18n.language)+(expired?' · '+t('已过期'):'')));
  el.append(info);
  if(remove){
    const b=node('button','',t('删除'));
    b.onclick=remove;
    el.append(b);
  }
  return el;
}
function drawTrust(){
  const mine=config.opinions;
  $('myCount').textContent=mine.length;
  $('export').hidden=!mine.length;
  $('mine').replaceChildren(...mine.map((o,i)=>record(o,()=>save({opinions:mine.filter((_,n)=>n!==i)},t('已删除判断')))));
  if(!mine.length) $('mine').append(node('small','empty',t('还没有个人判断')));
  const open=new Set(Array.from(document.querySelectorAll('#peers details[open]')).map(d=>d.dataset.id));
  $('peers').replaceChildren();
  if(!config.peers.length) $('peers').append(node('small','empty',t('还没有导入外部视角')));
  for(const peer of config.peers){
    const panel=node('div','panel');
    const active=peer.list.filter(o=>Date.now()-o.date<F.lifetime).length;
    panel.append(row(peer.name,t('{0} / {1} 条有效建议',active,peer.list.length),null,peer.enabled,
      v=>save({peers:config.peers.map(p=>p.id===peer.id?{...p,enabled:v}:p)})));
    const details=node('details');
    details.dataset.id=peer.id;
    details.open=open.has(peer.id);
    details.append(node('summary','',t('查看判断')));
    if(peer.list.some(o=>o.site==='x' && o.vote==='keep')) details.append(peerLink(peer));
    if(peer.list.some(o=>o.site==='substack' && o.vote==='keep')) details.append(peerLink(peer,'substack'));
    for(const o of peer.list) details.append(record(o));
    const del=node('button','remove',t('移除此视角'));
    del.onclick=()=>save({peers:config.peers.filter(p=>p.id!==peer.id)},t('已移除外部视角'));
    details.append(del);
    panel.append(details);
    $('peers').append(panel);
  }
}
function renderPostRules(){
  const rules=config.xRules.filter(FeedSieveBlocks.valid);
  $('xRules').replaceChildren(...rules.map(rule=>{
    const entry=node('div','entry flex');
    const label=node('span','grow',FeedSieveBlocks.describe(rule));
    label.title=rule.value;
    const remove=node('button','',t('撤销规则'));
    remove.onclick=async()=>{
      const ok=await chrome.runtime.sendMessage({type:'setXRule',rule,hide:false}).catch(()=>false);
      toast(ok===true?t('已撤销这条规则'):t('未能保存，请重试。'));
    };
    entry.append(label,remove);
    return entry;
  }));
  if(!rules.length)$('xRules').append(node('small','',t('还没有右键屏蔽规则')));
}
function render(languageOnly=false){
  localizePage(config.language);
  renderPostRules();
  $('hiddenCount').textContent=t('本机已屏蔽 {0} 条，最多保留最近 500 条。',config.xHidden.length);
  $('clearHidden').disabled=!config.xHidden.length;
  for(const id of ['network','testNetwork']){
    for(const option of $(id).options)option.textContent=t(F.sites[option.value][0]);
  }
  if($('preview').open)drawPreview();
  drawRules();
  drawTrust();
  renderIncrement(languageOnly);
  tokens('kept');
  tokens('muted');
  $('state').textContent=config.enabled?t('已开启'):t('已暂停');
  $('power').replaceChildren(toggle(t('全局过滤'),config.enabled,v=>save({enabled:v})));
  $('networks').replaceChildren();
  for(const [k,[title,sub]] of Object.entries(F.sites)){
    $('networks').append(row(t(title),t(sub),null,!config.offSites.includes(k),
      v=>save({offSites:v?config.offSites.filter(id=>id!==k):[...config.offSites,k]})));
  }
  test();
}
$('opinion').onsubmit=async e=>{
  e.preventDefault();
  const val=id=>$(id).value.trim();
  const item={site:val('network'),author:val('author'),topics:val('topics'),vote:val('vote'),reason:val('reason'),date:Date.now()};
  try{ F.validateOpinions([item]); } catch {return toast(t('请填写有效的账号和理由'));}
  if(config.opinions.length>=500) return toast(t('最多支持 500 条个人判断'));
  if(config.opinions.some(o=>o.site===item.site && F.account(o.author)===F.account(item.author) && F.norm(o.topics)===F.norm(item.topics)))
    return toast(t('已有相同作者和话题的判断，请先删除旧记录'));
  if(await save({opinions:[item,...config.opinions]},t('已添加个人判断'))){
    $('testNetwork').value=item.site;
    $('testAuthor').value=item.author;
    $('reason').value='';
    test();
  }
};
$('export').onclick=()=>{
  const payload=JSON.stringify({format:'FeedSieve/1',opinions:config.opinions},null,2);
  const link=node('a');
  link.download='FeedSieve-view.json';
  link.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
let pending=[];
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];
  if(!file) return;
  $('file').value='';
  if(file.size>1024*1024) return toast(t('文件不能超过 1 MB'));
  try {
    const data=JSON.parse(await file.text());
    if(data.format!=='FeedSieve/1') throw Error();
    pending=F.validateOpinions(data.opinions);
  } catch {return toast(t('无法读取，请使用净读导出的有效 JSON 文件'));}
  drawPreview();
  $('source').value='';
  $('preview').showModal();
};
function drawPreview(){
  $('sample').replaceChildren(...pending.map(o=>record(o)));
  $('summary').textContent=t('{0} 条建议 · 请自行核实来源',pending.length);
  $('source').setCustomValidity('');
}
$('cancel').onclick=()=>$('preview').close();
$('accept').onsubmit=async e=>{
  e.preventDefault();
  const name=$('source').value.trim();
  if(!name || ['我','me'].includes(F.norm(name)) || config.peers.some(p=>F.norm(p.name)===F.norm(name))) {
    $('source').setCustomValidity(t('请填写未使用的来源名'));
    $('source').reportValidity();
    return;
  }
  const peer={id:crypto.randomUUID(),name,enabled:false,list:pending};
  if(await save({peers:[peer,...config.peers]},t('已导入，启用后显示建议'))) $('preview').close();
};
$('source').oninput=()=>$('source').setCustomValidity('');
$('import').addEventListener('click',()=>$('source').setCustomValidity(''));
async function listAuthors(){
  const id=location.hash.match(/^#trust\?tab=(\d+)$/)?.[1];
  if(!id) return;
  const data=await chrome.tabs.sendMessage(Number(id),{type:'authors'}).catch(()=>null);
  if(!data?.names?.length) return;
  $('network').value=data.key;
  for(const author of data.names) $('authors').add(new Option(author,author));
  $('quick').hidden=false;
  $('authors').onchange=()=>{
    $('author').value=$('authors').value;
    $('network').value=data.key;
    $('testAuthor').value=$('author').value;
    $('testNetwork').value=data.key;
    test();
  };
}
for(const [k,[label]] of Object.entries(F.sites)){
  for(const id of ['network','testNetwork']) $(id).add(new Option(label,k));
}
addEventListener('hashchange',page);
$('clearHidden').onclick=()=>{
  if(confirm(t('撤销全部单帖屏蔽？其他过滤规则仍会生效。')))save({xHidden:[]},t('已撤销全部单帖屏蔽'));
};
const optionDefaults={...F.defaults,xHidden:[],xRules:[]};
chrome.storage.local.get(optionDefaults).then(c=>{
  config=c;
  localizePage(c.language);
  setExample('same');
  wireWords('muted');
  wireWords('kept');
  $('lab').oninput=test;
  let sample='ex1';
  $('testText').addEventListener('input',()=>sample=null);
  $('ex1').onclick=()=>{sample='ex1';examples(t('关注并转发抽奖，周五送出三份礼物！'));};
  $('ex2').onclick=()=>{sample='ex2';examples(t('数据库索引优化实测，附 PostgreSQL 查询计划和复现脚本。'));};
  $('ex1').click();
  render();
  page();
  listAuthors();
  chrome.storage.onChanged.addListener(async(changes,area)=>{
    if(area==='local') {
      config=await chrome.storage.local.get(optionDefaults);
      if(changes.language){
        localizePage(config.language);
        if(sample)$(sample).click();
        if(example)setExample(example);
      }
      render(!!changes.language && Object.keys(changes).length===1);
    }
  });
});
