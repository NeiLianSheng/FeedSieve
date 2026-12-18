import './i18n.js';
import './engine.js';
import './x-blocks.js';

const menuPrefix='feedsieve-hide-x-';
const actions={
  post:['屏蔽这条帖子','Hide this post'],
  author:['屏蔽该作者','Mute this author'],
  keyword:['屏蔽选中的关键词','Mute selected text'],
  similar:['屏蔽相似内容','Hide similar posts'],
  domain:['屏蔽该域名','Block this domain']
};
const isX=url=>/^https:\/\/(?:(?:www\.)?x|(?:www\.|mobile\.)?twitter)\.com\//i.test(url);
const documentUrlPatterns=chrome.runtime.getManifest().content_scripts[0].matches.filter(isX);
async function syncMenu(){
  const {language,enabled,offSites}=await chrome.storage.local.get({language:'auto',enabled:true,offSites:[]});
  const zh=FeedSieveI18n.resolve(language,chrome.i18n.getUILanguage())==='zh-CN';
  for(const [kind,titles] of Object.entries(actions)){
    const id=menuPrefix+kind;
    const props={
      title:titles[zh?0:1],
      contexts:kind==='keyword'?['selection']:['page','link','selection','image','video','audio'],
      documentUrlPatterns,visible:enabled && !offSites.includes('x')
    };
    chrome.contextMenus.update(id,props,()=>{
      if(chrome.runtime.lastError)chrome.contextMenus.create({id,...props});
    });
  }
}
chrome.runtime.onInstalled.addListener(syncMenu);
chrome.runtime.onStartup.addListener(syncMenu);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && (changes.language || changes.enabled || changes.offSites))syncMenu();
});
chrome.contextMenus.onClicked.addListener((info,tab)=>{
  if(!String(info.menuItemId).startsWith(menuPrefix) || !tab?.id || info.frameId || !isX(info.pageUrl))return;
  const kind=info.menuItemId.slice(menuPrefix.length);
  if(!Object.hasOwn(actions,kind))return;
  const msg={type:'hideXPost',kind};
  if(kind==='keyword')msg.selection=info.selectionText?.trim().slice(0,65);
  return chrome.tabs.sendMessage(tab.id,msg,{frameId:0}).catch(()=>{});
});

// Serialize additions and removals across tabs. Only an explicit menu
// choice can save an author, keyword, text sample or hostname.
let writes=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(!['setXHidden','setXRule'].includes(msg?.type) || sender.id!==chrome.runtime.id ||
    sender.tab?.incognito || typeof msg.hide!=='boolean')return;
  const options=sender.url?.split('#')[0]===chrome.runtime.getURL('options.html');
  if(!isX(sender.url) && !(options && !msg.hide && msg.type==='setXRule'))return;
  if(msg.type==='setXHidden' && (typeof msg.token!=='string' ||
    !/^(?:p:\d{1,24}|a:[a-z0-9]{1,7}\.[a-z0-9]{1,7})$/.test(msg.token)))return;
  writes=writes.then(async()=>{
    if(msg.type==='setXRule'){
      const {xRules}=await chrome.storage.local.get({xRules:[]});
      const next=FeedSieveBlocks.change(xRules,msg.rule,msg.hide);
      if(!next)return 'limit';
      await chrome.storage.local.set({xRules:next});
      return true;
    }
    const {xHidden}=await chrome.storage.local.get({xHidden:[]});
    const next=xHidden.filter(id=>id!==msg.token);
    if(msg.hide)next.push(msg.token);
    await chrome.storage.local.set({xHidden:next.slice(-500)});
    return true;
  }).then(respond,()=>respond(false)).catch(()=>{});
  return true;
});
