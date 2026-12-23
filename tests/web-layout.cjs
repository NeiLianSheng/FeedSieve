const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const dir=path.resolve('extension');
fs.mkdirSync('test-results',{recursive:true});
const profile=fs.mkdtempSync(path.resolve('test-results','layout-'));
const row=(n,copy)=>`<div id="story${n}"><a href="/post/${n}">Title ${n}</a><div>${copy}</div></div>`;
const html=`<!doctype html><main><div id="first">promotion</div><section id="lateRole"><b>promotion</b></section>
<article id="partial"><div>promotion</div><div class="summary">safe summary</div></article>
<article id="safe">ordinary<button>promotion</button><i hidden>promotion</i></article>
<article id="keep">keep promotion</article>
<article id="thread"><p>Normal post</p><div class="comments"><div id="reply">promotion</div></div></article>
<article id="boundary"><div>pro</div><div>motion</div></article>
<div id="mainRole" role="main">promotion</div>
<div id="feedRole" role="feed">promotion</div>
<div id="listRole" role="list">promotion</div>
<section id="transplant"><article id="moving">promotion</article></section>
<article id="quoted"><p>Original kept intact</p><blockquote id="quote">promotion</blockquote></article>
<article id="inlineHidden">visible text<span style="display: none">promotion</span></article>
<article id="styleChange">normal<span style="visibility:hidden">promotion</span></article>
<div class="card" id="collection"><h2><a href="/1">promotion</a></h2><h2><a href="/2">regular</a></h2></div>
<section id="hydrate"><b>promotion</b></section>
<iframe id="isolated" sandbox srcdoc="<article>promotion</article>"></iframe>
<nav><article>promotion</article></nav><form><div>promotion</div></form>
<div contenteditable="true"><p>promotion</p></div>
<div id="stories">${row(1,'promotion')+row(2,'ordinary')+row(3,'other')}</div>
<section id="unknown"><em>promotion</em></section>
<section>${[1,2,3].map(i=>`<div id="plain${i}"><span>Author ${i}</span><div>Headline</div><div>${i===2?'promotion today':'ordinary article'}</div></div>`).join('')}</section>
<div id="widget"></div><iframe srcdoc="<article>promotion</article>"></iframe>
<section id="pick"><section id="one"><div><b>one</b></div><div><em>promotion</em></div></section><section id="two"><div><b>two</b></div><div><em>safe</em></div></section></section>
<section>${['promotion','normal'].map(word=>`<section><div><a href="/x">${word}</a></div><div><a class="directory" href="/y">news</a></div></section>`).join('')}</section>
<form>${'<div>promotion</div>'.repeat(600)}</form>
</main><script>document.querySelector('#widget').attachShadow({mode:'open'}).innerHTML='<article id="inside">promotion</article>'</script>`;
(async()=>{
  const ctx=await chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  try{
    ctx.setDefaultTimeout(4500);
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    const base='chrome-extension://'+id+'/';
    await ui.goto(base+'options.html');
    await ui.evaluate(()=>chrome.storage.local.set({language:'en',kept:['keep'],ad:false,xSemantic:'off',
      customSites:[{host:'forum.example',words:['promotion'],enabled:true}]}));
    const p=await ctx.newPage();
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}));
    await p.goto('https://forum.example/');
    const folded=sel=>p.locator(sel+'[data-feedsieve-folded]').waitFor({state:'attached'});
    const visible=sel=>p.locator(sel).waitFor({state:'visible'});
    const failures=[];
    const check=(condition,message)=>{if(!condition)failures.push(message);};
    await folded('#first');
    await ui.waitForFunction(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      const {web}=await chrome.tabs.sendMessage(tab.id,{type:'stats'});
      return !web.scanning;
    });
    const visitsAtLoad=await ui.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      return (await chrome.tabs.sendMessage(tab.id,{type:'stats'})).web.visited;
    });
    check(visitsAtLoad<200,'walked protected form descendants on load: '+visitsAtLoad);
    await p.locator('main').evaluate(el=>el.insertAdjacentHTML('beforeend','<div id="late">promotion</div>'));
    await folded('#late');
    await p.locator('#lateRole').evaluate(el=>el.setAttribute('role','article'));
    await folded('#lateRole');
    await folded('#partial');
    await folded('#story1');
    await folded('#plain2');
    await visible('#plain1');
    await folded('#unknown em');
    await folded('#inside');
    assert.equal(await p.locator('#safe,#keep,#story2,#story3,nav article,form:first-of-type div,[contenteditable] p').filter({visible:true}).count(),7);
    await folded('#reply');
    await visible('#thread');
    await visible('#boundary');
    check(await p.locator('#mainRole,#feedRole,#listRole').filter({visible:true}).count()===3,
      'a leaf fallback hid a protected page or list root');
    await folded('#moving');
    await p.evaluate(()=>{
      const closed=document.querySelector('#transplant').attachShadow({mode:'closed'});
      window.movedPost=closed.appendChild(document.querySelector('#moving'));
      document.querySelector('#first').textContent='ordinary';
    });
    await visible('#first');
    check(await p.evaluate(()=>!window.movedPost.hasAttribute('data-feedsieve-folded')),
      'a post moved outside the observed DOM retained its fold');
    check(await p.isVisible('#quoted') && !await p.isVisible('#quote'),'quote must not hide original');
    check(await p.isVisible('#inlineHidden') && await p.isVisible('#styleChange'),'not rendered text folded a visible article');
    check(await p.isVisible('#collection h2:last-child'),'one headline hid its neighbours');
    await p.locator('#styleChange span').evaluate(el=>el.style.visibility='visible');
    await folded('#styleChange');
    await p.locator('#hydrate').evaluate(el=>el.className='card');
    await folded('#hydrate');
    const frame=p.frameLocator('iframe:not([sandbox])').locator('article');
    assert.ok(await frame.isVisible());
    await p.locator('#story1 div').evaluate(el=>el.firstChild.data='ordinary');
    await visible('#story1');
    // Reducing the peer count breaks the group. The matching leaf must then
    // take ownership and release it again when the group is restored.
    await p.locator('#story2 div').evaluate(el=>el.textContent='promotion');
    await folded('#story2');
    await p.locator('#story3').evaluate(el=>el.remove());
    await folded('#story2 div');
    await visible('#story2');
    await p.locator('#stories').evaluate((el,markup)=>el.insertAdjacentHTML('beforeend',markup),row(3,'other'));
    await folded('#story2');
    await p.locator('#story2 div[data-feedsieve-folded]').waitFor({state:'detached'});
    await p.locator('#story2 div').evaluate(el=>el.textContent='ordinary');
    await visible('#story2');
    await p.locator('#widget').evaluate(el=>el.setAttribute('inert',''));
    await visible('#inside');
    await p.locator('#widget').evaluate(el=>el.removeAttribute('inert'));
    await folded('#inside');
    await p.locator('#inside').evaluate(el=>el.textContent='ordinary');
    await visible('#inside');
    await p.locator('#late').evaluate(el=>el.parentElement.setAttribute('aria-hidden','true'));
    await visible('#late');
    await p.locator('main').evaluate(el=>el.removeAttribute('aria-hidden'));
    await folded('#late');
    const popup=await ctx.newPage();
    await p.bringToFront();
    await popup.setViewportSize({width:376,height:600});
    await popup.goto(base+'popup.html');
    await popup.locator('#diagnostics summary').click();
    assert.ok(await popup.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await popup.screenshot({path:'test-results/web-diagnostics.png'});
    await popup.locator('#frameScan').check();
    await frame.waitFor({state:'hidden'});
    assert.ok(await p.frameLocator('#isolated').locator('article').isVisible());
    for(let i=0;i<3;i++){
      await p.locator('iframe:not([sandbox])').evaluate((el,i)=>el.srcdoc='<article id="frame'+i+'">promotion</article>'+
        '<section><b>alpha</b><em>safe</em></section><section><b>beta</b><em>safe</em></section>',i);
      await p.frameLocator('iframe:not([sandbox])').locator('#frame'+i+'[data-feedsieve-folded]').waitFor({state:'attached'});
    }
    const stats=page=>page.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      return chrome.tabs.sendMessage(tab.id,{type:'stats'});
    });
    const initial=await stats(popup);
    assert.equal(initial.web.observedRoots,3,'only the main document, widget and current frame should remain');
    for(let i=0;i<3;i++){
      await p.evaluate(()=>{
        const host=document.body.appendChild(document.createElement('div'));
        host.id='temporary';
        for(let n=0;n<12;n++){
          const child=host.appendChild(document.createElement('div')).attachShadow({mode:'open'});
          child.appendChild(document.createElement('div')).attachShadow({mode:'open'}).innerHTML='<article>promotion</article>';
        }
      });
      await p.locator('#temporary article[data-feedsieve-folded]').nth(11).waitFor({state:'attached'});
      const attached=await stats(popup);
      assert.equal(attached.total,initial.total+12);
      assert.equal(attached.web.observedRoots,initial.web.observedRoots+24);
      await p.locator('#temporary').evaluate(el=>el.remove());
      await popup.waitForFunction(async expected=>{
        const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
        const {web,total}=await chrome.tabs.sendMessage(tab.id,{type:'stats'});
        return total===expected.total && web.indexed===expected.web.indexed && web.observedRoots===expected.web.observedRoots;
      },initial);
    }
    await p.locator('#widget').evaluate(el=>el.shadowRoot.innerHTML+=
      '<section><b>left</b><em>safe</em></section><section><b>right</b><em>safe</em></section>');
    await popup.locator('#pickLayout').click();
    const frameChoice=p.frameLocator('iframe:not([sandbox])').locator('section').first();
    await frameChoice.locator('b').click();
    check(await frameChoice.evaluate(el=>!!el.style.outline),'picker did not reach the opted-in frame');
    const shadowChoice=p.locator('#widget section').first();
    await shadowChoice.locator('b').click();
    check(await shadowChoice.evaluate(el=>!!el.style.outline),'picker missed a direct child of a shadow root');
    await p.locator('#two b').click();
    const toolbar=p.locator('[data-feedsieve-picker]');
    await toolbar.waitFor();
    await toolbar.evaluate(el=>el.remove());
    await p.locator('#two b').evaluate(el=>el.onclick=()=>el.dataset.clicked='yes');
    await p.locator('#two b').click();
    check(await p.locator('#two b').getAttribute('data-clicked')==='yes' &&
      !await p.locator('#two').evaluate(el=>el.style.outline),'removed picker still owns clicks or outlines');
    await p.keyboard.press('Escape');
    await ui.goto(base+'popup.html');
    await ui.locator('#diagnostics summary').click();
    await ui.locator('#pickLayout').click();
    await p.locator('#two b').click();
    await p.keyboard.press('Enter');
    await folded('#one');
    await visible('#two');
    check(await p.locator('.directory').first().isVisible(),'template hid an unrelated link directory');
    await p.reload();
    await folded('#one');
    assert.ok(await frame.isVisible());
    const db=await ctx.newPage();
    await p.bringToFront();
    await db.goto(base+'popup.html');
    await db.locator('#diagnostics summary').click();
    assert.match(await db.evaluate(async()=>(await chrome.storage.local.get('web:forum.exampleLayout'))['web:forum.exampleLayout']),/^[a-z0-9]+\.[a-z0-9]+$/);
    await db.locator('#forgetLayout').click();
    await visible('#one');
    await p.locator('main').evaluate(el=>{
      el.className='content';
      el.insertAdjacentHTML('beforeend','<div id="view"><div id="list">'+
        '<article>ordinary</article>'.repeat(900)+'<article id="tail">promotion</article></div></div>');
    });
    await folded('#tail');
    const visited=async()=>(await stats(db)).web.visited;
    const before=await visited();
    await p.locator('main').evaluate(el=>{
      for(let i=0;i<100;i++)el.className='content theme-'+i;
      el.querySelector('#tail').firstChild.data='ordinary';
    });
    await visible('#tail');
    const visits=(await visited())-before;
    check(visits<20,'unrelated class changes visited '+visits+' elements');
    console.log('Incremental scan visited',visits,'elements after 100 class changes and one text edit');
    const beforeGuide=await visited();
    await p.locator('#view').evaluate(view=>{
      view.insertAdjacentHTML('beforeend','<div id="guide"><article>promotion</article></div>');
      view.querySelector('#list').insertAdjacentHTML('beforeend','<article id="next">promotion</article>');
    });
    await folded('#guide article');
    await folded('#next');
    await p.locator('#guide').evaluate(el=>el.remove());
    await p.locator('#tail').evaluate(el=>el.firstChild.data='promotion');
    await folded('#tail');
    await db.waitForFunction(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      return !(await chrome.tabs.sendMessage(tab.id,{type:'stats'})).web.scanning;
    });
    const guideVisits=(await visited())-beforeGuide;
    check(guideVisits<40,'a temporary sibling rescanned the feed: '+guideVisits);
    console.log('Visited',guideVisits,'elements while adding and removing a guide beside a long list');
    await p.locator('#tail').evaluate(el=>{history.pushState({},'', '/other');el.textContent='safe'});
    await visible('#tail');
    await db.locator('#highlightBlocks').click();
    await toolbar.waitFor();
    await p.keyboard.press('Escape');
    await toolbar.waitFor({state:'detached'});
    assert.equal(await p.locator('#safe').evaluate(el=>el.style.outline),'');
    await p.goto('https://unlisted.example/');
    const uiStatus=await ctx.newPage();
    await p.bringToFront();
    await uiStatus.goto(base+'popup.html');
    await p.locator('#safe').click({button:'right'});
    check((await stats(uiStatus)).total===0,'a context menu without rules retained a row');
    await p.locator('main').evaluate(el=>el.insertAdjacentHTML('beforeend',
      '<article id="old">Release 1<div class="summary">Release notes</div></article>'+
      '<article id="updated">Release 2<div class="summary">Release notes</div></article>'));
    const hidePost=()=>uiStatus.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      return chrome.tabs.sendMessage(tab.id,{type:'hidePost',kind:'post',site:'web:unlisted.example'});
    });
    await p.locator('#old').click({button:'right'});
    await p.locator('#old').evaluate(el=>el.firstChild.data='Recycled');
    await hidePost();
    await p.getByRole('status').filter({hasText:'changed'}).waitFor();
    await p.locator('#old').click({button:'right'});
    await hidePost();
    await folded('#old');
    await uiStatus.waitForFunction(()=>document.querySelector('#scanState').textContent.includes('Watching'));
    check(await p.isVisible('#updated'),'a shared summary hid a different release');
    await p.locator('main').evaluate(el=>el.insertAdjacentHTML('beforeend',
      '<article id="legacy">Full article<div class="summary">Old summary</div></article>'));
    require('../extension/i18n.js');
    require('../extension/engine.js');
    require('../extension/reputation.js');
    const legacy='a:'+FeedSieve.rep.hash(JSON.stringify(['','old summary','']));
    const setLegacy=on=>uiStatus.evaluate(async({on,legacy})=>{
      const key='web:unlisted.exampleHidden';
      const existing=(await chrome.storage.local.get(key))[key].filter(k=>k!==legacy);
      await chrome.storage.local.set({[key]:on?[...existing,legacy]:existing});
    },{on,legacy});
    await setLegacy(true);
    await folded('#legacy');
    await setLegacy(false);
    await visible('#legacy');
    await folded('#old');
    assert.deepEqual(failures,[]);
    console.log('PASS dynamic blocks, protected content, sibling layout, shadow DOM, frames, picker cleanup, reset, long lists and navigation');
  }finally{await ctx.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});}
})().catch(e=>{console.error(e);process.exitCode=1});
