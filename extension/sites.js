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
  const noteBody='[data-testid="note-body"],[class*="noteBody"],.note-body,.available-content,.restack-body,[class*="bodyMarkup"],.FeedProseMirror:not([contenteditable=true])';
  const previewTitle='[class*="previewCardContent-"] [class*="weight-semibold-"][class*="clamp-"],[class*="weight-medium-"][class*="clamp-"]';
  function substackCards(){
    if(/^\/(?:chat|messages|publish|settings|account|subscribe|p\/|@[^/]+\/note\/|home\/(?:post|note)\/)/i.test(location.pathname))return [];
    const cards=new Set();
    for(const signal of document.querySelectorAll(subSignals)){
      if(signal.closest('nav,aside,footer,[contenteditable=true]'))continue;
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
    for(const el of document.querySelectorAll(classicTweet+',main [role="article"],main li > div > article')){
      let parent=el.parentElement;
      while(parent && !cards.has(parent))parent=parent.parentElement;
      if(parent || el.closest('aside,nav,[contenteditable="true"]'))continue;
      if(!el.matches(classicTweet)){
        if(el.matches('article')){
          // Standalone carousels have no permalink. Fold just the marked article.
          if(el.parentElement.closest('article') || !xAdLink(el))continue;
        }else if(!xPermalink(el) || !has(el,':scope > article'))continue;
      }
      cards.add(el);
    }
    return Array.from(cards);
  }
  const adapters = {
    substack:{
      selector:subCard+','+subSignals,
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
        const classic=el.matches(classicTweet);
        const article=el.matches('article')?el:el.querySelector(':scope > article');
        const disclosure=xAdLink(article);
        let id,author;
        if(classic){
          const name=el.querySelector('[data-testid="User-Name"]');
          const link=name?.querySelector('a[href*="/status/"]') || el.querySelector('time')?.closest('a') || el.querySelector('a[href*="/status/"]');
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
          .map(FeedSieveBlocks.linkDomain).filter(Boolean))];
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
        return {id:el.id || el.getAttribute('data-fullname'),
          author:el.getAttribute(old?'data-author':'author') || text(el,'a.author'),
          text:[el.getAttribute('post-title') || text(el,'[slot="title"],a.title,h1,h2'),
            text(el,'[slot="text-body"],.usertext-body')].join(' ').trim(),
          ad:el.matches('shreddit-ad-post,.promoted,.promotedlink,[promoted]:not([promoted="false"]),[is-promoted]:not([is-promoted="false"])') ||
            marked(el,'[slot="promoted-label"],.promoted-tagline'),
          protected:location.pathname.includes('/comments/') && !el.closest('aside')};
      }
    },
    weibo: {
      selector:'article.woo-panel-main,article[class*="Feed_wrap"],[action-type="feed_list_item"]',
      read(el) {
        return {id:el.getAttribute('mid') || el.querySelector('a[class*="head-info_time"]')?.href,
          text:text(el,'[class*="detail_wbtext"],[node-type="feed_list_content"],.WB_text'),
          author:text(el,'a[class*="head_name"],.WB_info a'),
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
          author:text(el,'.frs-author-name,.tb_icon_author a'),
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
  const hosts = {'x.com':'x','twitter.com':'x','reddit.com':'reddit','weibo.com':'weibo',
    'zhihu.com':'zhihu','tieba.baidu.com':'tieba','v2ex.com':'v2ex','news.ycombinator.com':'hn'};
  const key = FeedSieve.discovery.supported(location.hostname)?'substack':hosts[location.hostname.replace(/^(?:www|mobile|old)\./,'')];
  Object.assign(FeedSieve,{key,adapter:adapters[key]});
})();
