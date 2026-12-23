// Structural fixtures only. No logged-in data, live requests or persistent profiles.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const dir=path.resolve('extension');
const layouts={
  'www.zhihu.com':`
    <div class="TopstoryItem TopstoryItem--advertCard"><div class="Pc-feedAd-container">广告</div></div>
    <div class="TopstoryItem TopstoryItem--advertCard"><div class="Pc-feedAd-new">广告</div></div>
    <div class="TopstoryItem"><h2 class="ContentItem-title">关于广告的讨论</h2></div>`,
  'tieba.baidu.com':`
    <div class="frs-feed-list"><div class="feed-list-container">
      <div class="thread-card"><div class="thread-card-wrapper">
        <a class="thread-content-link" href="/p/42"><span class="head-name">sample</span>
        <div class="thread-title">浏览器提问</div><div class="thread-content">扫码进群</div></a>
        <a class="action-link-bg" href="/p/42">回复</a></div></div>
      <div class="thread-card">推荐模块</div>
      <div class="feed-ad-container frs"><div class="ad-card">
        <div class="ad-info">广告</div><div class="ad-description">Sponsored unit</div>
      </div></div>
      <div class="feed-ad-container frs"></div>
    </div></div>`,
  'substack.com':`
    <div class="surface-test isHidden-test" inert id="cachedHome">
      <div role="article"><a href="/@older/note/c-102">time</a>
        <div class="FeedProseMirror">扫码进群</div></div>
    </div>
    <main>
      <div role="article"><a class="postAttachment-v" href="https://fixture.substack.com/p/alpha?foo=1">
        <div class="previewCardContent-x"><div class="weight-semibold-x clamp-a">Performance results</div>
        <div class="weight-regular-z clamp-a">A new benchmark of storage latency</div></div></a></div>
      <div role="article"><a class="postAttachment-v" href="https://fixture.substack.com/p/video">
        <video></video><div>扫码进群</div><div class="weight-medium-x clamp-b">Video on testing</div></a></div>
      <div role="article" id="note"><a href="/@writer/note/c-42">time</a>
        <div class="ProseMirror FeedProseMirror"><p>评论领资料</p></div>
        <a class="postAttachment-v" href="https://other.substack.com/p/ignored">quoted</a></div>
      <div role="article"><a href="/@reader/note/c-43">time</a>
        <div class="ProseMirror FeedProseMirror"><p>Original writing on design</p></div>
        <a class="postAttachment-x" href="https://other.substack.com/p/quoted">扫码进群</a></div>
      <div role="article"><a href="/@writer">Suggested authors</a></div>
      <div contenteditable="true"><div role="article"><a href="/@writer/note/c-44">time</a>
        <div class="FeedProseMirror">扫码进群</div></div></div>
    </main>`
};
let ctx;
(async()=>{
  ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  const ui=ctx.pages()[0];
  await ui.goto('chrome://extensions/');
  const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  await ui.goto('chrome-extension://'+id+'/options.html');
  await ui.evaluate(()=>chrome.storage.local.set({profilesEnabled:false,xSemantic:'off'}));
  const p=await ctx.newPage();
  await p.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',
    body:'<!doctype html><body>'+layouts[new URL(r.request().url()).hostname]}));
  const msg=type=>ui.evaluate(async type=>{
    const [t]=await chrome.tabs.query({active:true,currentWindow:true});
    return chrome.tabs.sendMessage(t.id,{type});
  },type);
  const check=async (site,total,folded)=>{
    const stats=await msg('stats');
    const observed=[stats.key,stats.total,stats.folded,await p.locator('[data-feedsieve-folded]').count()];
    console.log('layout',...observed);
    assert.deepEqual(observed,[site,total,folded,folded]);
  };
  const go=async url=>{await p.goto('https://'+url);await p.bringToFront();await p.waitForSelector('[data-feedsieve-folded]',{state:'attached',timeout:3000})};
  await go('www.zhihu.com/');
  await check('zhihu',3,2);
  await go('tieba.baidu.com/f?kw=chrome');
  await check('tieba',2,2);
  assert.deepEqual((await msg('authors')).names,['sample']);
  await p.locator('.thread-content').evaluate(el=>el.textContent='普通问题');
  await p.locator('.thread-card').first().waitFor({state:'visible',timeout:3000});
  await check('tieba',2,1);
  await p.locator('.ad-info').evaluate(el=>el.textContent='关于广告的讨论');
  await p.waitForSelector('[data-feedsieve-folded]',{state:'detached',timeout:3000});
  await check('tieba',2,0);
  await go('substack.com/home');
  await check('substack',4,1);
  assert.equal(await p.locator('#note').isVisible(),false);
  const {samples}=await msg('recommendations');
  assert.equal(samples.length,4);
  assert.equal(samples[0].href,'https://fixture.substack.com/p/alpha');
  assert.equal(samples[0].text,'Performance results A new benchmark of storage latency');
  assert.equal(samples[1].text,'Video on testing');
  assert.equal(samples[3].text,'Original writing on design');
  assert.equal(samples[3].source,'substack:@reader');
  const oldCard=p.locator('#cachedHome [data-feedsieve-folded]');
  await p.locator('#cachedHome').evaluate(el=>el.removeAttribute('inert'));
  await oldCard.waitFor({state:'attached',timeout:3000});
  await check('substack',5,2);
  await p.locator('#cachedHome').evaluate(el=>el.setAttribute('inert',''));
  await oldCard.waitFor({state:'detached',timeout:3000});
  await check('substack',4,1);
  console.log('PASS Substack cached route excluded and reactivated');
  // All three sites lost their body classes. The URL and structure still agree.
  for(const [site,host,href] of [['x','x.com','/writer/status/'],['instagram','www.instagram.com','/p/'],
                               ['substack','substack.com','/@writer/note/c-']]){
    const card=(id,body)=>'<article class="unknown-'+id+'"><a href="'+href+id+'"><time>now</time></a>'+
      '<section><p>'+body+'</p></section></article>';
    layouts[host]='<main>'+card(100,'扫码进群领取今天最新的优惠活动资料')+
      card(101,'数据库优化实践和性能测试结果说明')+
      card(102,'扫码进群领取今天最新的优惠活动资料</p><p>还有一段无法确定位置的帖子正文')+
      '<aside>'+card(103,'扫码进群领取今天最新的优惠活动资料')+'</aside></main>';
    await go(host+'/');
    const folded=p.locator('article[data-feedsieve-folded]');
    assert.equal(await folded.count(),1);
    assert.equal(await folded.getAttribute('class'),'unknown-100');
    await p.locator('.unknown-101').evaluate(el=>el.remove());
    await folded.waitFor({state:'detached',timeout:3000});
    await p.locator('.unknown-102 p').last().evaluate(el=>el.remove());
    await p.waitForFunction(()=>document.querySelectorAll('article[data-feedsieve-folded]').length===2,null,{timeout:3000});
    await check(site,2,2);
    console.log('PASS structural fallback, ambiguous text and peer removal',site);
  }
  // Instagram measures mounted articles by index, with padding for unmounted posts.
  layouts['www.instagram.com']='<main><div id="window" style="display:flex;flex-direction:column;padding-top:0;padding-bottom:14800px">'+
    '<article><h1>Normal post</h1></article>'+
    '<article id="paid"><header><span>Sponsored</span></header><video></video></article>'+
    '<article><h1>Sponsored research results</h1></article></div></main>';
  await go('www.instagram.com/');
  await check('instagram',3,1);
  const slots=()=>p.locator('#window').evaluate(list=>Array.from(list.children,
    el=>[el.tagName,el.getBoundingClientRect().height>0]));
  const expected=Array.from({length:3},()=>['ARTICLE',true]);
  assert.deepEqual(await slots(),expected);
  assert.equal(await p.locator('#paid video').isVisible(),false);
  assert.equal(await p.locator('article:last-child h1').isVisible(),true);
  // Tab through the closed shadow root to open the original, then fold it again.
  await p.locator('#paid').evaluate(el=>{el.tabIndex=-1;el.focus()});
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await p.locator('#paid video').waitFor({state:'visible',timeout:3000});
  await p.keyboard.press('Enter');
  await p.locator('#paid video').waitFor({state:'hidden',timeout:3000});
  assert.deepEqual(await slots(),expected);
  await p.locator('#window').evaluate(list=>{
    list.style.paddingTop='600px';
    list.firstElementChild.remove();
    list.insertAdjacentHTML('beforeend','<article><h1>Newly loaded post</h1></article>');
    list.firstElementChild.innerHTML='<h1>Recycled slot</h1>';
  });
  await p.waitForSelector('[data-feedsieve-folded]',{state:'detached',timeout:3000});
  assert.deepEqual(await slots(),expected);
  assert.equal(await p.locator('#paid').evaluate(el=>el.childElementCount),1);
  await check('instagram',3,0);
  console.log('PASS Instagram virtual feed measurement, expand, refold and slot reuse');
  console.log('PASS current layouts, virtual card reuse, counts, note attribution and video controls');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>await ctx?.close());
