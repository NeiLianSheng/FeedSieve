const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
const {chromium}=require('playwright');
fs.mkdirSync('test-results',{recursive:true});
const profile=fs.mkdtempSync(path.resolve('test-results','counts-'));
const dir=path.resolve('extension');
const card=(id,text)=>`<li><div role="article" id="p${id}"><a href="/lab/status/${id}" tabindex="-1"></a>
  <article role="none"><div lang="zh" dir="auto">${text}</div></article></div></li>`;
const feedHtml=Array.from({length:16},(_,i)=>card(100+i,'日常消息 '+i)).join('');
let ctx;
(async()=>{
  ctx=await chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  ctx.setDefaultTimeout(4000);
  const popup=ctx.pages()[0];
  await popup.setViewportSize({width:376,height:600});
  await popup.goto('chrome://extensions/');
  const id=await popup.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  const home='chrome-extension://'+id+'/popup.html';
  await popup.goto(home);
  await popup.evaluate(()=>chrome.storage.local.set({
    language:'zh-CN',muted:['广告'],xHidden:['p:201'],xSemantic:'off',profilesEnabled:false
  }));
  const feed=await ctx.newPage();
  await feed.route('**/*',route=>route.fulfill({contentType:'text/html;charset=utf-8',
    body:'<!doctype html><button id="start">Start</button><main><ul>'+feedHtml+'</ul></main>'}));
  await feed.goto('https://x.com/home');
  await popup.reload();
  const marked=feed.locator('main [data-feedsieve-folded="1"]');
  async function check(folded,total){
    await popup.waitForFunction(([f,n])=>document.querySelector('#folded').textContent===String(f) &&
      document.querySelector('#total').textContent.includes('本页 '+n+' 条'),[folded,total]);
    assert.equal(await marked.count(),folded);
  }
  await check(0,16);
  await popup.fill('#mutedForm input','限时优惠');
  // Recycle existing cards after the popup is open, with no storage changes.
  await feed.locator('#p100 a').evaluate(a=>a.href='/lab/status/201');
  await feed.locator('#p101 div[lang]').evaluate(el=>el.textContent='这里有广告');
  await feed.waitForFunction(()=>document.querySelectorAll('main [data-feedsieve-folded]').length===2);
  await check(2,16);
  assert.equal(await popup.inputValue('#mutedForm input'),'限时优惠');
  await popup.screenshot({path:'test-results/popup-count.png'});
  console.log('PASS live popup count 0 -> 2 of 16 (manual + keyword), input preserved');
  // Tab once to Undo, twice to Show in the first closed shadow root.
  const toggle=async()=>{
    await feed.focus('#start');
    await feed.keyboard.press('Tab');await feed.keyboard.press('Tab');await feed.keyboard.press('Enter');
  };
  await toggle();await check(1,16);
  await toggle();await check(2,16);
  await feed.locator('li').first().evaluate(el=>el.remove());
  await check(1,15);
  await feed.locator('#p101 div[lang]').evaluate(el=>el.textContent='新的普通内容');
  await check(0,15);
  await popup.reload();
  await check(0,15);
  await feed.locator('ul').evaluate((ul,html)=>ul.insertAdjacentHTML('beforeend',html),card(201,'再次出现'));
  await check(1,16);
  await popup.evaluate(()=>chrome.storage.local.set({enabled:false}));
  await popup.waitForFunction(()=>document.querySelector('#folded').textContent==='—');
  await popup.evaluate(()=>chrome.storage.local.set({enabled:true}));
  await check(1,16);
  await feed.reload();
  await check(0,16);
  console.log('PASS expand, refold, removed and reused cards, popup reconnect');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>ctx?.close());
