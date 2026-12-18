const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
fs.mkdirSync('test-results',{recursive:true});
const userDir=fs.mkdtempSync(path.resolve('test-results','menu-'));
const dir=path.resolve('extension');
const html=`<!doctype html><meta charset="utf-8"><button id="outside">Outside</button><main><ul>
<li><div id="p1" role="article"><a href="/abc/status/31" tabindex="-1"></a>
  <article role="none"><div lang="zh" dir="auto">第一条消息</div><article>Quote</article></article></div>
<div id="p2" role="article"><a href="/abc/status/32"></a><article><div lang="zh" dir="auto">第二条消息</div></article></div></li>
<li><div><article id="ad"><div><a href="/abc">广告</a><button aria-haspopup="menu">…</button></div>
<div lang="en" dir="auto">Browse the map collection.</div><a href="https://example.org/item?ref=test"><img width="100" height="60" alt="Map"></a></article></div></li>
<li><article id="classic" data-testid="tweet"><a href="/abc/status/33">author</a><div data-testid="tweetText">Classic post</div></article></li>
</ul></main>`;
let ctx;
(async()=>{
  ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  ctx.setDefaultTimeout(5000);
  const ui=ctx.pages()[0];
  await ui.goto('chrome://extensions/');
  const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  await ui.goto('chrome-extension://'+id+'/options.html');
  await ui.waitForSelector('#rules input');
  await ui.evaluate(()=>chrome.storage.local.set({language:'zh-CN',ad:false,xSemantic:'off'}));
  const feed=await ctx.newPage();
  await feed.route('**/*',r=>r.fulfill({body:html,contentType:'text/html;charset=utf-8'}));
  await feed.goto('https://x.com/home');
  // Verify actual Chrome registration. Headless Chromium has no clickable OS
  // menu, so bridge its click event to the real handler and tab messaging.
  const prefix='feedsieve-hide-x-',menus={};
  for(const kind of ['post','author','keyword','similar','domain']){
    await ui.waitForFunction(id=>new Promise(resolve=>chrome.contextMenus.update(id,{enabled:true},
      ()=>resolve(!chrome.runtime.lastError))),prefix+kind);
  }
  const tabId=await ui.evaluate(async()=>(await chrome.tabs.query({active:true,currentWindow:true}))[0].id);
  let click,installed;
  const noop={addListener(){}};
  global.chrome={
    runtime:{getManifest:()=>require('../extension/manifest.json'),onInstalled:{addListener(fn){installed=fn;}},onStartup:noop,onMessage:noop},
    storage:{local:{get:()=>ui.evaluate(()=>chrome.storage.local.get({language:'auto',enabled:true,offSites:[]}))},onChanged:noop},
    i18n:{getUILanguage:()=>'en'},
    contextMenus:{onClicked:{addListener(fn){click=fn;}},update(id,value){menus[id.slice(prefix.length)]=value;}},
    tabs:{sendMessage:(id,msg,opts)=>ui.evaluate(([id,msg,opts])=>chrome.tabs.sendMessage(id,msg,opts),[id,msg,opts])}
  };
  await import('../extension/context-menu.mjs');
  await installed();
  const props=menus.post;
  assert.match(props.title,/屏蔽这条帖子/);
  assert.deepEqual(menus.keyword.contexts,['selection']);
  assert.equal(menus.author.title,'屏蔽该作者');
  assert.equal(menus.domain.title,'屏蔽该域名');
  assert.equal(menus.similar.title,'屏蔽相似内容');
  assert.ok(props.contexts.includes('image') && props.visible);
  assert.equal(props.documentUrlPatterns.length,5);
  assert.ok(props.documentUrlPatterns.every(s=>/\b(x|twitter)\.com\//.test(s)));
  const select=(kind='post',selectionText)=>click({menuItemId:prefix+kind,frameId:0,pageUrl:feed.url(),selectionText},{id:tabId});
  const right=selector=>feed.locator(selector).click({button:'right'});
  const hidden=selector=>feed.locator(selector+'[data-feedsieve-folded]').waitFor({state:'attached'});
  const stored=()=>ui.evaluate(async()=>(await chrome.storage.local.get({xHidden:[]})).xHidden);
  await right('#p1 article article');
  await select();
  await hidden('#p1');
  assert.ok(await feed.isVisible('#p2'));
  assert.deepEqual(await stored(),['p:31']);
  await feed.reload();
  await hidden('#p1');
  // The first enabled control after Outside is Undo inside the closed shadow root.
  await feed.focus('#outside');
  await feed.keyboard.press('Tab');
  await feed.keyboard.press('Enter');
  await feed.locator('#p1').waitFor({state:'visible'});
  assert.deepEqual(await stored(),[]);
  console.log('PASS native menu registration, nested post, sibling, persistence and keyboard undo');
  await right('#p2');
  await feed.locator('#p2 a').evaluate(a=>a.href='/abc/status/999');
  await select();
  await feed.getByRole('status').filter({hasText:'帖子已变化'}).waitFor();
  await right('#p1');
  await right('#outside');
  await select();
  await feed.getByRole('status').filter({hasText:'请在帖子上右击'}).waitFor();
  assert.deepEqual(await stored(),[]);
  await right('#ad img');
  await select();
  await hidden('#ad');
  assert.match((await stored())[0],/^a:[a-z0-9]+\.[a-z0-9]+$/);
  await feed.reload();
  await hidden('#ad');
  await right('#classic');
  await select();
  await hidden('#classic');
  assert.equal((await stored())[1],'p:33');
  await ui.evaluate(()=>chrome.storage.local.set({language:'en',offSites:['x']}));
  await installed();
  assert.ok(Object.values(menus).every(m=>!m.visible));
  assert.match(menus.post.title,/Hide this post/);
  assert.match(menus.domain.title,/Block this domain/);
  await feed.locator('#classic').waitFor({state:'visible'});
  console.log('PASS stale target, outside click, carousel fingerprint, classic post, language and site toggle');
  await ui.evaluate(()=>chrome.storage.local.set({offSites:[]}));
  await hidden('#classic');
  await ui.waitForFunction(()=>document.querySelector('#hiddenCount').textContent.includes('2 hidden'));
  ui.once('dialog',dialog=>dialog.accept());
  await ui.click('#clearHidden');
  await feed.locator('#classic').waitFor({state:'visible'});
  assert.ok(await feed.isVisible('#ad'));
  assert.deepEqual(await stored(),[]);
  console.log('PASS bulk undo in settings');
  const rules=()=>ui.evaluate(async()=>(await chrome.storage.local.get({xRules:[]})).xRules);
  const remove=async()=>{
    await ui.click('#xRules button');
    await ui.waitForFunction(()=>!document.querySelector('#xRules button'));
    assert.deepEqual(await rules(),[]);
  };
  const visible=selector=>feed.locator(selector).waitFor({state:'visible'});
  await right('#p1');
  await select('author');
  await hidden('#p1');
  await hidden('#p2');
  await hidden('#classic');
  assert.deepEqual(await rules(),[{kind:'author',value:'abc'}]);
  await feed.reload();
  await hidden('#p2');
  await feed.focus('#outside');
  await feed.keyboard.press('Tab');
  await feed.keyboard.press('Enter');
  await visible('#p1');
  await visible('#p2');
  assert.deepEqual(await rules(),[]);
  await right('#p2');
  await select('keyword','第二条');
  await hidden('#p2');
  assert.ok(await feed.isVisible('#p1'));
  assert.deepEqual(await rules(),[{kind:'keyword',value:'第二条'}]);
  assert.deepEqual(await ui.evaluate(async()=>(await chrome.storage.local.get({muted:[]})).muted),[]);
  await remove();
  await visible('#p2');
  console.log('PASS author, selection, X-only storage, reload and remove in settings');
  const card=(id,text)=>`<li><div role="article" id="x${id}"><a href="/lab/status/${id}"></a>
    <article><div lang="zh" dir="auto">${text}</div></article></div></li>`;
  const insert=html=>feed.evaluate(html=>document.querySelector('ul').insertAdjacentHTML('beforeend',html),html);
  await insert(card(100,'Read <a href="https://t.co/abc" title="https://www.example.org/item">example.org/item</a>')+
    card(101,'<a href="https://notexample.org">Lookalike</a>')+
    card(102,'Two sites <a href="https://first.test/">One</a> <a href="https://second.test/">Two</a>')+
    card(103,'<a href="https://t.co/abcdef">short</a>')+
    card(104,'<article><a href="https://example.org">quoted</a></article>'));
  await right('#ad img');
  await select('domain');
  await hidden('#ad');
  await hidden('#x100');
  assert.deepEqual(await rules(),[{kind:'domain',value:'example.org'}]);
  assert.ok(await feed.isVisible('#x101') && await feed.isVisible('#x104'));
  await remove();
  await visible('#ad');
  await right('#x102');
  await select('domain');
  await feed.getByRole('status').filter({hasText:'Multiple domains'}).waitFor();
  await right('#x103 a[href*="t.co"]');
  await select('domain');
  await feed.getByRole('status').filter({hasText:'No external domain'}).waitFor();
  assert.deepEqual(await rules(),[]);
  await right('#x102 a[href*="second.test"]');
  await select('domain');
  await hidden('#x102');
  assert.deepEqual(await rules(),[{kind:'domain',value:'second.test'}]);
  await remove();
  console.log('PASS image and link domain, t.co expansion, multiple hosts and quoted link isolation');
  const q=require('./test-vectors.json').queries;
  await ui.evaluate(()=>chrome.storage.local.set({xMode:'mark',xSemantic:'balanced'}));
  await insert(card(105,q[0])+card(106,q[1])+card(107,q[3]));
  await right('#x105');
  await select('similar');
  await hidden('#x105');
  await hidden('#x106');
  assert.ok(await feed.isVisible('#x107'));
  await feed.reload();
  await insert(card(106,q[1]));
  await hidden('#x106');
  await remove();
  await visible('#x106');
  await ui.evaluate(()=>chrome.storage.local.set({xSemantic:'off'}));
  await insert(card(108,q[8])+card(109,q[8].replace('30%','40%'))+card(110,q[8].replace('。','！')));
  await right('#x108');
  await select('similar');
  await hidden('#x108');
  await hidden('#x110');
  assert.ok(await feed.isVisible('#x109'));
  await remove();
  console.log('PASS persistent cross-language similarity, text-only fallback and changed figures');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>ctx?.close());
