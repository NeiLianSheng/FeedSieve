const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const dir=path.resolve('extension');
fs.mkdirSync('test-results',{recursive:true});
const userDir=fs.mkdtempSync(path.resolve('test-results/lang-'));
let ctx;
const errors=[];
async function launch(){
  ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1200,height:920}});
  ctx.setDefaultTimeout(8000);
  ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
  const extensions=ctx.pages()[0];
  await extensions.goto('chrome://extensions/');
  const id=await extensions.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  return async name=>{
    const page=await ctx.newPage();
    await page.goto('chrome-extension://'+id+'/'+name+'.html');
    await page.waitForSelector('#language');
    return page;
  };
}
const language=(page,lang)=>page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
async function checkEnglish(page){
  const strings=await page.evaluate(()=>{
    const main=document.body.cloneNode(true);
    main.querySelectorAll('script,option[lang]').forEach(el=>el.remove());
    const attrs=[...main.querySelectorAll('[aria-label],[placeholder],[title]')].flatMap(el=>
      [el.getAttribute('aria-label'),el.getAttribute('placeholder'),el.title]);
    return [document.title,main.textContent,...attrs].join(' ');
  });
  assert.doesNotMatch(strings,/\p{Script=Han}/u);
}
(async()=>{
  let open=await launch();
  const options=await open('options');
  const auto=await options.evaluate(()=>/^zh\b/i.test(chrome.i18n.getUILanguage())?'zh-CN':'en');
  assert.equal(await options.inputValue('#language'),'auto');
  await language(options,auto);
  const popup=await open('popup'),discover=await open('discover');
  await discover.waitForSelector('#list article');
  await popup.setViewportSize({width:376,height:600});
  const all=lang=>Promise.all([popup,options,discover].map(page=>language(page,lang)));
  await popup.selectOption('#language','en');
  await all('en');
  await popup.waitForSelector('#rules label');
  for(const page of [popup,options,discover]){
    await checkEnglish(page);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:'test-results/en-'+path.basename(page.url(),'.html')+'.png'});
  }
  await options.click('[href="#increment"]');
  await options.click('#update');
  assert.match(await options.innerText('#compareOutput'),/Numbers changed|Update/);
  await options.click('#cross');
  await options.evaluate(()=>chrome.storage.local.set({igUpdated:Date.now(),agCount:123}));
  await options.waitForFunction(()=>document.querySelector('#compareStatus').textContent.includes('Cosine similarity'));
  assert.match(await options.innerText('#compareOutput'),/Semantic duplicate/);
  await options.screenshot({path:'test-results/en-compare.png',fullPage:true});
  await options.selectOption('#language','zh-CN');
  await all('zh-CN');
  assert.match(await options.innerText('#compareStatus'),/余弦相似度/);
  await options.selectOption('#language','en');
  await all('en');
  assert.match(await options.innerText('#compareOutput'),/Semantic duplicate/);
  await options.fill('#before','我的原文 {0}');
  const feed=await ctx.newPage();
  await feed.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:
    '<html lang="fr"><body><article data-testid="tweet"><div data-testid="tweetText">Repost to win</div></article></body></html>'}));
  await feed.goto('https://x.com/home');
  const notice=feed.locator('article').locator('xpath=preceding-sibling::*[1]');
  await feed.waitForSelector('article[data-feedsieve-folded]',{state:'attached'});
  await feed.waitForSelector('body > div[lang="en"]');
  assert.equal(await notice.getAttribute('lang'),'en');
  await discover.selectOption('#language','zh-CN');
  await all('zh-CN');
  await feed.waitForSelector('body > div[lang="zh-CN"]');
  assert.equal(await feed.getAttribute('html','lang'),'fr');
  assert.equal(await options.inputValue('#before'),'我的原文 {0}');
  assert.match(await options.innerText('#increment h1'),/内容增量/);
  await options.selectOption('#language','auto');
  await all(auto);
  const override=auto==='en'?'zh-CN':'en';
  await popup.selectOption('#language',override);
  await all(override);
  await ctx.close();
  open=await launch();
  const again=await open('options');
  await language(again,override);
  assert.equal(await again.inputValue('#language'),override);
  assert.deepEqual(errors,[]);
  console.log('PASS browser default, three live selectors, English UI and model, host language isolation, edits and restart');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>ctx?.close());
