function openTab(anchor) {
  chrome.tabs.create({url:chrome.runtime.getURL('options.html#'+anchor)});
}
$('settings').onclick=$('more').onclick=()=>openTab('filters');
$('words').onclick=()=>openTab('words');
$('discover').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('discover.html')});
$('xSettings').onclick=()=>openTab('increment');
$('perspectives').onclick=async()=>{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  openTab(tab?.id?'trust?tab='+tab.id:'trust');
};
$('more').append(icon('arrow'));
$('perspectives').append(icon('arrow'));
async function update(){
  config=await chrome.storage.local.get(F.defaults);
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const data=tab?.id ? await chrome.tabs.sendMessage(tab.id,{type:'stats'}).catch(()=>null) : null;
  const off=config.offSites.includes(data?.key);
  const active=config.enabled && !off;
  $('hero').classList.toggle('paused',!active);
  $('status').textContent=!config.enabled?'全局过滤已暂停':off?'本站已停用':'全局过滤已开启';
  $('power').replaceChildren(toggle('全局过滤',config.enabled,v=>save({enabled:v})));
  $('folded').textContent=active && data?data.folded:'—';
  $('total').textContent=active && data?'条已折叠 / 本页 '+data.total+' 条':'条已折叠';
  $('site').textContent=data ? F.sites[data.key][0]+(data.split?' · '+data.split+' 条分歧':'') : '未连接 · 请在支持的网站刷新';
  $('peerCount').textContent=config.opinions.length+' 条个人判断 · '+config.peers.filter(p=>p.enabled).length+' 个外部视角';
  $('xPanel').hidden=!['x','substack'].includes(data?.key);
  if(!$('xPanel').hidden){
    $('xStats').textContent=!active?'已暂停':config.xMode==='off'?'未开启':(data.repeats||0)+' 转述 · '+(data.changes||0)+' 变化';
    if(active && config.xMode!=='off' && config.xSemantic!=='off'){
      $('xStats').textContent=data.modelStatus==='error'?'模型异常 · 文字过滤中':(data.repeats||0)+' 转述 · '+(data.semantic||0)+' 语义重复';
    }
    $('resetX').hidden=!active || config.xMode==='off';
    $('resetX').onclick=async()=>{
      const ok=await chrome.tabs.sendMessage(tab.id,{type:'resetX'}).catch(()=>false);
      toast(ok?'已清空历史样本，当前列表仍参与比对':'请刷新 X 页面');
      update();
    };
  }
  drawRules(3);
  tokens('muted',2);
}
update().then(()=>wireWords('muted',2));
chrome.storage.onChanged.addListener(()=>setTimeout(update,100));
