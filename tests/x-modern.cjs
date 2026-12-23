const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
fs.mkdirSync('test-results',{recursive:true});
const userDir=fs.mkdtempSync(path.resolve('test-results','x-modern-'));
const dir=path.resolve('extension');
const phrase='认识一下星河（由 demo-6.3 和 sky-model-3 （8K）共同完成）';
const quote='<article role="none"><div lang="zh" dir="auto">'+phrase+'</div><span>Ad</span></article>';
function card(id,body,extra=''){
  return `<div role="article" id="post${id}"><a href="/writer${id}/status/${id}" tabindex="-1"></a>
    <article role="none"><div><div><div>${body?'<div lang="zh" dir="auto">'+body+'</div>':''}</div></div></div>
    ${extra}</article></div>`;
}
const thread='<li>'+card(11,phrase,'<video></video>'+quote)+card(12,'这里是同一串中的另一条内容。')+'</li>'+
  '<li>'+card(13,'','<video></video>'+quote)+'</li>'+
  '<li><div role="article"><a href="https://example.org/name/status/123"></a><article>Not a post</article></div></li>';
let ctx;
(async()=>{
  ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  ctx.setDefaultTimeout(5000);
  const ui=ctx.pages()[0];
  await ui.goto('chrome://extensions/');
  const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  const feed=await ctx.newPage();
  await feed.route('**/*',r=>r.fulfill({body:'<!doctype html><main><ul></ul></main>',contentType:'text/html;charset=utf-8'}));
  await feed.goto('https://x.com/home');
  await ui.goto('chrome-extension://'+id+'/popup.html');
  await ui.waitForSelector('#rules label');
  await feed.evaluate(html=>document.querySelector('ul').innerHTML=html,thread);
  await ui.fill('#mutedForm input',phrase.replace(/（/g,'(').replace(/）/g,')').toLowerCase());
  await ui.press('#mutedForm input','Enter');
  await ui.waitForSelector('#muted button');
  const folded=feed.locator('[data-feedsieve-folded]');
  const target=feed.locator('#post11');
  await target.waitFor({state:'hidden'});
  assert.equal(await folded.count(),1);
  assert.equal(await folded.getAttribute('id'),'post11');
  assert.ok(await feed.isVisible('#post12') && await feed.isVisible('#post13'));
  await ui.reload();
  await ui.waitForFunction(()=>document.querySelector('#folded').textContent==='1');
  assert.match(await ui.innerText('#total'),/\b3\b/);
  const query=type=>ui.evaluate(async type=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    return chrome.tabs.sendMessage(tab.id,{type});
  },type);
  assert.deepEqual((await query('authors')).names,['writer11','writer12','writer13']);
  console.log('PASS modern X popup mute, counts, video, isolated quotes and thread siblings');
  const body=target.locator('div[dir="auto"]').first();
  await body.evaluate(el=>el.textContent='新的正文，无屏蔽词。');
  await target.waitFor({state:'visible'});
  await body.evaluate((el,value)=>{el.removeAttribute('lang');el.textContent=value;},phrase);
  await feed.waitForTimeout(250);
  assert.ok(await target.isVisible());
  await body.evaluate(el=>el.lang='zh');
  await target.waitFor({state:'hidden'});
  await ui.click('#muted button');
  await target.waitFor({state:'visible'});
  await ui.fill('#mutedForm input',phrase);
  await ui.press('#mutedForm input','Enter');
  await target.waitFor({state:'hidden'});
  await feed.goto('https://x.com/writer11/status/11');
  await feed.evaluate(html=>document.querySelector('ul').innerHTML=html,'<li>'+card(11,phrase)+card(14,phrase)+'</li>');
  await feed.locator('#post14').waitFor({state:'hidden'});
  assert.ok(await target.isVisible());
  await feed.locator('li').evaluate(el=>el.remove());
  await feed.waitForTimeout(250);
  assert.equal((await query('stats')).total,0);
  console.log('PASS modern X recycled rows, delayed body attributes, unmute and status protection');

  // X also serves carousel ads with neither a post permalink nor role="article".
  const badge=(name,word)=>`<div><a href="/${name}">${word}</a><button aria-haspopup="menu" aria-label="更多">…</button></div>`;
  const ads='<li><div><article id="carousel">'+badge('shop','广告')+
    '<div lang="en" dir="auto">Browse the map collection.</div><a href="https://example.org/item">Map</a></article></div></li>'+
    '<li>'+card(21,'An English promotion',badge('writer21','Ad'))+card(22,'同串中保留的普通帖子')+'</li>'+
    '<li>'+card(23,'我正在研究<span>广告</span>'+badge('writer23','广告'))+'</li>'+
    '<li>'+card(24,'引用内容不代表主帖','<article>'+badge('quoted','Sponsored')+'</article>')+'</li>'+
    '<li>'+card(25,'这条帖子的作者叫 Ad','<a href="/writer25"><span>Ad</span></a>')+'</li>';
  await feed.goto('https://x.com/home');
  await feed.evaluate(html=>document.querySelector('ul').innerHTML=html,ads);
  const hiddenIds=()=>folded.evaluateAll(nodes=>nodes.map(el=>el.id));
  await feed.waitForSelector('[data-feedsieve-folded]',{state:'attached'});
  assert.deepEqual(await hiddenIds(),['carousel','post21']);
  assert.equal((await query('stats')).total,6);
  assert.ok(await feed.isVisible('#post22'));
  const adSwitch=ui.locator('#rules input').first();
  await adSwitch.uncheck();
  await feed.locator('#carousel').waitFor({state:'visible'});
  assert.deepEqual(await hiddenIds(),[]);
  await adSwitch.check();
  await feed.locator('#carousel').waitFor({state:'hidden'});
  assert.deepEqual(await hiddenIds(),['carousel','post21']);
  const menu=feed.locator('#carousel button');
  await menu.evaluate(el=>el.removeAttribute('aria-haspopup'));
  await feed.locator('#carousel').waitFor({state:'visible'});
  await menu.evaluate(el=>el.setAttribute('aria-haspopup','menu'));
  await feed.locator('#carousel').waitFor({state:'hidden'});
  assert.deepEqual(await hiddenIds(),['carousel','post21']);
  console.log('PASS X carousel and permalink ads, nearby posts, body, names, quotes, ad switch and late menu');
  const ref=id=>`<div role="article"><a href="/writer31/status/${id}?s=20"></a>
    <article role="none"><div lang="en" dir="auto">RSI and work hours</div><video></video></article></div>`;
  const quotes=card(31,'Nvidia chip earnings','<video></video>')+card(32,'',ref(77))+
    card(33,'',ref(77))+card(34,'New figures and sources',ref(77))+
    card(35,'','<video></video>'+ref(77))+card(36,'',ref(31))+
    card(37,'',ref(77).replace('/writer31/','https://example.org/writer31/'))+
    '<article data-testid="tweet" id="classicQuote"><a href="/someone/status/38">time</a>'+
    '<div data-testid="quoteTweet"><a href="/writer31/status/31"><time>1h</time></a>'+
    '<div data-testid="tweetText">Nvidia chip earnings</div></div></article>';
  await feed.evaluate(html=>document.querySelector('ul').innerHTML=html,quotes);
  await feed.waitForSelector('#post33[data-feedsieve-folded]',{state:'attached'});
  assert.deepEqual(await hiddenIds(),['post33','post36','classicQuote']);
  assert.equal((await query('stats')).repeats,3);
  await feed.locator('#post33 [role="article"] a').evaluate(a=>a.href='/writer31/status/88');
  await feed.locator('#post33').waitFor({state:'visible'});
  assert.deepEqual(await hiddenIds(),['post36','classicQuote']);
  console.log('PASS X repeated quotes, different clips, extra commentary, new media, foreign links and recycled IDs');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>ctx?.close());
