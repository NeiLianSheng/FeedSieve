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
  for(const kind of ['post','author','keyword','similar','domain','inspect']){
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
  assert.deepEqual(props.documentUrlPatterns,['https://*/*','http://*/*']);
  const select=(kind='post',selectionText)=>click({menuItemId:prefix+kind,frameId:0,pageUrl:feed.url(),selectionText},{id:tabId});
  const right=selector=>feed.locator(selector).click({button:'right'});
  const hidden=selector=>feed.locator(selector+'[data-feedsieve-folded]').waitFor({state:'attached'});
  const stored=()=>ui.evaluate(async()=>(await chrome.storage.local.get({xHidden:[]})).xHidden);
  await right('#p2');
  await click({menuItemId:prefix+'post',frameId:2,pageUrl:feed.url()},{id:tabId});
  assert.match(await feed.locator('[role="status"]').allTextContents().then(text=>text.join('')),/嵌入页面/);
  assert.deepEqual(await stored(),[]);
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
  assert.ok(Object.values(menus).every(m=>m.visible));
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

  const caption='Testing a compact camera on the mountain trail at sunrise.';
  const photo=(id,code,author,body)=>'<article id="'+id+'"><a href="/'+author+'/">'+author+'</a>'+
    '<a href="/p/'+code+'/?img_index=2"><time>2h</time></a><img alt="Photo" width="150" height="90">'+
    '<section>Like</section><div><a href="/'+author+'/"><span dir="auto">'+author+'</span></a>'+
    '<span dir="auto">'+body+'</span></div><ul><li><a href="/other/">My comment</a></li></ul></article>';
  const igHTML='<main>'+photo('photo','Aa_12-B','studio.camera_long_01',caption)+
    photo('next','b2','studio.camera_long_01','Read <a href="https://l.instagram.com/?u=https%3A%2F%2Fwww.shop.example%2Fitem">our shop</a>')+
    photo('copy','c3','abc',caption)+
    '<article id="ad2"><section><span>赞助内容</span><img width="160" height="80" src="https://cdn.example/product.jpg"></section></article></main>';
  const reels='<main><div tabindex="-1"><div id="short"><video></video><a href="/maker.ig/reels/">maker.ig</a>'+
    '<div dir="auto">'+caption+'</div></div><div id="short2"><video></video><a href="/maker.ig/reels/">maker.ig</a>'+
    '<div dir="auto">Different short movie at the coast</div></div></div></main>';
  const grid='<main><a id="tile" href="/maker.ig/reel/CASE_8/"><img alt="Tile" width="90" height="90"></a></main>';
  await feed.route('https://www.instagram.com/**',r=>{
    const p=new URL(r.request().url()).pathname;
    return r.fulfill({contentType:'text/html;charset=utf-8',body:'<!doctype html>'+
      (p.startsWith('/reels/')?reels:p==='/explore/'?grid:igHTML)});
  });
  const igMsg=kind=>ui.evaluate(([id,type])=>chrome.tabs.sendMessage(id,{type}),[tabId,kind]);
  const igSelect=select;
  const igStorage=()=>ui.evaluate(()=>chrome.storage.local.get({instagramRules:[],instagramHidden:[],xHidden:[],xRules:[]}));
  const igRemove=async()=>{await ui.click('#xRules button');await ui.waitForFunction(()=>!document.querySelector('#xRules button'))};
  await ui.evaluate(()=>chrome.storage.local.set({xHidden:['p:55'],xRules:[{kind:'author',value:'abc'}],ad:true}));
  await ui.selectOption('#ruleSite','instagram');
  assert.ok(menus.post.contexts.includes('video'));
  await feed.goto('https://www.instagram.com/');
  await hidden('#ad2');
  const counts=async(total,folded)=>{
    const s=await igMsg('stats');
    assert.deepEqual([s.key,s.total,s.folded,s.cached],['instagram',total,folded,0]);
  };
  await counts(4,1);
  await right('#photo img');
  await click({menuItemId:prefix+'post',pageUrl:'https://x.com/home',frameId:0},{id:tabId});
  await igSelect();
  await hidden('#photo');
  await counts(4,2);
  assert.deepEqual((await igStorage()).instagramHidden,['p:Aa_12-B']);
  await feed.reload();await hidden('#photo');
  ui.once('dialog',d=>d.accept());
  await ui.click('#clearHidden');await visible('#photo');
  await right('#photo img');await igSelect('author');
  await hidden('#photo');await hidden('#next');await visible('#copy');
  assert.deepEqual((await igStorage()).instagramRules,[{kind:'author',value:'studio.camera_long_01'}]);
  await igRemove();await visible('#photo');
  await right('#photo img');await igSelect('keyword','My comment');
  await feed.getByRole('status').filter({hasText:'main post'}).waitFor();
  await right('#photo img');await igSelect('keyword','mountain trail');
  await hidden('#copy');await hidden('#photo');await igRemove();await visible('#photo');
  await right('#photo img');await igSelect('similar');await hidden('#copy');await igRemove();
  await visible('#next');await right('#next a[href*="l.instagram.com"]');await igSelect('domain');await hidden('#next');
  assert.deepEqual((await igStorage()).instagramRules,[{kind:'domain',value:'shop.example'}]);
  await igRemove();await visible('#next');
  await right('#next img');
  await feed.locator('#next time').evaluate(t=>t.closest('a').href='/p/changed/');
  await igSelect();await feed.getByRole('status').filter({hasText:'changed'}).waitFor();
  await feed.goto('https://www.instagram.com/reels/test/');
  await right('#short video');await igSelect();await hidden('#short');await visible('#short2');
  await feed.reload();await hidden('#short');await counts(2,1);
  await feed.goto('https://www.instagram.com/explore/');
  await right('#tile img');await igSelect();await hidden('#tile');
  assert.ok((await igStorage()).instagramHidden.includes('p:CASE_8'));
  await feed.goto('https://www.instagram.com/direct/inbox/');
  await visible('#photo');await counts(0,0);
  const mixed='<div role="main"><div role="feed">'+
    '<div id="stack" style="display:flex!important"><div><a href="/real/">real</a><a href="/p/Sample01/"><time>2h</time></a></div>'+
    '<div><img width="180" height="100" alt="image"><div id="overlay">Overlay</div></div></div>'+
    '<div role="article" id="suggest"><div><span>为你推荐</span></div><img width="180" height="100"></div>'+
    '<article id="organic"><img width="150" height="90"><h1>Sponsored</h1><ul><li><span>为你推荐</span></li></ul></article>'+
    '<article id="spon"><div><span><span>赞</span><span>助内容</span></span></div><video></video></article>'+
    '<div id="redirect"><a href="https://www.facebook.com/ads/ig_redirect/?id=42">Visit</a><img width="200" height="90"></div>'+
    '<div><img id="loose" width="160" height="90" alt="Standalone"></div>'+
    '<aside><article id="side"><img width="160" height="90"></article></aside></div></div>';
  await feed.route('https://www.instagram.com/?layout=feed',r=>r.fulfill({body:mixed,contentType:'text/html;charset=utf-8'}));
  await feed.goto('https://www.instagram.com/?layout=feed');
  await hidden('#spon');await hidden('#redirect');await counts(5,2);
  await right('#overlay');await select();await hidden('#stack');
  assert.equal(await feed.isVisible('#stack'),false);
  await visible('#suggest');await visible('#organic');await visible('#side');
  await counts(5,3);
  await feed.reload();await hidden('#stack');await visible('#suggest');
  ui.once('dialog',d=>d.accept());await ui.click('#clearHidden');await visible('#stack');
  assert.equal(await feed.locator('#stack').evaluate(el=>el.style.display),'flex');
  await right('#loose');await select();await hidden('#loose');await visible('#organic');
  await ui.evaluate(()=>chrome.storage.local.set({ad:false}));
  await visible('#spon');await visible('#redirect');
  await ui.click('#igImport summary');
  await ui.click('#igExample');
  assert.match(await ui.innerText('#igInfo'),/1 new/);
  const list=['! Example', 'www.instagram.com##span:has-text(/^Suggested for you$/):upward(article):style(height: 40px !important)',
    'instagram.com##article:has-text(为你推荐)',String.raw`www.instagram.com##article:has-text(/\nSponsored\n/)`,
    'www.instagram.com##article:has(a[href*="ads/ig_redirect"])',
    'instagram.com##+js(fake)', 'example.com##article:has-text(Sponsored)', 'instagram.com##article:has-text(/.*/)', '||example.com^'];
  await ui.setInputFiles('#igFile',{name:'social.txt',mimeType:'text/plain',buffer:Buffer.from(list.join('\r\n'))});
  await ui.getByText(/3 new, 1 duplicates, 4 skipped/).waitFor();
  await visible('#suggest');await ui.click('#igApply');
  await hidden('#suggest');await hidden('#spon');await hidden('#redirect');await visible('#organic');
  assert.equal((await igStorage()).instagramRules.length,3);
  await feed.reload();await hidden('#suggest');await counts(5,3);
  await ui.click('#igExample');assert.ok(await ui.isDisabled('#igApply'));
  for(const id of ['redirect','spon','suggest']){
    await ui.locator('#xRules button').first().click();await visible('#'+id);
  }
  await counts(5,0);
  console.log('PASS Instagram home overlays, inline styles, media fallback, local list preview, import, deduplication and undo');
  await ui.evaluate(()=>chrome.storage.local.set({offSites:['instagram']}));
  await installed();
  await feed.goto('https://www.instagram.com/');
  await right('#photo img');await igSelect();
  await feed.getByRole('status').filter({hasText:'paused'}).waitFor();
  assert.ok(Object.values(menus).every(m=>m.visible));
  const last=await igStorage();
  assert.deepEqual(last.xHidden,['p:55']);
  assert.deepEqual(last.xRules,[{kind:'author',value:'abc'}]);
  console.log('PASS Instagram photos, sponsored label, five actions, count, reload, undo, stale targets, Reels, grid, DMs and X isolation');
  const cases=[
    ['substack','substack.com/home','<article id="target"><a href="/@maker/note/c-35">2h</a><div class="FeedProseMirror">BODY</div></article>'],
    ['reddit','old.reddit.com/r/example/','<div id="target" class="thing link" data-author="maker-3"><a class="title" href="https://shop.example/">BODY</a></div>'],
    ['weibo','weibo.com/','<article id="target" class="woo-panel-main" mid="32"><a class="head_name">示例作者</a><div class="detail_wbtext">BODY</div></article>'],
    ['zhihu','www.zhihu.com/','<div id="target" class="TopstoryItem"><span class="AuthorInfo-name">示例作者</span><h2 class="ContentItem-title">BODY</h2></div>'],
    ['tieba','tieba.baidu.com/f?kw=sample','<ul id="thread_list"><li id="target" class="j_thread_list"><a href="/p/9" class="j_th_tit">BODY</a><a class="tb_icon_author">示例作者</a></li></ul>'],
    ['v2ex','www.v2ex.com/','<div id="Main"><div id="target" class="cell item"><span class="item_title"><a href="/t/10">BODY</a></span><strong><a href="/member/maker">maker</a></strong></div></div>'],
    ['hn','news.ycombinator.com/news','<table><tr class="athing" id="target"><td class="titleline"><a href="https://shop.example/">BODY</a></td></tr><tr><td class="subtext"><a class="hnuser">maker</a></td></tr></table>']
  ];
  await ui.evaluate(()=>chrome.storage.local.set({offSites:[],profilesEnabled:false}));
  await installed();
  assert.equal(Object.keys(menus).length,6);
  assert.equal(menus.inspect.title,'Explain filtering');
  for(const [site,url,card] of cases){
    const base=prefix;
    const pick=(kind)=>click({menuItemId:base+kind,pageUrl:feed.url(),frameId:0,selectionText:'compact camera'},{id:tabId});
    for(const action of ['post','keyword','author','similar','domain'])assert.ok(menus[action]?.visible);
    await ui.selectOption('#ruleSite',site);
    await feed.route('https://'+url,r=>r.fulfill({body:'<!doctype html><main>'+card.replace('BODY',caption)+'</main>',contentType:'text/html;charset=utf-8'}));
    await feed.goto('https://'+url);
    await visible('#target');
    await right('#target');await pick('post');await hidden('#target');
    const stats=await igMsg('stats');
    assert.deepEqual([stats.key,stats.folded,stats.total],[site,1,1]);
    await feed.reload();await hidden('#target');
    ui.once('dialog',d=>d.accept());await ui.click('#clearHidden');await visible('#target');
    for(const kind of ['author','keyword','similar',...(['hn','reddit'].includes(site)?['domain']:[])]){
      await right(site==='hn'&&kind==='author'?'.hnuser':'#target');
      await pick(kind);await hidden('#target');await igRemove();await visible('#target');
    }
    console.log('PASS menu actions, persistent hide, stats and undo',site);
  }
  const web='<main><article id="webA"><a rel="author" href="/lab">Lab</a><p>'+caption+'</p>'+
    '<a href="https://shop.example/offer"><img width="90" height="90" alt="Item"></a></article>'+
    '<p id="webB">A different paragraph for testing</p><form><p id="private">'+caption+'</p><input type="password"></form>'+
    '<div contenteditable="true"><p id="edit">'+caption+'</p></div></main>';
  for(const url of ['https://alpha.example/','http://beta.example/']){
    await feed.route(url,r=>r.fulfill({body:'<!doctype html>'+web,contentType:'text/html;charset=utf-8'}));
  }
  await feed.goto('https://alpha.example/');
  await right('#webA img');await select('inspect');
  await feed.getByRole('status').filter({hasText:'No active content rules'}).waitFor();
  await visible('#webA');
  await right('#webA img');await select();await hidden('#webA');
  await feed.reload();await hidden('#webA');
  await feed.goto('http://beta.example/');
  await visible('#webA');await right('#webB');await select();await hidden('#webB');
  await feed.goto('https://alpha.example/');await hidden('#webA');await visible('#webB');
  await ui.selectOption('#ruleSite','web:alpha.example');
  ui.once('dialog',d=>d.accept());await ui.click('#clearHidden');await visible('#webA');
  assert.equal(await ui.inputValue('#ruleSite'),'web:alpha.example');
  for(const kind of ['author','domain','keyword','similar']){
    await right('#webA img');await select(kind,'compact camera');await hidden('#webA');
    await visible('#private');await visible('#edit');await igRemove();await visible('#webA');
  }
  await right('#private');await select();await feed.getByRole('status').filter({hasText:'Right-click text'}).waitFor();
  await visible('#private');
  await ui.evaluate(()=>chrome.storage.local.set({enabled:false}));await installed();
  assert.ok(Object.values(menus).every(m=>!m.visible));
  console.log('PASS HTTP(S) arbitrary hosts, site isolation, protected forms and editors, local rules, disable');

})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>ctx?.close());
