const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const waitExtension=require('./wait-extension.cjs');
const dir=path.resolve('extension');
fs.mkdirSync('test-results',{recursive:true});
const profile=fs.mkdtempSync(path.resolve('test-results','sites-'));
let ctx;
(async()=>{
  ctx=await chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  ctx.setDefaultTimeout(6000);
  const ui=ctx.pages()[0];
  await ui.goto('chrome://extensions/');
  const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
  const base='chrome-extension://'+id+'/';
  await ui.goto(base+'options.html#sites');
  await ui.waitForSelector('#networks input');
  await ui.selectOption('#language','en');
  await ui.waitForSelector('#agSwitch input:checked');
  await ui.click('#agSwitch input');
  await waitExtension(ui,async()=>!(await chrome.alarms.get('adguard-base')));
  const rules=await ui.evaluate(()=>FeedSieveAds.compile('##.test-ad\n###promo_ad\n##+js(fake)\n##main\n##.a:has(img)',
    'example.org##.partner-ad\nexample.org#@#.test-ad\nexample.net##.not-mine\nexample.org#%#scriptlet'));
  assert.equal(rules.agCount,5);
  await ui.evaluate(data=>chrome.storage.local.set({...data,offSites:[],ad:true}),rules);
  const page=await ctx.newPage();
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main><div class="test-ad">generic</div>'+
    '<div class="partner-ad">host</div><div class="not-mine">other</div><form><div class="partner-ad">form</div></form>'+
    '<nav><div id="promo_ad">nav</div></nav><div id="late">later</div></main>'}));
  await page.goto('https://news.example.org/');
  await page.locator('main > .partner-ad').waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-feedsieve-folded]').count(),1);
  await page.locator('#late').evaluate(el=>el.className='partner-ad');
  await page.locator('#late').waitFor({state:'hidden'});
  await page.locator('#late').evaluate(el=>el.className='');
  await page.locator('#late').waitFor({state:'visible'});
  await page.goto('https://news.example.com/');
  await page.locator('main > .test-ad').waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-feedsieve-folded]').count(),1);
  await page.locator('main').evaluate(el=>el.innerHTML='<div class="test-ad">unit</div>'.repeat(250));
  await page.waitForFunction(()=>document.querySelectorAll('.test-ad[data-feedsieve-folded]').length===250);
  await page.locator('main').evaluate(el=>el.innerHTML='<div class="test-ad" id="fresh">replacement</div>');
  await page.locator('#fresh[data-feedsieve-folded]').waitFor({state:'attached'});
  await page.goto('https://x.com/home');
  await page.locator('main > .test-ad').waitFor({state:'hidden'});
  await ui.evaluate(()=>chrome.storage.local.set({ad:false}));
  await page.locator('main > .test-ad').waitFor({state:'visible'});
  await ui.evaluate(()=>chrome.storage.local.set({ad:true}));
  await page.locator('main > .test-ad').waitFor({state:'hidden'});
  console.log('PASS generic and domain-specific ad filters, exceptions, protected elements, live mutations and X');
  await ui.evaluate(()=>chrome.storage.local.set({igLabels:['Gesponsert'],igUpdated:Date.now(),instagramRules:[{kind:'keyword',value:'test-label'}]}));
  const ig=await ctx.newPage();
  const suggestions=Array.from({length:5},(_,i)=>'<div><a href="/person'+i+'/"><img width="44"></a>'+
    '<img width="14"><img width="14"></div>').join('');
  await ig.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main><article><header><span>Gesponsert</span></header><img></article><div>'+suggestions+'</div></main>'}));
  await ig.goto('https://www.instagram.com/');
  await ig.locator('article[data-feedsieve-folded]').waitFor({state:'attached'});
  const counts=()=>ui.evaluate(async()=>chrome.tabs.sendMessage((await chrome.tabs.query({active:true,currentWindow:true}))[0].id,{type:'stats'}));
  const before=await counts();
  assert.deepEqual([before.folded,before.total],[1,1]);
  ui.once('dialog',d=>d.accept());
  await ui.click('#agRemove');
  await ui.waitForSelector('#agRestore');
  await page.locator('main > .test-ad').waitFor({state:'visible'});
  await page.close();
  await ig.locator('article').waitFor({state:'visible'});
  const after=await counts();
  assert.deepEqual([after.folded,after.total],[0,1]);
  await ui.reload();await ui.waitForSelector('#agRestore');
  assert.deepEqual(await ui.evaluate(()=>chrome.storage.local.get(['igLabels','instagramRules','igAuto'])),
    {igLabels:[],instagramRules:[{kind:'keyword',value:'test-label'}],igAuto:false});
  assert.ok(!await ui.evaluate(()=>chrome.alarms.get('adguard-base')));
  await ig.close();
  console.log('PASS AdGuard default, pause, cached filter, removal, personal rules and persistence');
  const youtube=await ctx.newPage();
  const markup='<main><ytd-rich-grid-renderer><ytd-rich-item-renderer id="paid">'+
    '<ytd-ad-slot-renderer><ytd-in-feed-ad-layout-renderer>Product</ytd-in-feed-ad-layout-renderer></ytd-ad-slot-renderer>'+
    '</ytd-rich-item-renderer><ytd-rich-item-renderer id="video">Sponsored 广告</ytd-rich-item-renderer></ytd-rich-grid-renderer>'+
    '<ytd-search id="search"></ytd-search><div id="movie_player"><ytd-ad-slot-renderer>Player</ytd-ad-slot-renderer></div></main>';
  await youtube.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:markup}));
  await youtube.goto('https://www.youtube.com/');
  const folded=selector=>youtube.locator(selector+'[data-feedsieve-folded]').waitFor({state:'attached'});
  await folded('#paid');
  assert.equal(await youtube.locator('[data-feedsieve-folded]').count(),1);
  await youtube.locator('#paid').evaluate(el=>el.insertAdjacentHTML('beforeend','<yt-lockup-view-model>Related video</yt-lockup-view-model>'));
  await folded('#paid > ytd-ad-slot-renderer');
  assert.ok(await youtube.isVisible('yt-lockup-view-model'));
  await youtube.evaluate(()=>{
    document.querySelector('#paid').textContent='Ordinary video';
    document.querySelector('#search').innerHTML='<ytd-ad-slot-renderer>New ad</ytd-ad-slot-renderer>';
  });
  await folded('#search > ytd-ad-slot-renderer');
  assert.ok(await youtube.isVisible('#paid'));
  const rulesActive=on=>waitExtension(ui,async on=>
    (await chrome.declarativeNetRequest.getDynamicRules()).length===(on?1:0),on);
  const matches=(initiator,url='https://googleads.g.doubleclick.net/pagead/ads',type='xmlhttprequest')=>
    ui.evaluate(async request=>(await chrome.declarativeNetRequest.testMatchOutcome(request)).matchedRules.length,{initiator,url,type});
  const yt='https://www.youtube.com';
  await rulesActive(false);
  await ui.getByRole('switch',{name:'Block third-party ad requests'}).check();
  await rulesActive(true);
  assert.equal(await matches(yt),1);
  assert.equal(await matches('https://news.example.org'),0);
  assert.equal(await matches(yt,'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js','script'),1);
  assert.equal(await matches(yt,'https://googleads.g.doubleclick.net/watch','main_frame'),0);
  assert.equal(await matches(yt,'https://googleads.g.doubleclick.net/video','media'),0);
  assert.equal(await matches(yt,'https://doubleclick.net.example.org/news'),0);
  assert.equal(await matches(yt,'https://www.youtube.com/youtubei/v1/player'),0);
  assert.equal(await matches('https://x.com'),1);
  await ui.evaluate(()=>chrome.storage.local.set({offSites:['x'],customSites:[
    {host:'www.youtube.com',enabled:false,words:[]},{host:'news.example.org',enabled:true,words:[]}]}));
  await youtube.locator('#search > ytd-ad-slot-renderer').waitFor({state:'visible'});
  await waitExtension(ui,async()=>{
    const [rule]=await chrome.declarativeNetRequest.getDynamicRules();
    return rule?.condition.initiatorDomains.includes('news.example.org');
  });
  assert.equal(await matches('https://x.com'),0);
  assert.equal(await matches(yt),0);
  assert.equal(await matches('https://news.example.org'),1);
  assert.equal(await matches('https://www.reddit.com'),1);
  await ui.evaluate(()=>chrome.storage.local.set({customSites:[],offSites:[],ad:false}));
  await rulesActive(false);
  await ui.evaluate(()=>chrome.storage.local.set({ad:true}));
  await rulesActive(true);
  await folded('#search > ytd-ad-slot-renderer');
  await ui.evaluate(()=>chrome.storage.local.set({enabled:false}));
  await rulesActive(false);
  await youtube.locator('#search > ytd-ad-slot-renderer').waitFor({state:'visible'});
  await ui.evaluate(()=>chrome.storage.local.set({enabled:true}));
  await rulesActive(true);
  await ui.getByRole('switch',{name:'Block third-party ad requests'}).uncheck();
  await rulesActive(false);
  await youtube.close();
  console.log('PASS YouTube sponsored cards, recycled items, network rules, exceptions and pause');
  await ui.evaluate(()=>chrome.storage.local.set({offSites:['web']}));
  const popup=await ctx.newPage(), feed=await ctx.newPage();
  await feed.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',
    body:'<!doctype html><main><article id="hit">Promotion code</article><article id="safe">Keep this</article><form><p id="secret">Promotion code</p></form></main>'}));
  await feed.goto('https://forum.example/a');
  await popup.goto(base+'popup.html');
  const check=async folded=>{
    await feed.locator('#hit').waitFor({state:folded?'hidden':'visible'});
    assert.ok(await feed.isVisible('#safe') && await feed.isVisible('#secret'));
    await popup.waitForFunction(f=>document.querySelector('#folded').textContent===f,folded?'1':'—');
  };
  await check(false);
  await ui.click('#addSite');
  const submit=async value=>{await ui.fill('#siteAddress',value);await ui.click('#saveSite');};
  for(const invalid of ['file:///secrets','https://me:pass@example.com','*.example','https://www.instagram.com/','substack.com']){
    await submit(invalid);
    assert.ok(await ui.innerText('#siteError'));
  }
  await ui.fill('#siteName','Forum');
  await ui.fill('#siteWords','PROMOTION\nPromotion');
  await submit('https://FORUM.example/news?private=1#something');
  await check(true);
  const sites=()=>ui.evaluate(async()=>(await chrome.storage.local.get('customSites')).customSites);
  assert.deepEqual(await sites(),[{name:'Forum',host:'forum.example',enabled:true,words:['promotion']}]);
  await ui.reload();
  await ui.waitForSelector('#customSites .row');
  await ui.selectOption('#testNetwork','web:forum.example');
  await ui.fill('#testText','Promotion code');
  assert.match(await ui.innerText('#result'),/promotion/);
  await ui.click('#addSite');await submit('forum.example');
  assert.match(await ui.innerText('#siteError'),/already exists/);
  await ui.click('#cancelSite');
  await ui.click('#customSites input');await check(false);
  await ui.click('#customSites input');await check(true);
  await ui.click('#power input');await check(false);
  await ui.click('#power input');await check(true);
  await ui.click('#customSites button:not(.remove)');
  await ui.fill('#siteName','New forum');await ui.fill('#siteWords','code');
  await submit('second.example');
  await check(false);
  await feed.goto('https://second.example/new');await check(true);
  await ui.selectOption('#language','zh-CN');
  await ui.getByText('添加网站',{exact:true}).waitFor();
  await ui.screenshot({path:'test-results/custom-sites.png'});
  ui.once('dialog',d=>d.dismiss());
  await ui.click('#customSites .remove');assert.equal((await sites()).length,1);
  ui.once('dialog',d=>d.accept());
  await ui.click('#customSites .remove');await check(false);
  assert.deepEqual(await sites(),[]);
  assert.equal(await ui.locator('#ruleSite option[value="web:second.example"]').count(),0);
  console.log('PASS custom site validation, dedupe, scoped keywords, popup, live toggles, hostname change, delete and fallback');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>ctx?.close());
