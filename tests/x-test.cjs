require('fs').mkdirSync('test-results',{recursive:true});
const {chromium}=require('playwright'), path=require('path'), assert=require('node:assert/strict');
const userDir=require('fs').mkdtempSync(path.resolve('test-results')+'/ui-');
const dir=path.resolve('extension');
const sleep=t=>new Promise(r=>setTimeout(r,t));
const x=(name,id,msg)=>`<article data-testid="tweet" id="p${id}"><div data-testid="User-Name"><a href="/${name}">@${name}</a><a href="/${name}/status/${id}"><time> · 1 小时</time></a></div><div data-testid="tweetText">${msg}</div></article>`;
const base='星云数据库发布了新版索引引擎，查询延迟降低 30%。';
const echo='快讯：星云数据库正式推出了新版索引引擎，查询延迟下降了 30%。转发周知';
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>模拟推文测试</title>
<style>body{margin:0 auto;width:650px;font:16px/1.5 "Segoe UI","Microsoft YaHei";color:#15312a;padding:15px 0}
header{font-size:14px;padding:10px 19px;color:#617770;border-bottom:1px solid #dce9e3}
article{padding:14px 21px;border-bottom:1px solid #e1e7e4}a{font-size:14px;font-weight:bold;color:#0a524a;text-decoration:none}time{font-weight:400;color:#7e908c;font-size:13px}article div+div{padding-top:5px}</style><body>
<header>净读  /  X 信息流模拟示例</header>
${x('reader',1,base)}${x('chen',2,echo)}${x('testlab',3,base+'更新：第二次实测降低了 38%。')}${x('lin',4,base+'我不同意，这个测试没有控制缓存。')}${x('sources',5,base+' <a href="https://example.org/paper">原始报告</a>')}</body></html>`;
let ctx;
(async()=>{
 ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',args:['--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1280,height:980}});
 ctx.setDefaultTimeout(5000);
 const ext=ctx.pages()[0];
 await ext.goto('chrome://extensions/');
 const id=await ext.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
 const root='chrome-extension://'+id+'/';
 const errors=[];
 ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
 const ui=await ctx.newPage();
 await ui.goto(root+'options.html#increment');
 await ui.selectOption('#language','zh-CN');
 await ui.waitForSelector('html[lang="zh-CN"]:not(.initializing)');
 await ui.waitForSelector('#increment h1');
 const feed=await ctx.newPage();
 await feed.route('**/*',r=>r.fulfill({body:page,contentType:'text/html;charset=utf-8'}));
 await feed.goto('https://x.com/home');
 const hidden=async id=>feed.locator('#p'+id).waitFor({state:'hidden'});
 const visible=async id=>feed.locator('#p'+id).waitFor({state:'visible'});
 await hidden(2);await visible(1);
 assert.equal(await feed.locator('[data-feedsieve-folded]').count(),1);
 console.log('PASS collapse echo, retain source, update, dissent');
 await ui.bringToFront();
 for(const [to,why] of [['alice','经常附上原始数据'],['bob','维护开源数据库'],['chen','持续公开测试方法']]){
   await ui.fill('#to',to);
   await ui.fill('#scope','数据库');
   await ui.fill('#why',why);
   await ui.click('#edge button');
   await ui.waitForFunction(name=>document.querySelector('#from').value==='@'+name,to);
 }
 await ui.click('#update');
 await ui.waitForSelector('#toast',{state:'hidden'});
 await ui.evaluate(()=>scrollTo(0,0));
 await ui.screenshot({path:'test-results/increment.png',fullPage:true});
 assert.match(await ui.innerText('#compareOutput'),/我 → @alice → @bob → @chen/);
 await feed.bringToFront();
 await hidden(1);await visible(2);
 console.log('PASS three hops, later stronger source wins');
 const why=async i=>{
   const b=await feed.locator('body>div').nth(i).boundingBox();
   await feed.mouse.click(b.x+b.width-(i===0?88:47),b.y+19);
 };
 await why(0);
 await why(2);
 await feed.setViewportSize({width:650,height:940});
 await feed.locator('body').screenshot({path:'test-results/feed.png'});
 const first=await feed.locator('body>div').first().boundingBox();
 assert(first.height>60);
 await feed.mouse.click(first.x+first.width-29,first.y+19);
 await visible(1);
 await feed.mouse.click(first.x+first.width-36,first.y+19);
 await hidden(1);
 console.log('PASS expand, compare, collapse');
 const mode=async mode=>{
   await ui.locator('[data-mode='+mode+']').click();
   await ui.waitForFunction(m=>document.querySelector('[aria-pressed=true]').dataset.mode===m,mode);
   await feed.bringToFront();
   await sleep(350);
 };
 await mode('mark'); await visible(1);await visible(2);
 await mode('off');assert.equal(await feed.locator('body>div').count(),1);
 await mode('fold');await hidden(1);
 await ui.click('#chainSwitch input');await hidden(2);
 await ui.click('#chainSwitch input');await hidden(1);
 console.log('PASS three modes and trust toggle');
 const stats=()=>ui.evaluate(async()=>{
    const tabs=await chrome.tabs.query({});
    for(const t of tabs){try{const res=await chrome.tabs.sendMessage(t.id,{type:'stats'}); if(res)return res;}catch{}}
 });
 const s=await stats();console.log(s);
 assert.equal(s.repeats,1);assert.equal(s.changes,3);assert.equal(s.paths,1);
 await feed.bringToFront();
 await feed.evaluate(()=>{document.querySelector('#p1').remove();document.querySelector('#p2').remove();});
 await sleep(350);
 await feed.evaluate(html=>document.body.insertAdjacentHTML('beforeend',html),x('anonymous',6,echo));
 await hidden(6);
 await feed.evaluate(()=>history.pushState({},'','/search?q=database'));
 await visible(6);
 console.log('PASS virtual timeline memory and SPA reset');
 await feed.evaluate(html=>document.body.insertAdjacentHTML('beforeend',html),x('other',7,base));
 await hidden(7);
 await feed.evaluate(()=>document.querySelector('#p7').insertAdjacentHTML('beforeend','<div data-testid="tweetPhoto">photo</div>'));
 await visible(7);
 await feed.evaluate(()=>document.querySelector('#p7 [data-testid=tweetPhoto]').remove());
 await hidden(7);
 await feed.evaluate(()=>history.pushState({},'','/other/status/7'));
 await visible(7);
 console.log('PASS media, detail protection');
 await ui.bringToFront();
 await ui.click('a[href="#trust"]');
 const file={format:'FeedSieve/1',opinions:[{site:'x',author:'testlab',topics:'数据库',vote:'keep',date:Date.now(),reason:'实测'}]};
 await ui.setInputFiles('#file',{name:'peer.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await ui.fill('#source','推荐人');
 await ui.click('#accept .action');
 await ui.click('#peers .toggle');
 await ui.click('#peers summary');
 await ui.fill('.linkForm input','@alice');
 await ui.click('.linkForm button');
 await feed.bringToFront();await sleep(550);
 assert.equal((await stats()).paths,1);
 console.log('PASS external named source association');
 assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>await ctx?.close());
