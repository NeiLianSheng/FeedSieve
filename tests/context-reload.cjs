// Reload in a disposable profile while a feed tab still has a pending profile write.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const dir=require('node:path').resolve('extension');
const fs=require('node:fs'),path=require('node:path');
const card=id=>`<article data-testid="tweet"><div data-testid="User-Name">
  <a href="/db_journal">@db_journal</a><a href="/db_journal/status/${id}">time</a>
  </div><div data-testid="tweetText">Database benchmarks and logs for fixture ${id}</div></article>`;
const folded='[data-feedsieve-folded]';
async function test(){
  fs.mkdirSync('test-results',{recursive:true});
  const profile=fs.mkdtempSync(path.resolve('test-results')+'/reload-');
  const launch=()=>chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  const openFeed=async ctx=>{
    const p=await ctx.newPage();
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body>'+card(11)}));
    await p.goto('https://x.com/db_journal/status/10');
    await p.waitForSelector(folded,{state:'attached',timeout:5000});
    return p;
  };
  let ctx=await launch();
  try{
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    await ui.goto('chrome-extension://'+id+'/options.html');
    await ui.evaluate(()=>chrome.storage.local.set({muted:['fixture'],profilesEnabled:true,xSemantic:'off'}));
    const p=await openFeed(ctx),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.waitForTimeout(1700);
    const retired=ui.waitForEvent('close',{timeout:5000});
    await ui.evaluate(()=>chrome.runtime.reload());
    await retired;
    await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await p.locator('body').evaluate((body,html)=>body.insertAdjacentHTML('beforeend',html),card(12));
    await p.waitForTimeout(450);
    assert.deepEqual(errors,[]);
    assert.equal(await p.locator(folded).count(),0,'retired script must restore cards and stop filtering');
    assert.equal(await p.locator('body > div').count(),0,'no stale notices');
    // Headless Chromium can leave command-line extensions unloaded until restart.
    await ctx.close();
    ctx=await launch();
    const fresh=await openFeed(ctx);
    assert.equal(await fresh.locator(folded).count(),1,'fresh script must use the saved filter');
    console.log('PASS extension reload, stale DOM cleanup and fresh filtering');
  }finally{
    await ctx.close();
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
}
test().catch(e=>{console.error(e);process.exitCode=1});
