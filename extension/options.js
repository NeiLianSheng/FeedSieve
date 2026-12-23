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
  const web=site.startsWith('web:');
  const {reason,note,split}=web?F.webJudge(config,site.slice(4))(item):
    site==='x'?F.X.timeline(config).analyze([item])[0]:F.evaluate(config,site)(item);
  const off=web?!F.webSettings(config,site.slice(4)).enabled:config.offSites.includes(site);
  const label=!config.enabled || off?t('过滤已停用'):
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
// Translate only known filter shapes to local identifiers. Never evaluate a
// selector, regular expression, scriptlet or style from a third-party list.
function igFilter(line){
  const parts=line.match(/^(?:www\.)?instagram\.com##([^{}]+?)(?::style\([^{}]*\))?$/i);
  if(!parts)return;
  const s=parts[1];
  if(/^article:has\(a\[href\*=["']\/?ads\/ig_redirect["']\]\)$/.test(s))return 'adlink';
  const label=s.match(/^article:has-text\(([^()]*)\)$/) ||
    s.match(/^(?:span|div):has-text\(([^()]*)\):upward\(article\)$/) ||
    s.match(/^article:has\((?:span|div):has-text\(([^()]*)\)\)$/);
  if(!label)return;
  const literal=label[1].replace(/^\/(?:\^|\\n)(.+)(?:\$|\\n)\/i?$/,'$1');
  if(/^(?:Suggested for you|为你推荐|為你推薦)$/i.test(literal))return 'suggested';
  if(/^(?:Sponsored|广告|廣告|赞助内容|贊助內容)$/i.test(literal))return 'sponsored';
}
function previewIg(){
  const existing=config.instagramRules;
  const seen=new Set(existing.filter(r=>r.kind==='igBadge').map(r=>r.value));
  const add=[];
  let skipped=0,duplicate=0;
  for(const raw of $('igText').value.split(/\r?\n/)){
    const line=raw.trim();
    if(!line || line.startsWith('!') || line.startsWith('[Adblock'))continue;
    const value=line.length<=1024 && igFilter(line);
    if(!value)skipped++;
    else if(seen.has(value))duplicate++;
    else {seen.add(value);add.push({kind:'igBadge',value});}
  }
  const full=existing.length+add.length>300;
  $('igInfo').textContent=[t('新增 {0} 条，重复 {1} 条，跳过 {2} 条',add.length,duplicate,skipped),
    ...add.map(FeedSieveBlocks.describe),full?t('规则数量已达上限，请先在设置中移除旧规则。'):''].filter(Boolean).join(' · ');
  $('igApply').disabled=!add.length || full;
  return full?[]:add;
}
$('igExample').onclick=()=>{
  $('igText').value='instagram.com##article:has-text(Suggested for you)';
  previewIg();
};
$('igLoad').onclick=()=>$('igFile').click();
$('igFile').onchange=async()=>{
  const file=$('igFile').files[0];
  $('igFile').value='';
  if(!file)return;
  $('igText').value='';
  previewIg();
  if(file.size>1024*1024)return toast(t('文件不能超过 1 MB'));
  try{$('igText').value=await file.text();previewIg();}
  catch{toast(t('无法读取规则文件'));}
};
$('igText').oninput=previewIg;
$('igApply').onclick=async()=>{
  const add=previewIg();
  if(!add.length || $('ruleSite').value!=='instagram')return;
  $('igApply').disabled=true;
  const result=await chrome.runtime.sendMessage({type:'importIg',rules:add}).catch(()=>false);
  if(result===true)$('igText').value='';
  previewIg();
  toast(result===true?t('已导入 {0} 条 Instagram 规则',add.length):t('未能保存，请重试。'));
};
function weiboName(value){
  const name=value.trim().replace(/^[@＠]/,'').trim();
  if(!F.account(name) || name.length>80 || /[@＠<>\/\\\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name))return '';
  return name;
}
let weiboText='';
function previewWeibo(){
  const seen=new Set(config.weiboAuthors.map(F.account)),add=[];
  let duplicate=0,skipped=0;
  for(const line of weiboText.split(/\r\n?|\n/)){
    if(!line.trim())continue;
    const name=weiboName(line);
    if(!name){skipped++;continue;}
    const id=F.account(name);
    if(seen.has(id)){duplicate++;continue;}
    seen.add(id);
    add.push(name);
  }
  $('weiboInfo').textContent=t('新增 {0} 条，重复 {1} 条，跳过 {2} 条',add.length,duplicate,skipped);
  $('weiboNew').value=add.join('\n');
  $('weiboNew').hidden=!add.length;
  $('weiboApply').disabled=!add.length;
  return add;
}
function cancelWeibo(){
  weiboText='';
  $('weiboNew').value='';
  $('weiboPreview').hidden=true;
}
$('weiboCancel').onclick=cancelWeibo;
$('weiboExport').onclick=()=>downloadFile('FeedSieve-weibo.txt',config.weiboAuthors.join('\r\n'),'text/plain;charset=utf-8');
$('weiboLoad').onclick=()=>$('weiboFile').click();
$('weiboFile').onchange=async()=>{
  const file=$('weiboFile').files[0];
  $('weiboFile').value='';
  if(!file)return;
  cancelWeibo();
  if(file.size>1024*1024)return toast(t('文件不能超过 1 MB'));
  $('weiboLoad').disabled=true;
  try{
    weiboText=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    previewWeibo();
    $('weiboPreview').hidden=false;
  }catch{toast(t('无法读取规则文件'));}
  finally{$('weiboLoad').disabled=false;}
};
$('weiboApply').onclick=async()=>{
  const add=previewWeibo();
  if(!add.length)return;
  $('weiboApply').disabled=true;
  if(await save({weiboAuthors:[...config.weiboAuthors,...add]},t('已导入 {0} 条微博规则',add.length)))cancelWeibo();
  else previewWeibo();
};
function drawWeiboAuthors(){
  $('weiboSwitch').replaceChildren(row(t('折叠名单中作者的微博'),
    t('完整昵称或用户名匹配时折叠，忽略英文大小写。正文中的提及不会触发。'),null,
    config.weiboBlockEnabled,enabled=>save({weiboBlockEnabled:enabled})));
  $('weiboList').querySelector('summary').textContent=t('管理名单（{0} 人）',config.weiboAuthors.length);
  $('weiboExport').disabled=!config.weiboAuthors.length;
  if(!$('weiboPreview').hidden)previewWeibo();
  if($('weiboList').open)tokens('weiboAuthors');
}
$('weiboList').ontoggle=()=>{
  if($('weiboList').open)tokens('weiboAuthors');
};
$('weiboAuthorsForm').onsubmit=async e=>{
  e.preventDefault();
  const input=e.currentTarget.querySelector('input');
  const name=weiboName(input.value);
  if(!name)return toast(t('输入完整昵称或 @用户名'));
  const id=F.account(name);
  if(config.weiboAuthors.some(author=>F.account(author)===id))return toast(t('名单中已有这个昵称或用户名'));
  if(await save({weiboAuthors:[...config.weiboAuthors,name]},t('已添加「{0}」',name)))input.value='';
};
function renderPostRules(){
  const site=$('ruleSite').value;
  $('igImport').hidden=site!=='instagram';
  if(site==='instagram')previewIg();
  const rules=(config[site+'Rules']||[]).filter(rule=>FeedSieveBlocks.valid(rule,site));
  const count=config[site+'Hidden']?.length||0;
  $('hiddenCount').textContent=t('本机已屏蔽 {0} 条，最多保留最近 500 条。',count);
  $('clearHidden').disabled=!count;
  $('xRules').replaceChildren(...rules.map(rule=>{
    const entry=node('div','entry flex');
    const label=node('span','grow',FeedSieveBlocks.describe(rule));
    label.title=rule.value;
    const remove=node('button','',t('撤销规则'));
    remove.onclick=async()=>{
      const ok=await chrome.runtime.sendMessage({type:'setRule',site,rule,hide:false}).catch(()=>false);
      toast(ok===true?t('已撤销这条规则'):t('未能保存，请重试。'));
    };
    entry.append(label,remove);
    return entry;
  }));
  if(!rules.length)$('xRules').append(node('small','',t('还没有右键屏蔽规则')));
}
let editingSite=null;
function editSite(site){
  editingSite=site;
  $('siteTitle').textContent=site?t('编辑网站'):t('添加网站');
  $('siteName').value=site?.name||'';
  $('siteAddress').value=site?.host||'';
  $('siteWords').value=site?.words.join('\n')||'';
  $('siteError').textContent='';
  $('siteEditor').showModal();
  $('siteAddress').focus();
}
$('addSite').onclick=()=>editSite(null);
$('cancelSite').onclick=()=>$('siteEditor').close();
$('siteEditor').onclose=()=>{$('siteForm').reset();editingSite=null;};
function siteHost(raw){
  const value=raw.trim();
  if(!value || /[\s\\*]/.test(value) || value.startsWith('/'))return '';
  try{
    const url=new URL(value.includes('://')?value:'https://'+value);
    if(!/^https?:$/.test(url.protocol) || url.username || url.password)return '';
    const host=url.hostname.replace(/\.$/,'');
    if(host.startsWith('['))return host;
    return host.length<=253 && (host==='localhost'||host.includes('.')) &&
      host.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))?host:'';
  }catch{return '';}
}
$('siteForm').onsubmit=async e=>{
  e.preventDefault();
  const error=msg=>{$('siteError').textContent=msg;};
  const host=siteHost($('siteAddress').value);
  if(!host)return error(t('请输入有效的 HTTP 或 HTTPS 网址或域名'));
  const builtin=FeedSieveBlocks.siteForHost(host);
  if(builtin)return error(t('此域名已由内置平台 {0} 管理',t(F.sites[builtin][0])));
  const name=$('siteName').value.trim();
  const words=[...new Set($('siteWords').value.split('\n').map(F.norm).filter(Boolean))];
  if(words.length>100 || words.some(w=>w.length>64))return error(t('最多 100 个词，每个不超过 64 个字符'));
  const sites=config.customSites;
  const current=editingSite && sites.find(s=>s.host===editingSite.host);
  if(editingSite && !current)return error(t('网站已被删除，请重新添加'));
  if(sites.some(s=>s.host===host && s!==current))return error(t('该网站已存在，请直接编辑'));
  const item={name,host,words,enabled:current?.enabled??true};
  const customSites=current?sites.map(s=>s===current?item:s):[item,...sites];
  $('saveSite').disabled=true;
  if(await save({customSites},t('已保存网站')))$('siteEditor').close();
  else error(t('保存失败，请检查扩展存储空间'));
  $('saveSite').disabled=false;
};
function drawCustomSites(){
  const sites=config.customSites;
  $('customSites').replaceChildren();
  if(!sites.length)$('customSites').append(node('small','empty',t('添加常用网站，单独设置开关和屏蔽词。')));
  for(const site of sites){
    const line=node('div','row'),info=node('div','grow');
    info.append(node('strong','',site.name||site.host),
      node('small','',[site.name?site.host:'',t('{0} 个本站屏蔽词',site.words.length)].filter(Boolean).join(' · ')));
    const edit=node('button','',t('编辑')),remove=node('button','remove',t('删除'));
    edit.onclick=()=>editSite(site);
    remove.onclick=()=>{
      if(confirm(t('删除 {0} 和本站屏蔽词？网站将回到「其他网站」，原有右键规则仍保留。',site.host)))
        save({customSites:config.customSites.filter(s=>s.host!==site.host)},t('已删除网站'));
    };
    const power=toggle(site.host,site.enabled,async enabled=>{
      if(!await save({customSites:config.customSites.map(s=>s.host===site.host?{...s,enabled}:s)}))power.checked=!enabled;
    });
    line.append(info,edit,remove,power);
    $('customSites').append(line);
  }
  for(const id of ['testNetwork','ruleSite']){
    const select=$(id),previous=select.value;
    const wasCustom=select.selectedOptions[0]?.hasAttribute('data-custom');
    for(const option of [...select.options])if(option.value.startsWith('web:'))option.remove();
    const hosts=new Map(sites.map(s=>['web:'+s.host,s.name?s.name+' · '+s.host:s.host]));
    const custom=new Set(hosts.keys());
    if(id==='ruleSite'){
      const add=site=>{
        if(site?.startsWith('web:') && FeedSieveBlocks.validScope(site) && !hosts.has(site))hosts.set(site,site.slice(4));
      };
      add(initialSite);
      // Keep the current rule editor on the same host after undoing its last
      // hide, but drop a deleted custom entry if it has no independent rules.
      if(!wasCustom)add(previous);
      for(const k of Object.keys(config))if(/^web:.*(?:Rules|Hidden)$/.test(k))add(k.replace(/(?:Rules|Hidden)$/,''));
    }
    for(const [value,title] of hosts){
      const option=new Option(title,value);
      option.toggleAttribute('data-custom',custom.has(value));
      select.add(option);
    }
    if(hosts.has(previous))select.value=previous;
  }
}
let bundledLists,recommended,ubolListKey;
function drawUbol(){
  const {ubolEnabled:on,ubolAuto,ubolData:data,ubolIssue:issue}=config;
  const active=on && config.networkAds && config.enabled && config.ad;
  $('ubolSwitch').replaceChildren(row(t('启用网络规则库'),t('同时开启第三方广告请求拦截，首次从 GitHub 下载选中的规则组。'),
    null,on,enabled=>save(enabled?{ubolEnabled:true,networkAds:true}:{ubolEnabled:false})));
  $('ubolAuto').replaceChildren(row(t('每日自动更新'),t('检查官方 Chromium 版本，仅下载选中的规则组。'),
    null,ubolAuto,enabled=>save({ubolAuto:enabled})));
  $('ubolAuto').querySelector('input').disabled=!on;
  $('ubolUpdate').disabled=!active || issue==='busy';
  const lists=data?.lists||bundledLists,selected=config.ubolSelected||recommended;
  const status=!on?t('未启用'):!active?t('已暂停'):issue==='busy'?t('正在更新…'):
    issue==='quota'?t('超出 Chrome 规则限额，请减少选组'):issue==='empty'?t('所选组没有兼容的网络规则'):
    issue==='missing'?t('官方已移除部分规则组，请重新选择'):issue?t('更新失败，保留现有规则'):'';
  $('ubolStatus').textContent=[status,data && t('版本 {0} · 已载入 {1} 条 · 跳过 {2} 条 · 上次检查 {3}',
    data.version,data.count,data.skipped,new Date(data.checked).toLocaleString(FeedSieveI18n.language)),
    data && JSON.stringify(data.ids)!==JSON.stringify(selected) && t('新选择尚未生效，仍使用上次成功的组合')].filter(Boolean).join(' · ');
  const key=JSON.stringify([lists,selected,FeedSieveI18n.language]);
  if(key===ubolListKey)return;
  ubolListKey=key;
  const nodes=lists.map(list=>{
    const label=node('label','row'),input=node('input');
    input.type='checkbox';input.value=list.id;input.checked=selected.includes(list.id);
    const name=list.id==='chn-0'?t('中文广告过滤'):list.name;
    label.append(input,node('span','grow',name),node('small','',list.plain+list.regex));
    return label;
  });
  $('ubolLists').replaceChildren(...nodes);
  const choice=()=>lists.filter((_,i)=>nodes[i].firstChild.checked);
  function count(){
    const chosen=choice();
    $('ubolApply').disabled=!chosen.length;
    $('ubolCount').textContent=t('已选 {0} / {1} 组 · 原始规则 {2} 条 · Chrome 动态上限 {3} 条',
      chosen.length,lists.length,chosen.reduce((n,x)=>n+x.plain+x.regex,0),chrome.declarativeNetRequest.MAX_NUMBER_OF_DYNAMIC_RULES||5000);
  }
  $('ubolLists').onchange=count;
  $('ubolReset').onclick=()=>{
    for(const label of nodes)label.firstChild.checked=recommended.includes(label.firstChild.value);
    count();
  };
  $('ubolApply').onclick=()=>save({ubolSelected:choice().map(x=>x.id)},t('已保存规则组'));
  count();
}
$('ubolUpdate').onclick=async()=>{
  $('ubolUpdate').disabled=true;
  const ok=await chrome.runtime.sendMessage({type:'updateUbol'}).catch(()=>false);
  if(!ok)toast(t('更新失败，保留现有规则'));
  drawUbol();
};
function drawAdguard(){
  const {igAuto,igLabels,igRemoved,igUpdated,igFailed}=config;
  $('agSwitch').replaceChildren();
  if(!igRemoved)$('agSwitch').append(row(t('自动更新'),t('全站广告元素与 Instagram 赞助标签'),null,igAuto,
    enabled=>save({igAuto:enabled})));
  $('agUpdate').hidden=igRemoved || !igAuto;
  $('agRestore').hidden=!igRemoved;
  $('agRemove').hidden=igRemoved;
  $('agState').textContent=igRemoved?t('已移除，不再连接规则源'):
    [igFailed?t('更新失败，保留现有规则'):'',igUpdated?
      t('{0} 条元素规则 · {1} 个赞助标签 · 上次更新 {2}',config.agCount,igLabels.length,new Date(igUpdated).toLocaleString(FeedSieveI18n.language)):
      t('尚无本地规则缓存')].filter(Boolean).join(' · ');
}
$('agUpdate').onclick=async()=>{
  $('agUpdate').disabled=true;
  $('agState').textContent=t('正在更新…');
  const ok=await chrome.runtime.sendMessage({type:'updateIg'}).catch(()=>false);
  $('agUpdate').disabled=false;
  drawAdguard();
  toast(ok?t('规则已更新'):t('更新失败，保留现有规则'));
};
$('agRemove').onclick=()=>{
  if(confirm(t('移除 AdGuard 并清空下载的规则？个人规则和内置过滤仍保留。')))
    save({...FeedSieveAds.empty(),igAuto:false,igRemoved:true,igLabels:[],igUpdated:0,igFailed:false});
};
$('agRestore').onclick=()=>save({igRemoved:false,igAuto:true});
function drawV2Tools(){
  const panel=$('v2Tools');
  panel.replaceChildren();
  for(const [key,title,sub] of [
    ['v2exReading',t('V2EX 阅读增强'),t('显示本页热评和引用预览，折叠长回复。')],
    ['v2exDecode',t('Base64 自动解码'),t('在主题和回复下显示解码文本，保留原文。')],
    ['v2exMembers',t('用户标签和个人备注'),t('点击作者旁的标签按钮编辑。关闭后保留已有记录。')],
    ['v2exCheckIn',t('V2EX 自动签到'),t('访问已登录的 V2EX 页面时，使用当前账号领取每日奖励。无痕窗口不签到。')]
  ]){
    const control=row(title,sub,null,config[key],value=>save({[key]:value}));
    control.querySelector('input').disabled=config.offSites.includes('v2ex');
    panel.append(control);
  }
  const list=$('v2List');
  list.replaceChildren();
  for(const [key,member] of Object.entries(config)){
    if(!key.startsWith('v2exTag:'))continue;
    const entry=node('div','entry flex'),info=node('div','grow');
    info.append(node('b','','@'+member.name),document.createTextNode(member.tag));
    const edit=node('button','',t('编辑'));
    edit.onclick=()=>editMember(member.name);
    entry.append(info,edit);
    list.append(entry);
  }
  if(!list.childElementCount)list.append(node('small','empty',t('在 V2EX 点击作者旁的标签按钮即可添加。')));
}
async function editMember(name){
  const id=name.toLowerCase(),tagKey='v2exTag:'+id,noteKey='v2exNote:'+id;
  const dialog=$('v2Editor'),before=await chrome.storage.local.get([tagKey,noteKey]);
  $('v2MemberTitle').textContent='@'+name;
  $('v2Tag').value=before[tagKey]?.tag||'';
  $('v2Note').value=before[noteKey]||'';
  $('v2Error').textContent='';
  $('v2Delete').hidden=!before[tagKey];
  $('v2Cancel').onclick=()=>dialog.close();
  dialog.onclose=()=>$('v2Form').reset();
  async function commit(remove){
    const tag=$('v2Tag').value.trim(),note=$('v2Note').value.trim();
    if(!remove && !tag && !note){
      $('v2Error').textContent=t('请填写标签或备注。');
      return;
    }
    try{
      const current=await chrome.storage.local.get([tagKey,noteKey]);
      if(current[tagKey]?.tag!==before[tagKey]?.tag || current[noteKey]!==before[noteKey]){
        $('v2Error').textContent=t('记录已更改，请重新打开。');
        return;
      }
      if(remove)await chrome.storage.local.remove([tagKey,noteKey]);
      else await chrome.storage.local.set({[tagKey]:{name,tag},[noteKey]:note});
      dialog.close();
      toast(remove?t('已删除标签和备注'):t('已保存标签和备注'));
    }catch{$('v2Error').textContent=t('未能保存，请重试。');}
  }
  $('v2Delete').onclick=()=>commit(true);
  $('v2Form').onsubmit=e=>{e.preventDefault();commit(false);};
  dialog.showModal();
}
function render(languageOnly=false){
  localizePage(config.language);
  $('networkAds').replaceChildren(row(t('拦截第三方广告请求'),
    t('在内置网站、YouTube 和自定义网站使用内置域名规则。关闭全局过滤或「推广广告」会暂停拦截。'),
    null,config.networkAds,async enabled=>{
      if(!await save({networkAds:enabled}))$('networkAds').querySelector('input').checked=!enabled;
    }));
  drawUbol();
  drawAdguard();
  drawCustomSites();
  drawWeiboAuthors();
  renderPostRules();
  for(const id of ['network','testNetwork','ruleSite']){
    for(const option of $(id).options)if(F.sites[option.value])option.textContent=t(F.sites[option.value][0]);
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
  drawV2Tools();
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
function downloadFile(filename,payload,type){
  const link=node('a');
  link.download=filename;
  link.href=URL.createObjectURL(new Blob([payload],{type}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
$('export').onclick=()=>{
  const payload=JSON.stringify({format:'FeedSieve/1',opinions:config.opinions},null,2);
  downloadFile('FeedSieve-view.json',payload,'application/json');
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
  if(k!=='web')for(const id of ['network','testNetwork','ruleSite']) $(id).add(new Option(label,k));
}
addEventListener('hashchange',page);
$('ruleSite').onchange=renderPostRules;
$('clearHidden').onclick=async()=>{
  const site=$('ruleSite').value;
  if(!confirm(t('撤销全部单帖屏蔽？其他过滤规则仍会生效。')))return;
  const ok=await chrome.runtime.sendMessage({type:'clearHidden',site,hide:false}).catch(()=>false);
  toast(ok?t('已撤销全部单帖屏蔽'):t('未能保存，请重试。'));
};
const optionDefaults={...F.defaults,networkAds:false,ubolEnabled:false,ubolAuto:true,ubolSelected:null,ubolData:null,ubolIssue:'',
  agCount:0,igAuto:FeedSieveAds.autoDefault,igLabels:[],igUpdated:0,igFailed:false,igRemoved:false};
for(const key of Object.keys(F.sites)){
  optionDefaults[key+'Rules']=[];
  optionDefaults[key+'Hidden']=[];
}
const initialSite=new URLSearchParams(location.hash.split('?')[1]).get('site');
async function readOptions(){
  const all=await chrome.storage.local.get(null);
  const settings={...optionDefaults};
  for(const [name,value] of Object.entries(all)){
    if(/^v2exTag:\w+$/.test(name) && typeof value?.name==='string' && typeof value.tag==='string'){
      settings[name]=value;
    }else if(/^web:.*(?:Rules|Hidden)$/.test(name) && Array.isArray(value) && value.length){
      settings[name]=value;
    }else if(Object.hasOwn(optionDefaults,name))settings[name]=value;
  }
  return settings;
}
Promise.all([readOptions(),fetch('ubol-catalog.json').then(r=>r.json()),import('./ubol.mjs')]).then(([c,lists,module])=>{
  bundledLists=lists;
  recommended=module.defaults;
  config=c;
  localizePage(c.language);
  drawCustomSites();
  if(FeedSieveBlocks.validScope(initialSite))$('ruleSite').value=initialSite;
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
  const member=location.hash.match(/^#sites\?member=(\w{1,64})$/)?.[1];
  if(member){
    history.replaceState(null,'','#sites');
    $('v2Members').open=true;
    $('v2Tools').scrollIntoView({block:'center'});
    editMember(member);
  }
  listAuthors();
  chrome.storage.onChanged.addListener(async(changes,area)=>{
    if(area==='local') {
      // A background rules refresh must not reset an in-progress comparison or edit.
      if(Object.keys(changes).every(k=>k==='ubolData'||k==='ubolIssue')){
        for(const [k,entry] of Object.entries(changes))config[k]=entry.newValue??optionDefaults[k];
        drawUbol();
        return;
      }
      if(Object.keys(changes).every(k=>/^(?:ag(?:Bucket\d+|Count|Common)|ig(?:Labels|Failed|Updated|Auto|Removed))$/.test(k))){
        for(const [k,entry] of Object.entries(changes))if(Object.hasOwn(optionDefaults,k))
          config[k]=entry.newValue??optionDefaults[k];
        drawAdguard();
        return;
      }
      config=await readOptions();
      if(changes.language){
        localizePage(config.language);
        if(sample)$(sample).click();
        if(example)setExample(example);
      }
      render(!!changes.language && Object.keys(changes).length===1);
    }
  });
});
