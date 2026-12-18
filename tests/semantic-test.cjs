require('fs').mkdirSync('test-results',{recursive:true});
const {chromium}=require('playwright'), path=require('path'), assert=require('node:assert/strict');
const userDir=require('fs').mkdtempSync(path.resolve('test-results')+'/ui-');
const dir=path.resolve('extension'),sleep=t=>new Promise(r=>setTimeout(r,t));
const x=(name,id,msg)=>`<article data-testid="tweet" id="p${id}"><div data-testid="User-Name"><a href="/${name}">@${name}</a><a href="/${name}/status/${id}"><time> · 1 小时</time></a></div><div data-testid="tweetText">${msg}</div></article>`;
const {queries:q}=require('./test-vectors.json');
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>模拟推文测试</title>
<style>body{margin:auto;width:650px;font:16px/1.55 "Segoe UI","Microsoft YaHei";color:#15312a;padding:15px 0}
header{font-size:14px;padding:10px 19px;color:#617770;border-bottom:1px solid #dce9e3}
article{padding:14px 21px;border-bottom:1px solid #e1e7e4}a{font-size:14px;font-weight:bold;color:#0a524a;text-decoration:none}time{font-weight:400;color:#7e908c;font-size:13px}article div+div{padding-top:5px}</style><body>
<header>净读  /  X 跨语言模拟示例</header>
${x('news',1,q[0])}${x('airport',2,q[1])}${x('city',3,q[2])}${x('factory',4,q[4])}${x('global',5,q[5])}${x('update',6,q[7])}
${x('tech',7,q[8])}${x('laptop',8,q[9])}${x('report',9,q[10])}
</body></html>`;
let ctx;
(async()=>{
 ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',args:['--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1320,height:995}});
 ctx.setDefaultTimeout(15000);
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
 await ui.click('#cross');
 await ui.waitForFunction(()=>document.getElementById('compareStatus').textContent.includes('余弦'));
 console.log(await ui.innerText('#compareStatus'),await ui.innerText('#compareOutput'));
 assert.match(await ui.innerText('#compareOutput'),/折叠 · 语义重复/);
 await ui.screenshot({path:'test-results/semantic.png',fullPage:true});
 const feed=await ctx.newPage();
 await feed.route('**/*',r=>r.fulfill({body:page,contentType:'text/html;charset=utf-8'}));
 await feed.setViewportSize({width:650,height:1100});
 await feed.goto('https://x.com/home');
 const stats=()=>ui.evaluate(async()=>{
   for(const tab of await chrome.tabs.query({})){try{
    const r=await chrome.tabs.sendMessage(tab.id,{type:'stats'});if(r)return r;
   }catch{}}
 });
 const poll=async(fn)=>{for(let i=0;i<55;i++){let s=await stats();if(fn(s))return s;await sleep(120)}throw Error('poll timeout '+JSON.stringify(await stats()));};
 console.log('initial',await poll(s=>s?.cached===9 && s.semantic>=4));
 const ids=async()=>feed.locator('[data-feedsieve-folded]').evaluateAll(e=>e.map(n=>n.id));
 assert.deepEqual(await ids(),['p2','p3','p5','p8']);
 const b=await feed.locator('body>div').first().boundingBox();
 await feed.mouse.click(b.x+b.width-88,b.y+19);
 await feed.locator('body').screenshot({path:'test-results/semantic-feed.png'});
 const apply=async patch=>ui.evaluate(p=>chrome.storage.local.set(p),patch);
 await apply({xEdges:[{from:'',to:'airport',topics:'',reason:'原始来源'}]});
 await poll(s=>s.cached===9 && s.semantic>=4);
 assert.deepEqual(await ids(),['p1','p3','p5','p8']);
 await apply({xMode:'mark'});
 await poll(s=>s.cached===9 && s.semantic>=4);
 assert.deepEqual(await ids(),[]);
 await apply({xMode:'fold',xSemantic:'off'});
 await sleep(550);
 assert.equal((await stats()).cached,0);
 assert.deepEqual(await ids(),[]);
 console.log('PASS ranking, mark only, disable');
 await feed.evaluate(()=>{document.querySelector('#p7').style.marginTop='2300px';});
 await apply({xSemantic:'eco',xEdges:[]});
 console.log('eco',await poll(s=>s.cached===6 && s.semantic===3));
 await ui.bringToFront();
 const cdp=await ctx.newCDPSession(feed);
 const contexts=[];
 cdp.on('Runtime.executionContextCreated',e=>contexts.push(e.context));
 await cdp.send('Runtime.enable');
 const isolated=contexts.find(c=>c.origin.startsWith('chrome-extension://'+id));
 assert(isolated);
 await cdp.send('Runtime.evaluate',{contextId:isolated.id,expression:'Object.defineProperty(document,"hidden",{value:true,configurable:true})'});
 {
 await feed.evaluate(html=>document.body.insertAdjacentHTML('afterbegin',html),x('data',99,q[15]));
 await sleep(650);assert.equal((await stats()).cached,6);
 await cdp.send('Runtime.evaluate',{contextId:isolated.id,expression:'delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))'});
 await poll(s=>s.cached===7);
 console.log('PASS simulated hidden state and resume');
 await feed.evaluate(()=>document.getElementById('p99').remove());
 }
 await feed.bringToFront();
 await feed.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 await poll(s=>s.cached===10);
 await sleep(500);
 assert(!(await ids()).includes('p8'));
 console.log('PASS visible-only, eco threshold');
 await feed.evaluate(()=>history.pushState({},'','/search?q=other'));
 await poll(s=>s.cached<5);
 assert.deepEqual(await ids(),[]);
 assert.deepEqual(errors,[]);
 console.log('PASS reset');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>await ctx?.close());
