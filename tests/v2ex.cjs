const assert=require('node:assert/strict'),{chromium}=require('playwright');
const dir=require('node:path').resolve('extension');
const reply=(n,user,text,thanks='')=>`<div class="cell" id="r_${100+n}"><table><tr>
  <td><div class="avatar"></div></td><td></td><td width="100%">
  <div class="flex-one-row"><strong><a href="/member/${user}">${user}</a></strong>
  <span class="small fade">${thanks}</span><span class="no">${n}</span></div>
  <div class="reply_content">${text}</div></td></tr></table></div>`;
const topic=`<!doctype html><meta charset="utf-8"><style>
  body{background:#eee;color:#344;font:14px/1.6 system-ui}#Main{max-width:680px;margin:auto;background:white;padding:1px 0}
  .cell{padding:10px;border-bottom:1px solid #eee}.avatar{width:36px;height:36px;background:#dae4ed;border-radius:6px}
  td{vertical-align:top}.no{float:right}.small,.no{color:#888}a{color:#466;text-decoration:none}
  .small:not(:empty):before{content:'♥ '}.small{margin-left:8px}.reply_content{margin-top:6px}
  </style><div id="Main"><div class="box">
  ${reply(1,'alice','我整理了慢查询的执行计划，附上对比数据。',3)}
  ${reply(2,'bob','@<a href="/member/alice">alice</a> #1 复测时采用了相同的索引。',8)}
  ${reply(3,'alice','补充测试环境和结果。')}
  ${reply(4,'eve','加我微信，领取报告',99)}
  ${reply(5,'carol','@eve #4 还有其他资料吗？')}
  ${reply(6,'dave','@alice 请问用的什么版本？')}
  ${reply(7,'frank','@alice #2 这个索引能在旧版本上用吗？')}
  ${reply(8,'grace','每轮取中位数，排除首次预热。<br>'.repeat(32)+'<a href="/go/db">数据库</a>',4)}
  </div></div>`;
async function test(){
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  try{
    ctx.setDefaultTimeout(4000);
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    await ui.goto('chrome-extension://'+id+'/options.html#sites');
    const save=patch=>ui.evaluate(p=>chrome.storage.local.set(p),patch);
    await save({language:'zh-CN',xSemantic:'off'});
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.layoutErrors=[];
      addEventListener('error',e=>window.layoutErrors.push(e.message));
    });
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:topic}));
    await p.goto('https://edge.v2ex.com/t/123?p=1');
    await p.waitForSelector('#r_104[data-feedsieve-folded]',{state:'attached'});
    const hot=p.getByRole('navigation',{name:'本页热评'});
    await hot.waitFor();
    assert.deepEqual(await hot.locator('a').evaluateAll(links=>links.map(a=>a.hash)),['#r_102','#r_108','#r_101']);
    const context=p.locator('#r_102 a[href="#r_101"]');
    assert.match(await context.innerText(),/慢查询/);
    assert.equal(await p.locator('.cell a[href^="#r_"]').count(),1,'ignore hidden, ambiguous and mismatched references');
    const body=p.locator('#r_108 .reply_content'),toggle=p.locator('#r_108 button');
    const clipped=()=>body.evaluate(el=>el.scrollHeight>el.clientHeight);
    await p.getByRole('button',{name:'展开长回复'}).waitFor();
    assert(await clipped());
    await p.locator('#Main').screenshot({path:'test-results/v2ex.png'});
    assert.deepEqual(await p.evaluate(()=>window.layoutErrors),[]);
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert(!await clipped());
    await toggle.click();
    assert(await clipped());
    await body.locator('a').focus();
    assert(!await clipped(),'tabbing to a link reveals it');
    await toggle.click();
    await p.setViewportSize({width:360,height:760});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await context.click();
    await p.waitForURL('**#r_101');
    await p.locator('#r_101 [data-fs-v2-target]').waitFor();
    await hot.locator('a[href="#r_108"]').click();
    await p.waitForURL('**#r_108');
    await p.waitForFunction(()=>document.querySelector('#r_108 .reply_content').clientHeight>500);
    await p.locator('#Main .box').evaluate((box,html)=>box.insertAdjacentHTML('beforeend',html),
      reply(9,'harry','@alice #3 新增一轮测试结果。',12));
    await hot.locator('a[href="#r_109"]:first-of-type').waitFor();
    await p.locator('#r_109 a[href="#r_103"]').waitFor();
    await p.locator('#r_109 .reply_content').evaluate(el=>el.textContent='@bob 这是另一个执行计划。');
    await p.locator('#r_109 a[href="#r_102"]').waitFor();
    await save({muted:['相同的索引'],language:'en'});
    await p.getByRole('navigation',{name:'Top replies on this page'}).waitFor();
    await p.locator('#r_109 a[href="#r_102"]').waitFor({state:'detached'});
    assert.equal(await p.locator('nav a[href="#r_102"]').count(),0);
    await p.getByRole('button',{name:'Collapse long reply'}).click();
    assert(await clipped());
    const option=ui.getByRole('switch',{name:'V2EX reading tools'});
    await option.uncheck();
    await p.locator('#Main nav').waitFor({state:'detached'});
    assert.equal(await p.locator('.cell a[href^="#r_"],.cell button').count(),0);
    assert(!await clipped());
    assert(await p.locator('#r_104').isHidden());
    await ui.reload();
    assert(!await option.isChecked());
    await option.check();
    await p.locator('#Main nav').waitFor();
    await save({offSites:['v2ex']});
    await p.locator('#r_104').waitFor();
    assert.equal(await p.locator('#Main nav,.cell button').count(),0);
    assert.deepEqual(await p.evaluate(()=>window.layoutErrors),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS V2EX ranking, context, long replies, deep links, filters and reading switch');
  }finally{await ctx.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1});
