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
let port,tabId,data,revision=0;
function drawStats(){
  const off=config.offSites.includes(data?.key);
  const active=config.enabled && !off;
  $('hero').classList.toggle('paused',!active);
  $('status').textContent=!config.enabled?t('全局过滤已暂停'):off?t('本站已停用'):t('全局过滤已开启');
  $('folded').textContent=active && data?data.folded:'—';
  $('total').textContent=active && data?t('条已折叠 / 本页 {0} 条',data.total):t('条已折叠');
  $('site').textContent=data ? t(F.sites[data.key][0])+(data.split?' · '+t('{0} 条分歧',data.split):'') : t('未连接 · 请在支持的网站刷新');
  $('xPanel').hidden=!['x','substack'].includes(data?.key);
  if(!$('xPanel').hidden){
    $('xStats').textContent=!active?t('已暂停'):config.xMode==='off'?t('未开启'):t('{0} 转述 · {1} 变化',data.repeats||0,data.changes||0);
    if(active && config.xMode!=='off' && config.xSemantic!=='off'){
      $('xStats').textContent=data.modelStatus==='error'?t('模型异常 · 文字过滤中'):t('{0} 转述 · {1} 语义重复',data.repeats||0,data.semantic||0);
    }
    $('resetX').hidden=!active || config.xMode==='off';
    $('resetX').onclick=async()=>{
      const ok=await chrome.tabs.sendMessage(tabId,{type:'resetX'}).catch(()=>false);
      toast(ok?t('已清空历史样本，当前列表仍参与比对'):t('请刷新当前页面'));
      update();
    };
  }
}
function watchTab(id){
  if(port && id===tabId)return;
  port?.disconnect();
  port=null;
  tabId=id;
  data=null;
  if(!id)return;
  const source=port=chrome.tabs.connect(id,{name:'feedStats',frameId:0});
  source.onMessage.addListener(snapshot=>{
    if(port!==source)return;
    data=snapshot;
    drawStats();
  });
  source.onDisconnect.addListener(()=>{
    void chrome.runtime.lastError;
    if(port!==source)return;
    port=null;
    data=null;
    drawStats();
  });
}
async function update(){
  const request=++revision;
  const [next,[tab]]=await Promise.all([chrome.storage.local.get(F.defaults),chrome.tabs.query({active:true,currentWindow:true})]);
  if(request!==revision)return;
  config=next;
  localizePage(config.language);
  watchTab(tab?.id);
  drawStats();
  $('power').replaceChildren(toggle(t('全局过滤'),config.enabled,v=>save({enabled:v})));
  $('peerCount').textContent=t('{0} 条个人判断 · {1} 个外部视角',config.opinions.length,config.peers.filter(p=>p.enabled).length);
  drawRules(3);
  tokens('muted',2);
}
update().then(()=>{
  wireWords('muted',2);
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local' && Object.keys(changes).some(k=>Object.hasOwn(F.defaults,k)))update();
  });
  chrome.tabs.onUpdated.addListener((id,change)=>{
    if(id===tabId && change.status==='complete' && !port)watchTab(id);
  });
});
