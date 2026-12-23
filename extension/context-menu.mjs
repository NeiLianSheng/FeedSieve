import './i18n.js';
import './engine.js';
import './discovery.js';
import './x-blocks.js';

// Keep the original IDs so updates replace old items instead of duplicating them.
const menuPrefix='feedsieve-hide-x-';
const actions={
  post:['屏蔽这条帖子','Hide this post'],
  author:['屏蔽该作者','Mute this author'],
  keyword:['屏蔽选中的关键词','Mute selected text'],
  similar:['屏蔽相似内容','Hide similar posts'],
  domain:['屏蔽该域名','Block this domain'],
  inspect:['查看过滤原因','Explain filtering']
};
const documentUrlPatterns=chrome.runtime.getManifest().content_scripts[0].matches;
function siteFor(url){
  try{
    const u=new URL(url);
    if(/^https?:$/.test(u.protocol))return FeedSieveBlocks.scope(u.hostname);
  }catch{return;}
}
async function syncMenu(){
  const {language,enabled}=await chrome.storage.local.get({language:'auto',enabled:true});
  const zh=FeedSieveI18n.resolve(language,chrome.i18n.getUILanguage())==='zh-CN';
  for(const [kind,titles] of Object.entries(actions)){
    const id=menuPrefix+kind;
    const props={
      title:titles[zh?0:1],
      contexts:kind==='keyword'?['selection']:['page','link','selection','image','video','audio'],
      documentUrlPatterns,visible:enabled
    };
    chrome.contextMenus.update(id,props,()=>{
      if(chrome.runtime.lastError)chrome.contextMenus.create({id,...props});
    });
  }
}
chrome.runtime.onInstalled.addListener(syncMenu);
chrome.runtime.onStartup.addListener(syncMenu);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && (changes.language || changes.enabled))syncMenu();
});
chrome.contextMenus.onClicked.addListener((info,tab)=>{
  const site=siteFor(info.pageUrl);
  if(!site || !tab?.id || !String(info.menuItemId).startsWith(menuPrefix))return;
  const kind=info.menuItemId.slice(menuPrefix.length);
  if(!Object.hasOwn(actions,kind))return;
  // Frame selections must never be applied to the last top-level right click.
  const msg=info.frameId?{type:'frameMenuUnavailable'}:{type:'hidePost',site,kind};
  if(!info.frameId && kind==='keyword')msg.selection=info.selectionText?.trim().slice(0,65);
  // Chrome can keep the native menu on a tab opened before the extension loaded.
  // Give the user a visible signal when there is no content script to handle it.
  return chrome.tabs.sendMessage(tab.id,msg,{frameId:0}).catch(()=>
    chrome.action?.setBadgeText({tabId:tab.id,text:'!'}).catch(()=>{}));
});

// Serialize additions and removals across tabs. Only an explicit menu
// choice can save an author, keyword, text sample or hostname.
let writes=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.type==='v2exEditor'){
    if(sender.id!==chrome.runtime.id || sender.frameId!==0 || sender.tab?.incognito ||
       siteFor(sender.url)!=='v2ex' || typeof msg.name!=='string' || !/^\w{1,64}$/.test(msg.name))return;
    chrome.tabs.create({url:chrome.runtime.getURL('options.html#sites?member='+msg.name)})
      .then(()=>respond(true),()=>respond(false));
    return true;
  }
  if(msg?.type==='importIg'){
    if(sender.id!==chrome.runtime.id || sender.tab?.incognito ||
      sender.url?.split('#')[0]!==chrome.runtime.getURL('options.html') ||
      !Array.isArray(msg.rules) || !msg.rules.length || msg.rules.length>3 ||
      !msg.rules.every(r=>r?.kind==='igBadge' && FeedSieveBlocks.valid(r,'instagram')))return;
    writes=writes.then(async()=>{
      const {instagramRules}=await chrome.storage.local.get({instagramRules:[]});
      let next=instagramRules;
      for(const rule of msg.rules){
        next=FeedSieveBlocks.change(next,rule,true,'instagram');
        if(!next)return false;
      }
      await chrome.storage.local.set({instagramRules:next});
      return true;
    }).then(respond,()=>respond(false)).catch(()=>{});
    return true;
  }
  if(!['setHidden','setRule','learnHidden','clearHidden'].includes(msg?.type) || sender.id!==chrome.runtime.id ||
    sender.tab?.incognito || typeof msg.hide!=='boolean')return;
  const options=sender.url?.split('#')[0]===chrome.runtime.getURL('options.html');
  // Derive the storage namespace from the actual tab, never a page-supplied site.
  const site=options && !msg.hide && ['setRule','clearHidden'].includes(msg.type)?msg.site:siteFor(sender.url);
  if(msg.type==='clearHidden' && (!options || msg.hide))return;
  if(!FeedSieveBlocks.validScope(site) || sender.frameId>0)return;
  const tokenPattern=site==='instagram'?/^p:[a-zA-Z0-9_-]{1,64}$/:/^p:\d{1,24}$/;
  if(['setHidden','learnHidden'].includes(msg.type) && (typeof msg.token!=='string' ||
    !(tokenPattern.test(msg.token) || /^a:[a-z0-9]{1,7}\.[a-z0-9]{1,7}$/.test(msg.token))))return;
  const rulesKey=site+'Rules',hiddenKey=site+'Hidden',learnedKey=site+'Learned';
  writes=writes.then(async()=>{
    if(msg.type==='clearHidden'){
      await chrome.storage.local.set({[hiddenKey]:[],[learnedKey]:[]});
      return true;
    }
    if(msg.type==='setRule'){
      const {[rulesKey]:rules}=await chrome.storage.local.get({[rulesKey]:[]});
      const next=FeedSieveBlocks.change(rules,msg.rule,msg.hide,site);
      if(!next)return 'limit';
      await chrome.storage.local.set({[rulesKey]:next});
      return true;
    }
    const state=await chrome.storage.local.get({[hiddenKey]:[],[learnedKey]:[],learnManual:true,
      enabled:true,xSemantic:'balanced',xMode:'fold',offSites:[],customSites:[]});
    const hidden=state[hiddenKey],learned=state[learnedKey].filter(s=>s.token!==msg.token);
    if(msg.type==='learnHidden'){
      // Inference can finish after an undo in another tab.
      if(!msg.hide){
        await chrome.storage.local.set({[learnedKey]:learned});
        return true;
      }
      if(!hidden.includes(msg.token) || !state.enabled || !state.learnManual ||
         state.xSemantic==='off' || state.xMode==='off' ||
         (site.startsWith('web:')?!FeedSieve.webSettings(state,site.slice(4)).enabled:state.offSites.includes(site)))return false;
      const {key,size,vector}=msg;
      if(typeof key!=='string' || !/^[a-z0-9]{1,7}\.[a-z0-9]{1,7}$/.test(key) ||
         !Number.isInteger(size) || size<1 || size>1800 || typeof vector!=='string' ||
         !/^[A-Za-z0-9+/]{2048}$/.test(vector))return false;
      learned.push({token:msg.token,key,size,vector});
      await chrome.storage.local.set({[learnedKey]:learned.slice(-12)});
      return true;
    }
    const next=hidden.filter(id=>id!==msg.token);
    if(msg.hide)next.push(msg.token);
    const kept=next.slice(-500);
    await chrome.storage.local.set({[hiddenKey]:kept,[learnedKey]:learned.filter(s=>kept.includes(s.token))});
    return true;
  }).then(respond,()=>respond(false)).catch(()=>{});
  return true;
});
