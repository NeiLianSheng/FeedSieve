(() => {
  'use strict';
  const text = (el,selector) => el.querySelector(selector)?.textContent.trim() || '';
  const has = (el,selector) => !!el.querySelector(selector);
  const label = /^(?:广告|廣告|推广|推廣|赞助|贊助|Promoted|Ad|Sponsored)$/i;
  const marked = (el,selector) => Array.from(el.querySelectorAll(selector))
    .some(node=>label.test(node.textContent.trim()));
  const readFields = (el,...selectors) => selectors.map(s=>text(el,s)).filter(Boolean).join(' ');
  const postTitle='[data-testid="post-preview-title"],a.post-preview-title,.post-preview-title a,h2 a[href*="/p/"],h3 a[href*="/p/"]';
  const noteLink='a[href*="/note/c-"],a[href*="/note/p-"]';
  const subCard='[data-testid="post-preview"],[data-testid="post-card"],[data-testid="note"],[data-testid="feed-item"],.post-preview,.note-container,article,[role="article"]';
  const attachment='a[class*="postAttachment-"][href*="/p/"]';
  const subSignals=[postTitle,noteLink,attachment].join(',');
  // Substack retains the previous route in a zero-width, inert surface.
  // Do not use element width here: our own folded cards also have zero width.
  const subInactive='[inert][class*="isHidden-"],[hidden]';
  const noteBody='[data-testid="note-body"],[class*="noteBody"],.note-body,.available-content,.restack-body,[class*="bodyMarkup"],.FeedProseMirror:not([contenteditable=true])';
  const previewTitle='[class*="previewCardContent-"] [class*="weight-semibold-"][class*="clamp-"],[class*="weight-medium-"][class*="clamp-"]';
  function substackCards(){
    if(/^\/(?:chat|messages|publish|settings|account|subscribe|p\/|@[^/]+\/note\/|home\/(?:post|note)\/)/i.test(location.pathname))return [];
    const cards=new Set();
    for(const signal of document.querySelectorAll(subSignals)){
      if(signal.closest('nav,aside,footer,[contenteditable=true],'+subInactive))continue;
      let card=signal.closest(subCard);
      if(signal.matches(attachment) && (!card || !/^\/p\/[^/]/.test(signal.pathname)))continue;
      if(!card && signal.matches(postTitle)){
        const container=signal.closest('[class*="container-"]');
        card=container && container.querySelectorAll(postTitle).length===1?container:signal.parentElement;
        if(card?.parentElement?.matches('.pc-padding-8') && card.parentElement.querySelectorAll(postTitle).length===1)card=card.parentElement;
      }
      if(!card && signal.matches(noteLink)){
        for(let p=signal.parentElement,i=0;p && i<8;p=p.parentElement,i++){
          if(p.querySelectorAll(noteLink).length>2)break;
          if(p.querySelector(noteBody)){card=p;break;}
        }
      }
      if(card && !card.matches('body,main') && card.querySelectorAll(postTitle).length<=1)cards.add(card);
    }
    return Array.from(cards).filter(el=>{for(let p=el.parentElement;p;p=p.parentElement)if(cards.has(p))return false;return true;});
  }
  const classicTweet='article[data-testid="tweet"]';
  // Keep the observer selector usable on detached timeline fragments too.
  const xSelector='article,[role="article"]';
  const xHost=/^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i;
  const xContent='[data-testid="tweetText"],div[lang][dir="auto"],[data-testid="User-Name"],[role="link"],[data-testid="card.wrapper"],[data-testid="quoteTweet"]';
  // On modern X, the disclosure links to the advertiser beside the post menu.
  // A profile name, a link in the body or a badge on a quote is not evidence.
  function xAdLink(article){
    for(const menu of article.querySelectorAll('button[aria-haspopup="menu"]')){
      const link=menu.previousElementSibling;
      if(link?.matches('a[href]') && label.test(link.textContent.trim()) &&
        xHost.test(link.hostname) && /^\/\w+\/?$/.test(link.pathname) &&
        link.closest('article')===article && !link.closest(xContent))return link;
    }
  }
  // New X timelines wrap each post in a permalink and an article. One li can
  // contain several posts, and each post may contain its own quoted article.
  function xPermalink(el){
    const link=el.querySelector(':scope > a[href*="/status/"]');
    if(!link || !xHost.test(link.hostname))return null;
    return link.pathname.match(/^\/(\w+)\/status\/(\d+)(?:\/|$)/);
  }
  function xTimedLink(el){
    const link=el.querySelector('a[href*="/status/"] time')?.closest('a');
    if(link && xHost.test(link.hostname) && /^\/\w+\/status\/\d+\/?$/.test(link.pathname) &&
       link.closest('article')===el && !link.closest('[data-testid="quoteTweet"],blockquote'))return link;
  }
  function xToken(article,id,author,body){
    if(id)return 'p:'+id;
    // Carousel ad links can include tracking parameters that change on reload.
    const link=Array.from(article.querySelectorAll('a[href]')).find(a=>
      /^https?:$/.test(a.protocol) && !xHost.test(a.hostname) && a.closest('article')===article);
    const copy=FeedSieve.norm(body?.textContent);
    if(!author || (!copy && !link))return;
    return 'a:'+FeedSieve.rep.hash(JSON.stringify([author?.toLowerCase(),copy,link && link.origin+link.pathname]));
  }
  function xCards(){
    if(/^\/(?:i\/(?:chat|messages)|messages|chat)(?:\/|$)/i.test(location.pathname))return [];
    const cards=new Set();
    for(const el of document.querySelectorAll(classicTweet+',main [role="article"],main article')){
      let parent=el.parentElement;
      while(parent && !cards.has(parent))parent=parent.parentElement;
      if(parent || el.closest('aside,nav,[contenteditable="true"]'))continue;
      if(!el.matches(classicTweet)){
        if(el.matches('article')){
          // Standalone carousels have no permalink. Fold just the marked article.
          if(el.parentElement.closest('article,[role="article"]') || (!xAdLink(el) && !xTimedLink(el)))continue;
        }else if(!xPermalink(el) || !has(el,':scope > article'))continue;
      }
      cards.add(el);
    }
    return Array.from(cards);
  }
  const igHost=/^(?:www\.)?instagram\.com$/i;
  const igPost=/^\/(?:([a-z0-9._]{1,30})\/)?(?:p|reels?|tv)\/([a-z0-9_-]{1,64})\/?$/i;
  const igGrid='a[href*="/p/"],a[href*="/reel/"],a[href*="/tv/"]';
  const igSkip='aside,nav,form,[contenteditable="true"],[role="textbox"],[role="navigation"],[role="complementary"]';
  const igRoot=':is(main,[role="main"],[role="feed"],[role="dialog"])';
  const igArticle='article,[role="article"]';
  const igHome=()=>/^\/(?:feed\/?)?$/.test(location.pathname);
  const igFallback=new Set();
  // The suggestions sidebar nests tiny mutual-follower portraits (14 CSS px)
  // whose original files can be 320px wide. Only count displayed media.
  const igLarge=new WeakSet();
  function igMedia(image){
    if(image.tagName==='VIDEO')return true;
    if(image.closest('[data-feedsieve-folded]'))return igLarge.has(image);
    if(image.width<=100)return false;
    igLarge.add(image);
    return true;
  }
  function igTarget(node){
    if(!igHome() || !node.closest?.(igRoot) || node.closest(igSkip+', [role="dialog"],'+igArticle))return;
    // A media-only tile may have neither a timestamp nor a profile link yet.
    // Restrict the fallback to the clicked media or its nearest overlay wrapper.
    for(let el=node;el && !el.matches(igRoot);el=el.parentElement){
      if(has(el,igArticle+',form,nav,aside,header,footer'))break;
      const media=el.matches('img,video')?[el]:el.querySelectorAll('img,video');
      if(!media.length)continue;
      if(media.length===1 && !media[0].closest('header,ul,footer,a[href^="/stories/"]') &&
         igMedia(media[0])){
        igFallback.add(el);
      }
      break;
    }
  }
  const igRedirect=a=>/^(?:www\.)?(?:instagram|facebook)\.com$/i.test(a.hostname) &&
    /^\/ads\/ig_redirect(?:\/|$)/.test(a.pathname);
  const igPermalink=a=>igHost.test(a.hostname) && igPost.test(a.pathname) && !a.pathname.startsWith('/reels/audio/');
  function igProfile(a){
    const m=a.pathname.match(/^\/([a-z0-9._]{1,30})(?:\/reels)?\/?$/i);
    return igHost.test(a.hostname) && m && !/^(?:explore|reels|stories|direct|accounts|p|reel|tags|audio)$/i.test(m[1]) &&
      !a.closest('ul,footer,form') &&
      (FeedSieve.account(a.textContent)===m[1].toLowerCase() || a.closest('header') || a.querySelector('img'));
  }
  // Some home layouts have a stack of divs instead of article elements.
  // Stop at the first self-contained media card, never a whole feed or two posts.
  function igContainer(anchor){
    for(let el=anchor.parentElement;el && !el.matches(igRoot);el=el.parentElement){
      if(has(el,igArticle+',[role="feed"],nav,aside'))break;
      if(!has(el,'video,img'))continue;
      const links=Array.from(el.querySelectorAll('a[href]'));
      const posts=new Set(links.filter(igPermalink).map(a=>a.pathname.match(igPost)[2]));
      if(posts.size>1 || el.querySelectorAll('time').length>1 ||
        new Set(links.filter(igProfile).map(a=>a.pathname.split('/')[1])).size>1)break;
      const videos=el.querySelectorAll('video');
      if(videos.length>1 && !posts.size)break;
      // Ignore avatars, even when the profile link and timestamp share a wrapper.
      if(!videos.length && !Array.from(el.querySelectorAll('img')).some(img=>{
        const a=img.closest('a[href]');
        return (!a || !igProfile(a)) && (posts.size || igMedia(img));
      }))continue;
      if(posts.size || links.some(igRedirect) || links.some(igProfile))return el;
    }
  }
  function igCards(){
    const path=location.pathname;
    if(!igHome())igFallback.clear();
    if(/^\/(?:direct|accounts|settings|stories|emails|challenge|notifications|create|your_activity|privacy|about)(?:\/|$)/i.test(path))return [];
    const cards=new Set();
    for(const el of document.querySelectorAll(igRoot+' :is('+igArticle+')'+(igHome()?',article,[role="article"]':''))){
      if(!el.closest(igSkip) && !el.parentElement.closest(igArticle))cards.add(el);
    }
    if(igHome()){
      for(const a of document.querySelectorAll(igRoot+' a[href]')){
        if(a.closest(igArticle+','+igSkip+', [role="dialog"]') || !(igPermalink(a)||igRedirect(a)||igProfile(a)))continue;
        const card=igContainer(a);
        if(card)cards.add(card);
      }
      for(const el of igFallback){
        if(!el.isConnected || el.closest(igArticle+','+igSkip) ||
           Array.from(cards).some(card=>card.contains(el)||el.contains(card)))igFallback.delete(el);
        else cards.add(el);
      }
    }
    if(/^\/reels(?:\/|$)/.test(path)){
      // The current video URL belongs to only one of several preloaded slides.
      for(const video of document.querySelectorAll(igRoot+' video')){
        if(video.closest('article,[role="article"],'+igSkip))continue;
        const slide=igContainer(video) || video.closest('main > div[tabindex="-1"] > div');
        if(slide && slide.querySelectorAll('video').length===1)cards.add(slide);
      }
    }else if(!igHome() && !igPost.test(path)){
      for(const el of document.querySelectorAll(igRoot+' :is('+igGrid+')')){
        if(!el.closest('article,[role="article"],'+igSkip) && igHost.test(el.hostname) &&
           igPost.test(el.pathname) && has(el,'img,video'))cards.add(el);
      }
    }
    return [...cards].filter(card=>{
      for(let p=card.parentElement;p;p=p.parentElement)if(cards.has(p))return false;
      return true;
    });
  }
  let igSponsored=new Set();
  function igRead(el){
    const grid=el.matches('a[href]');
    const reel=!grid && /^\/reels(?:\/|$)/.test(location.pathname);
    const links=grid?[el]:Array.from(el.querySelectorAll('a[href]'));
    const own=links.filter(a=>igHost.test(a.hostname));
    const permalink=own.find(a=>a.querySelector('time') && igPermalink(a)) || own.find(igPermalink);
    const post=permalink?.pathname.match(igPost) ||
      (!reel && (el.closest('[role="dialog"]') || !document.querySelector('[role="dialog"] article')) &&
        location.pathname.match(igPost));
    const profile=own.find(a=>igProfile(a) && !el.querySelector('section + div')?.contains(a));
    const author=FeedSieveBlocks.handle(post?.[1] || profile?.pathname.split('/')[1],'instagram');
    const body=grid?null:el.querySelector('h1,[data-testid="post-caption"]') ||
      Array.from(el.querySelectorAll(reel?'div[dir="auto"]':'section + div span[dir="auto"],span[dir="auto"][lang],span[dir="auto"]:has(> a[href^="/explore/tags/"])'))
        .find(n=>!n.closest('a,button,[role="button"],header,form,ul,[contenteditable="true"]') && n.textContent.trim());
    const copy=body?.textContent.trim()||'';
    const domains=[...new Set(links.filter(a=>!a.closest('ul,footer,form')).map(a=>FeedSieveBlocks.linkDomain(a,'instagram')).filter(Boolean))];
    const badges=new Set();
    if(!grid){
      if(links.some(a=>igRedirect(a) && !a.closest('ul,form,footer')))badges.add('adlink');
      const media=el.querySelector('video,img:not(a img)');
      for(const n of el.querySelectorAll('span,[data-testid="sponsored"],[aria-label]')){
        if(n.closest('a,button,ul,form,footer,h1,[data-testid="post-caption"]') || body?.contains(n))continue;
        if(!n.closest('header,[data-testid="sponsored"]') &&
           (!media || !(n.compareDocumentPosition(media)&Node.DOCUMENT_POSITION_FOLLOWING)))continue;
        const s=FeedSieve.norm(n.getAttribute('aria-label')||n.textContent).replace(/\s/g,'');
        if(igSponsored.has(s)||/^(?:广告|廣告|赞助内容|贊助內容|赞助|贊助|sponsored|ad|広告|광고)$/.test(s))badges.add('sponsored');
        if(/^(?:为你推荐|為你推薦|为您推荐|為您推薦|推荐内容|推薦內容|suggestedforyou)$/.test(s))badges.add('suggested');
      }
    }
    const ad=badges.has('sponsored') || badges.has('adlink');
    const id=post?.[2];
    let token=id?'p:'+id:undefined;
    if(!id && reel && author && copy.length>=16){
      token='a:'+FeedSieve.rep.hash(JSON.stringify([author,FeedSieve.norm(copy)]));
    }
    if(!token){
      const image=el.matches('img[src]')?el:Array.from(el.querySelectorAll('img[src]')).find(n=>{
        const a=n.closest('a[href]');
        return !n.closest('header,ul,footer') && !(a && (a.pathname.startsWith('/stories/') || igProfile(a))) &&
          igMedia(n);
      });
      const src=el.poster || el.querySelector('video[poster]')?.poster || image?.src;
      if(src && /^https:/.test(src))token='a:'+FeedSieve.rep.hash(new URL(src).pathname);
    }
    return {id,token,text:copy,author,domains,ad,badges};
  }
  // On unfamiliar sites, start with the right-clicked block. Only revisit other
  // blocks when this host has saved hides or rules. Never index an entire page as one item.
  const webCard='article,[role="article"],[role="listitem"],li,.post,.feed-item,.card,[data-post-id]';
  const webPart='p,blockquote,figure,pre,h1,h2,h3,h4,h5,h6,a[href],img,video';
  const webSkip='form,nav,aside,footer,[role="navigation"],[role="dialog"],[role="textbox"],[contenteditable]:not([contenteditable="false"]),input,textarea,select,button,[aria-hidden="true"]';
  const webLoose='div[dir="auto"],div[class*="title" i],div[class*="content" i],div[class*="text" i],span[dir="auto"]';
  const webSelector=webCard+','+webPart+','+webLoose;
  let webTarget;
  function webBlock(node){
    if(!node?.closest || node.closest(webSkip))return;
    const card=node.closest(webCard);
    // Do not collapse a long article or a whole list to hide one paragraph.
    if(card && !card.querySelector('form,input,textarea,[contenteditable],'+webCard) &&
       card.textContent.length<=4500)return card;
    const part=node.closest('p,blockquote,figure,pre,h1,h2,h3,h4,h5,h6') || node.closest('a[href]') || node.closest('img,video');
    if(part && !has(part,'form,input,textarea,[contenteditable]'))return part;
    const loose=node.closest('div,span');
    if(loose && loose.childElementCount===0 && loose.textContent.trim())return loose;
  }
  function webCards(active,adFeed){
    const cards=new Set();
    if(webTarget?.isConnected && webBlock(webTarget)===webTarget)cards.add(webTarget);
    else webTarget=null;
    if(active || adFeed){
      // A sponsored card alone only enables comparison with other cards.
      const selectors=active?[webSelector,'main div:not(:has(*)),main span:not(:has(*)),body > div:not(:has(*)),body > span:not(:has(*))']:[webCard];
      for(const selector of selectors){
        if(cards.size>=600)break;
        for(const el of document.querySelectorAll(selector)){
          if(cards.size>=600)break;
          const block=webBlock(el);
          if(block)cards.add(block);
        }
      }
    }
    return [...cards];
  }
  function webRead(el){
    const title=text(el,'[itemprop="headline"],h1,h2,h3,h4');
    const body=text(el,'[itemprop="articleBody"],.post-content,.entry-content,.summary');
    const copy=(body?[title,body].filter(Boolean).join(' '):el.textContent).trim().slice(0,4500);
    const author=text(el,'[rel="author"],[itemprop="author"],.author,.byline,[data-author]') ||
      el.getAttribute('data-author') || '';
    const link=el.matches('a[href]')?el:el.querySelector('a[rel="bookmark"],h2 a[href],h3 a[href],a[href]');
    const media=el.matches('img,video')?el:el.querySelector('img,video');
    let path='';
    try{
      const src=link?.href || media?.currentSrc || media?.src;
      if(src && /^https?:/.test(src)){const u=new URL(src);path=u.origin+u.pathname;}
    }catch{}
    const id=el.getAttribute('data-post-id');
    const identity=id?['post',id]:[FeedSieve.account(author),FeedSieve.norm(copy),path];
    const token=(id || copy || path)?'a:'+FeedSieve.rep.hash(JSON.stringify(identity)):undefined;
    const domains=[...new Set(Array.from(el.matches('a[href]')?[el]:el.querySelectorAll('a[href]'),
      a=>FeedSieveBlocks.linkDomain(a,'web')).filter(Boolean))];
    return {id,author,text:copy,token,domains};
  }
  // Rebuild the evidence on each feed pass. Never persist DOM, page-authored
  // selectors or previous body nodes across a route change or card reuse.
  const fallbackBody='p,[itemprop="articleBody"],[lang][dir="auto"]';
  const fallbackSkip='header,footer,nav,aside,form,button,a,blockquote,ul,ol,[hidden],[inert],'+
    '[role="button"],[role="textbox"],[role="link"],[contenteditable],[data-testid="quoteTweet"]';
  function recoverLayout(nodes,rows,site){
    const groups=new Map();
    for(const el of nodes.slice(0,200)){
      const row=rows.get(el),item=row.item;
      if(!item.id || item.protected || item.text || !el.matches('article,[role="article"]'))continue;
      if(site==='substack' && !el.querySelector(noteLink))continue;
      if(site==='instagram' && !el.querySelector(igGrid))continue;
      const candidates=[];
      for(const body of el.querySelectorAll(fallbackBody)){
        if(body.closest('article,[role="article"]')!==el || body.closest(fallbackSkip) ||
           body.querySelector('a,button,time,input,textarea,img,video,[contenteditable],'+fallbackBody))continue;
        const value=body.textContent.trim();
        if(value.length<12 || value.length>600 || !/\p{L}/u.test(value))continue;
        candidates.push(body);
        if(candidates.length>1)break;
      }
      if(candidates.length!==1)continue;
      const body=candidates[0],path=[];
      for(let p=body;p!==el && path.length<=8;p=p.parentElement)path.push(p.tagName);
      if(path.length>8)continue;
      const shape=path.join('/')+'/'+body.matches('[lang][dir="auto"]');
      if(!groups.has(shape))groups.set(shape,{ids:new Set(),entries:[]});
      const group=groups.get(shape);
      group.ids.add(item.id);
      group.entries.push([row,body.textContent.trim()]);
    }
    for(const group of groups.values()){
      if(group.ids.size<2)continue;
      for(const [row,text] of group.entries){
        row.native=row.item;
        row.item={...row.item,text};
      }
    }
  }
  const weiboSearch=location.hostname==='s.weibo.com';
  const weiboLink=a=>a && /^https?:$/.test(a.protocol) && /^(?:www\.)?weibo\.com$/.test(a.hostname);
  function weiboAuthor(el,time){
    // Read only the post byline. Mentions and quoted posts can link to other profiles.
    const byline=selector=>Array.from(el.querySelectorAll(selector)).find(node=>
      !node.closest('[class*="_wbtext"],[node-type="feed_list_content"],.WB_text,.WB_feed_expand,[class*="Feed_retweet"],.card-comment,blockquote'));
    // Topic posts use a /n/ link beside the topic. Search also has unrelated user cards.
    const name=weiboSearch ? byline(':scope > .card > .card-feed > .content > .info a.name[href]') :
      byline('header a[class*="_name_"][href],[class*="head_name"],[class*="head-info_name"],.WB_info a,header a[data-username],header a[username],header a[nick-name]') ||
      byline('header [class*="_suffixbox_"] a[class*="_link_"][href],header a[class*="_link_"][href^="/n/"]');
    const link=name?.closest('a') || name?.querySelector('a');
    const username=link?.dataset.username || name?.dataset.username || el.dataset.username ||
      link?.getAttribute('username') || link?.getAttribute('data-screen-name') ||
      byline('[class*="head_username"],[class*="head-info_username"],.WB_info .username')?.textContent.trim() ||
      link?.getAttribute('nick-name') ||
      link?.title || name?.title || name?.querySelector('span[title]')?.title || link?.getAttribute('aria-label') || '';
    let profileName='';
    if(weiboLink(link)){
      const path=link.pathname.match(/^\/(?:n\/|u\/)?([^/]+)\/?$/);
      if(path){
        try{profileName=decodeURIComponent(path[1]);}catch{/* Malformed profile URL. */}
      }
    }
    // A /n/ byline carries the nickname. The same header's permalink carries the UID.
    const uid=weiboLink(time) && link?.closest('header')?.contains(time)
      ? time.pathname.match(/^\/(\d+)\/[a-z0-9]+\/?$/i)?.[1] : undefined;
    return {author:name?.textContent.trim() || username || profileName,username,profileName,uid};
  }
  const adapters = {
    web:{selector:webSelector,cards:webCards,read:webRead,target(node){webTarget=webBlock(node);},
      isCard:el=>el.matches(webCard) && webBlock(el)===el},
    instagram:{
      selector:'article,[role="article"],video,img,[role="feed"],a[href*="/ads/ig_redirect"],'+igGrid,
      cards:igCards,read:igRead,target:igTarget,
      labels(list){igSponsored=new Set(list.map(s=>FeedSieve.norm(s).replace(/\s/g,'')));}
    },
    substack:{
      selector:subCard+','+subSignals,inactive:subInactive,
      cards:substackCards,
      read(el){
        const note=el.querySelector(noteLink);
        // A Note may quote a post. Keep its text and identity separate from the preview.
        const preview=note?null:el.querySelector(attachment);
        const heading=el.querySelector(postTitle) || preview?.querySelector(previewTitle);
        const link=note || (heading?.matches('a')?heading:heading?.closest('a')||heading?.querySelector('a')) || preview || el.querySelector('a[href*="/p/"]');
        const href=FeedSieve.discovery.safe(link?.href,'substack');
        const host=href?new URL(href).hostname:'';
        const match=note?.pathname.match(/^\/@([a-z0-9._-]+)\/note\//i) ||
          el.querySelector('a[href*="/@"]')?.pathname.match(/^\/@([a-z0-9._-]+)/i);
        const publication=host && !['substack.com','www.substack.com'].includes(host) && !note;
        const author=publication?host:match?'@'+match[1]:'';
        const profile=publication?'https://'+host+'/':author?'https://substack.com/'+author:'';
        const title=heading?.textContent.trim()||'';
        const body=note?el.querySelector(noteBody):el.querySelector('[data-testid="post-preview-description"],[data-testid="post-preview-subtitle"],.post-preview-description,.post-preview-subtitle');
        // Avoid player controls, bylines and recommendation widgets as model inputs.
        const description=body?.textContent.trim() || (preview?
          text(preview,'[class*="previewCardContent-"] [class*="weight-regular-"][class*="clamp-"]'):
          !note && Array.from(el.querySelectorAll('a[href]')).find(a=>
          a.href===link?.href && a.textContent.trim().length>8 && a.textContent.trim()!==title)?.textContent.trim());
        const copy=[note?'':title,description].filter(Boolean).join(' ').trim();
        const publishedName=FeedSieve.discovery.starters.find(s=>s.profile===profile)?.name ||
          (host===location.hostname && /^Archive - /i.test(document.title)?document.title.replace(/^Archive - /i,''):'');
        return {id:href||undefined,author,profile,publication:publication?publishedName:'',title:note?'':title,text:copy,
          links:Array.from(body?.querySelectorAll('a[href^="https://"]')||[]).map(a=>a.href).filter(s=>s!==href),
          extra:note?has(el,'video,[data-testid="note-image"],.restack-body img,'+attachment):!!preview && has(preview,'video'),
          ad:marked(el,'[data-testid="sponsored"],.sponsored-label,[data-testid="ad-label"]')};
      }
    },
    x: {
      selector:xSelector,
      cards:xCards,
      read(el) {
        const timed=el.matches('article') && !el.matches(classicTweet) && xTimedLink(el);
        const classic=el.matches(classicTweet) || !!timed;
        const article=el.matches('article')?el:el.querySelector(':scope > article');
        const disclosure=xAdLink(article);
        let id,author;
        if(classic){
          const name=el.querySelector('[data-testid="User-Name"]');
          const link=timed || name?.querySelector('a[href*="/status/"]') || el.querySelector('time')?.closest('a') || el.querySelector('a[href*="/status/"]');
          id=link?.pathname.match(/\/status\/(\d+)/)?.[1];
          author=name?.querySelector('a[href^="/"]')?.pathname.split('/')[1] || name?.textContent.match(/@(\w+)/)?.[1]
            || link?.pathname.match(/^\/(\w+)\/status\//)?.[1];
          if(author==='i')author='';
        }else if(article===el){
          author=disclosure.pathname.split('/')[1];
        }else{
          const permalink=xPermalink(el);
          id=permalink[2];
          author=permalink[1]==='i'?'':permalink[1];
        }
        const own=node=>node.closest('article')===article && !node.closest('[data-testid="quoteTweet"]');
        const body=Array.from(article.querySelectorAll(classic?'[data-testid="tweetText"]':'[data-testid="tweetText"],div[lang][dir="auto"]')).find(own);
        const domains=[...new Set(Array.from(article.querySelectorAll('a[href]')).filter(own)
          .map(link=>FeedSieveBlocks.linkDomain(link,'x')).filter(Boolean))];
        const links=Array.from(body?.querySelectorAll('a[href]') || [])
          .filter(a=>/^https?:$/.test(a.protocol) && (!/^(?:www\.)?(?:x|twitter)\.com$/.test(a.hostname) || a.pathname.includes('/status/')))
          .map(a=>a.href);
        const extra=has(el,'[data-testid="tweetPhoto"],[data-testid="videoPlayer"],video,[data-testid="tweet-text-show-more-link"],[data-testid="card.wrapper"],[data-testid="quoteTweet"],[data-testid="cardPoll"]')
          || el.querySelectorAll('[data-testid="tweetText"],[data-testid="User-Name"]').length>2
          || has(article,'article,a[href*="/photo/"],a[href*="/video/"]') || !!body?.querySelector('img');
        return {id,author,domains,token:xToken(article,id,author,body),text:body?.textContent.trim() || '',links,extra,
          protected: !!id && id === location.pathname.match(/\/status\/(\d+)/)?.[1],
          ad:!!disclosure || Array.from(article.querySelectorAll('[data-testid="promotedIndicator"],[data-testid="promotedTweet"]')).some(own) ||
            Array.from(article.querySelectorAll('span')).some(span=>
              !span.children.length && label.test(span.textContent.trim()) && own(span) &&
              !span.closest('a,'+xContent))};
      }
    },
    reddit: {
      selector:'shreddit-post,shreddit-ad-post,.thing.link',
      read(el) {
        const old = el.matches('.thing');
        return {id:el.getAttribute('data-fullname') || el.getAttribute('id') || el.getAttribute('permalink'),
          author:el.getAttribute(old?'data-author':'author') || text(el,'a.author'),
          text:[el.getAttribute('post-title') || text(el,'[slot="title"],a.title,h1,h2'),
            text(el,'[slot="text-body"],.usertext-body')].join(' ').trim(),
          ad:el.matches('shreddit-ad-post,.promoted,.promotedlink,[promoted]:not([promoted="false"]),[is-promoted]:not([is-promoted="false"])') ||
            marked(el,'[slot="promoted-label"],.promoted-tagline'),
          protected:location.pathname.includes('/comments/') && !el.closest('aside')};
      }
    },
    weibo: {
      selector:weiboSearch ? '.card-wrap:has(> .card > .card-feed)' :
        'article.woo-panel-main,article[class*="Feed_wrap"],[action-type="feed_list_item"]',
      read(el) {
        const time=el.querySelector('header a[class*="_time_"],a[class*="head-info_time"]');
        return {id:el.getAttribute('mid') || time?.href,
          text:text(el,weiboSearch?':scope > .card > .card-feed > .content > p.txt':'[class*="_wbtext"],[node-type="feed_list_content"],.WB_text'),
          ...weiboAuthor(el,time),
          ad:marked(el,'[class*="head-info"] span,[class*="head-info"] a,.WB_from a,[class*="adTag"]'),
          protected:/^\/\d+\/[a-z0-9]+\/?$/i.test(location.pathname)};
      }
    },
    zhihu: {
      selector:'.TopstoryItem,.HotItem,.List-item:has(.ContentItem.AnswerItem)',
      read(el) {
        return {id:el.querySelector('meta[itemprop="url"]')?.content,
          text:readFields(el,'.ContentItem-title,.HotItem-title','.RichContent-inner,.HotItem-excerpt'),
          author:el.querySelector('.AuthorInfo meta[itemprop="name"]')?.content || text(el,'.AuthorInfo-name'),
          ad:el.matches('.TopstoryItem--advertCard') || has(el,'.Pc-feedAd-container,.Pc-feedAd-new,.AdvertCard,.TopstoryItem-ad,.AdCard') || marked(el,'.ContentItem-extra .Label,.AdHint'),
          protected:location.pathname.startsWith('/question/')};
      }
    },
    tieba: {
      selector:'#thread_list .j_thread_list, #thread_list .threadlist_li, .frs-feed-list .thread-card:has(a.thread-content-link[href*="/p/"]), .frs-feed-list .feed-ad-container.frs:has(.ad-card .ad-info)',
      read(el) {
        // Standalone sponsored units share the virtual list with regular threads.
        if(el.matches('.feed-ad-container.frs')){
          return {text:text(el,'.ad-description'),ad:marked(el,'.ad-card .ad-info')};
        }
        if(el.matches('.thread-card')){
          const a=el.querySelector('a.thread-content-link[href*="/p/"]');
          return {id:a?.pathname,text:readFields(a,'.thread-title','.thread-content'),
            author:text(a,'.head-name'),ad:marked(el,'.ad_tag,.ad-tag')};
        }
        const a = el.querySelector('a.j_th_tit,.threadlist_title a');
        return {id:a?.pathname,text:readFields(el,'a.j_th_tit,.threadlist_title a','.threadlist_abs'),
          author:text(el,'.frs-author-name,.tb_icon_author a,a.tb_icon_author'),
          ad:el.matches('.threadlist_ad,.j_thread_list_ad') || marked(el,'.ad_tag,.threadlist_rep_num')};
      }
    },
    v2ex: {
      selector:'#Main .cell.item:has(.item_title),#Main .cell:has(> table .item_title),#Main .cell[id^="r_"]',
      read(el) {
        if (el.id.startsWith('r_')) return {id:el.id,protected:location.hash==='#'+el.id,
          text:text(el,'.reply_content'),author:text(el,'strong a[href^="/member/"]')};
        return {id:el.querySelector('.item_title a')?.pathname,text:text(el,'.item_title'),
          author:text(el,'strong a[href^="/member/"]'),ad:marked(el,'.item_title .tag')};
      }
    },
    hn: {
      selector:'tr.athing:not(.comtr)',
      read(el) {
        const next = el.nextElementSibling;
        const meta = next?.querySelector('.subtext') ? next : null;
        return {id:el.id,text:text(el,'.titleline > a,.storylink'),author:meta ? text(meta,'.hnuser') : '',meta};
      }
    }
  };
  const key=FeedSieveBlocks.siteForHost(location.hostname)||'web';
  Object.assign(FeedSieve,{key,adapter:adapters[key],recoverLayout});
})();
