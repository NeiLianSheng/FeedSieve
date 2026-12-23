(() => {
  'use strict';
  if(FeedSieveBlocks.siteForHost(location.hostname))return;
  const card='article,[role="article"],[role="listitem"],li,.post,.feed-item,.card,[data-post-id]';
  const part='p,blockquote,figure,pre,h1,h2,h3,h4,h5,h6,a[href],img,video';
  const controls='form,input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
  const skip=controls+',head,script,style,noscript,template,nav,aside,footer,body>header,[role="banner"],dialog,button,[hidden],[inert],'+
    '[role="navigation"],[role="menu"],[role="dialog"],[role="button"],[aria-hidden="true"]';
  const unsafe=controls+',main,nav,dialog,iframe,[role="main"],[role="navigation"],[role="dialog"]';
  const shapeTags='div,section,article,li,figure,blockquote';
  const nested='ul,ol,blockquote,[role="list"],[role="feed"],[role="comment"],[itemprop="comment"],[data-comment-id],.comment,.comments';
  const reserved=unsafe+','+card+','+nested;
  const pageContainer='html,body,main,[role="main"],[role="feed"],[role="list"]';
  const headlines='h1 a[href],h2 a[href],h3 a[href],h4 a[href]';
  let forced;
  function invisible(style,el){
    return style && ((style.display==='none' && !forced.has(el)) || style.visibility==='hidden' ||
      style.visibility==='collapse' || style.contentVisibility==='hidden');
  }
  // Read inline declarations without forcing a style/layout flush for each item.
  function hiddenParent(el,until){
    for(let p=el;p && p!==until;p=p.parentElement)if(p.hasAttribute('style') && invisible(p.style,p))return true;
    return false;
  }
  function protectedArea(el){
    for(let node=el;node;){
      if(node.closest(skip) || hiddenParent(node))return true;
      const root=node.getRootNode();
      node=root.host || node.ownerDocument?.defaultView?.frameElement || (root.nodeType===9 && root.defaultView?.frameElement);
    }
    return false;
  }
  function singleItem(el){
    return !el.querySelector(reserved) && el.textContent.length<=4500 &&
      (!el.querySelector(headlines) || el.querySelectorAll(headlines).length===1);
  }
  function safeCard(el){
    return !el.matches(pageContainer) && singleItem(el);
  }
  // Structural hints only. Never turn a saved string into a selector.
  let notices;
  function shape(el){
    if(!el.matches(shapeTags) || el.childElementCount<2 || el.childElementCount>24)return;
    const parent=el.parentElement?.localName || (el.parentNode?.mode==='open' && '#shadow:'+el.parentNode.host.localName);
    if(!parent)return;
    const children=[];
    for(const child of el.children){
      if(notices.has(child))continue;
      let count=0;
      for(let c=child.firstElementChild;c && count<3;c=c.nextElementSibling)if(!notices.has(c))count++;
      children.push(child.localName+'-'+count);
    }
    if(children.length<2 || children.length>12)return;
    return FeedSieve.rep.hash([parent,el.localName,...children].join('/'));
  }
  function eligible(el){
    if(!shape(el) || !safeCard(el) || !el.textContent.trim() || el.querySelectorAll('h1,h2,h3,h4').length>1)return false;
    const links=el.querySelectorAll('a[href]').length;
    if(links>2)return false;
    // A saved structure cannot distinguish two directories with the same tags.
    return links<2 || hasIndependentText(el);
  }
  function hasIndependentText(el){
    return Array.from(el.children).some(c=>!c.matches('a,button,time,'+skip) && !c.querySelector('a') &&
      !hiddenParent(c,el) && c.textContent.trim());
  }
  function peers(el,signature,limit=2){
    let count=0;
    for(const dir of ['previousElementSibling','nextElementSibling']){
      let sibling=el;
      for(let i=0;i<8 && (sibling=sibling[dir]);i++){
        if(shape(sibling)===signature && !sibling.matches(skip) && ++count===limit)return true;
      }
    }
    return false;
  }
  // A short byline followed by a title and body is common on div-only feeds.
  function plainStory(el){
    const children=Array.from(el.children).filter(c=>!notices.has(c));
    if(children.length!==3 || !children[0].matches('span') || !children[1].matches('div') || !children[2].matches('div'))return false;
    if(children.some(c=>c.childElementCount || c.matches(skip)))return false;
    const [author,title,body]=children.map(c=>c.textContent.trim());
    return author.length>0 && author.length<=48 && title.length>0 && title.length<=160 && body.length>=12;
  }
  function layout(el,template){
    const signature=shape(el);
    if(!signature)return;
    const saved=signature===template;
    if(!saved && !el.matches('div,section'))return;
    if(!peers(el,signature,saved?1:2))return;
    if(!saved && !el.querySelector('a[href],time,[rel="author"],[data-author]') && !plainStory(el))return;
    if(!eligible(el))return;
    // Several independent headlines or a column of links are not a single story.
    if(!saved && !hasIndependentText(el))return;
    return saved?'template':'group';
  }
  function copyOf(el){
    if(!el.childElementCount)return el.textContent.trim().slice(0,4500);
    // Separate block siblings without breaking words split across inline formatting.
    const walker=el.ownerDocument.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let copy='',previous;
    while(copy.length<4500 && walker.nextNode()){
      const {parentElement:parent,data}=walker.currentNode;
      if(parent.closest(skip) || hiddenParent(parent,el))continue;
      const block=parent.closest('div,p,section,article,h1,h2,h3,h4,h5,h6,blockquote,pre,figure');
      if(previous!==block || walker.currentNode.previousSibling?.localName==='br')copy+=' ';
      copy+=data;
      previous=block;
    }
    return copy.trim().slice(0,4500);
  }
  function read(el){
    const copy=copyOf(el);
    // Preserve the identity used by existing single-post hides, even for partial summaries.
    const text=(node,selector)=>node.querySelector(selector)?.textContent.trim()||'';
    const body=text(el,'[itemprop="articleBody"],.post-content,.entry-content,.summary');
    const title=body && text(el,'[itemprop="headline"],h1,h2,h3,h4');
    const original=(body?[title,body].filter(Boolean).join(' '):el.textContent).trim().slice(0,4500);
    const byline=el.querySelector('[rel="author"],[itemprop="author"],.author,.byline,[data-author]');
    const author=(byline && !protectedArea(byline) && copyOf(byline)) || el.getAttribute('data-author') || '';
    const link=el.matches('a[href]')?el:el.querySelector('a[rel="bookmark"],h2 a[href],h3 a[href],a[href]');
    const media=el.matches('img,video')?el:el.querySelector('img,video');
    let path='';
    try{
      const src=link?.href || media?.currentSrc || media?.src;
      if(src && /^https?:/.test(src)){const u=new URL(src);path=u.origin+u.pathname;}
    }catch{}
    const id=el.getAttribute('data-post-id');
    const tokenFor=identity=>'a:'+FeedSieve.rep.hash(JSON.stringify(identity));
    const account=FeedSieve.account(author);
    const normalized=FeedSieve.norm(copy);
    const token=id?tokenFor(['post',id]):copy || path?tokenFor([account,normalized,path]):undefined;
    const oldText=!id && original!==copy && FeedSieve.norm(original);
    const legacyToken=oldText && oldText!==normalized?tokenFor([account,oldText,path]):undefined;
    const domains=[...new Set(Array.from(el.matches('a[href]')?[el]:el.querySelectorAll('a[href]'),
      a=>!a.closest(skip) && !hiddenParent(a,el) && FeedSieveBlocks.linkDomain(a,'web')).filter(Boolean))];
    return {id,author,text:copy,token,legacyToken,domains};
  }
  function create({hosts,signal,flush,route,forcedDisplay}){
    notices=hosts;
    forced=forcedDisplay;
    const items=new Set(),types=new WeakMap(),roots=new Map(),pending=new Map(),frames=new Map();
    const freshRoots=new WeakSet();
    const removedItems=new Set();
    let mode='',template,keywords=[],target,job,timer,prune=false,includeFrames=false,visited=0;
    const attributes=['href','src','poster','dir','data-post-id','data-author','contenteditable','aria-hidden',
      'hidden','inert','role','class','style','rel','itemprop','sandbox','data-comment-id'];
    function mounted(el){
      if(!el.isConnected)return false;
      // isConnected remains true when a site moves a row into an inaccessible tree.
      for(let root=el.getRootNode();root.host;root=root.host.getRootNode()){
        if(root.mode!=='open' || (mode && !roots.has(root)))return false;
      }
      const doc=el.ownerDocument;
      return doc===document || (includeFrames && frames.get(doc.defaultView?.frameElement)===doc);
    }
    function owner(el){
      for(let p=el;p;p=p.parentElement)if(items.has(p))return p;
    }
    function classify(el){
      if(hosts.has(el) || el.matches(pageContainer) || owner(el.parentElement) || protectedArea(el))return;
      if(el.matches(card) && safeCard(el))return 'card';
      if(el===target && point(el,true)===el)return 'selected';
      if(mode!=='rules')return;
      const group=layout(el,template);
      if(group)return group;
      if(el.matches(part) && singleItem(el))return 'part';
      if(el.childElementCount || !el.firstChild || !el.textContent.trim())return;
      if(el.matches('div,span') && (el.closest('main,[role="main"]') || el.matches('body > *,[dir="auto"],div[class*="title" i],div[class*="content" i],div[class*="text" i]')))return 'text';
      // Work from the matching leaf only when no reliable ancestor was found.
      if(el.matches('div,span,em,strong,b,i,small,section,mark,summary,td,dd,dt') && keywords.length){
        const value=FeedSieve.norm(el.textContent);
        if(value.length<=4500 && keywords.some(w=>value.includes(w)))return 'keyword';
      }
    }
    function stop(){
      clearTimeout(timer);
      job=timer=null;
      for(const observer of roots.values())observer.disconnect();
      for(const frame of frames.keys())frame.removeEventListener('load',frameLoad);
      frames.clear();
      roots.clear();
      pending.clear();
      removedItems.clear();
      items.clear();
      mode='';
      prune=false;
    }
    signal.addEventListener('abort',()=>{stop();target=null;},{once:true});
    function enqueue(el,subtree=true){
      if(!el || hosts.has(el) || !mode)return;
      // A boundary check must never downgrade a queued insertion or visibility change.
      if(subtree || !pending.has(el))pending.set(el,subtree);
      if(!timer)timer=setTimeout(drain,0);
    }
    function observe(root){
      if(roots.has(root)){enqueue(root);return;}
      const observer=new MutationObserver(mutations);
      observer.observe(root,{subtree:true,childList:true,characterData:true,attributeOldValue:true,attributeFilter:attributes});
      roots.set(root,observer);
      freshRoots.add(root);
      enqueue(root);
    }
    function frameLoad(event){
      prune=true;
      enqueue(event.target);
    }
    function discover(el){
      if(hosts.has(el))return;
      if(el.shadowRoot)observe(el.shadowRoot);
      if(includeFrames && el.localName==='iframe' && el.ownerDocument===document){
        if(!frames.has(el))el.addEventListener('load',frameLoad);
        const doc=el.contentDocument;
        const valid=doc && !el.hasAttribute('sandbox') && !protectedArea(el) &&
          (doc.URL==='about:srcdoc' || doc.URL==='about:blank' || new URL(doc.URL).origin===location.origin);
        if(frames.get(el) && frames.get(el)!==doc)prune=true;
        frames.set(el,valid?doc:null);
        if(valid)observe(doc);
      }
    }
    // A mutation inside an indexed row can change its boundary. Also revisit a
    // bounded neighbourhood when the number or structure of siblings changes.
    function neighbours(el){
      if(!el?.matches(shapeTags))return;
      for(const dir of ['previousElementSibling','nextElementSibling']){
        let peer=el;
        for(let i=0;i<4 && (peer=peer[dir]);i++)if(peer.matches('div,section'))enqueue(peer,false);
      }
    }
    // Class animations, theme changes and hover effects rarely affect boundaries.
    const relevantClass=/^(?:card|post|feed-item|author|byline|summary|comment|comments|post-content|entry-content)$/;
    function classHints(el,value){
      if(!value)return '';
      const leaf=el.localName==='div' && !el.childElementCount && /title|text|content/i.test(value);
      return (leaf?'leaf ':'')+value.split(/\s+/).filter(c=>relevantClass.test(c)).join(' ');
    }
    const oldStyle=document.createElement('div').style;
    function visibilityChanged(el,old){
      if(!/display|visibility/i.test(old) && !/display|visibility/i.test(el.getAttribute('style')))return false;
      oldStyle.cssText=old||'';
      const changed=!!invisible(oldStyle,el)!==!!invisible(el.style,el);
      oldStyle.cssText='';
      return changed;
    }
    function mutations(records){
      if(route())return;
      const classes=new Set(),styles=new Set();
      let removalBudget=128;
      for(const r of records){
        const el=r.target.nodeType===3?r.target.parentElement:r.target;
        if(!el || hosts.has(el))continue;
        if(r.attributeName==='class'){
          if(classes.has(el))continue;
          classes.add(el);
          if(classHints(el,r.oldValue)===classHints(el,el.getAttribute('class')))continue;
        }
        if(r.attributeName==='style'){
          if(styles.has(el))continue;
          styles.add(el);
          if(!visibilityChanged(el,r.oldValue))continue;
        }
        if(r.type==='childList'){
          const nodes=[...r.addedNodes,...r.removedNodes];
          if(nodes.length && nodes.every(n=>hosts.has(n)))continue;
          // Capture small removals before a recycler empties the detached subtree.
          // Only large changes and nested DOM roots require a full liveness check.
          for(const node of r.removedNodes){
            if(prune)break;
            if(node.nodeType!==1 || hosts.has(node))continue;
            const walker=document.createNodeIterator(node,NodeFilter.SHOW_ELEMENT);
            for(let n=walker.nextNode();n;n=walker.nextNode()){
              if(--removalBudget<0 || n.shadowRoot || frames.has(n)){prune=true;break;}
              if(items.has(n))removedItems.add(n);
            }
          }
          if((prune || removedItems.size) && !timer)timer=setTimeout(drain,0);
          for(const node of r.addedNodes)if(node.nodeType===1)enqueue(node);
          if(nodes.some(n=>n.nodeType===1 && n.matches('div,section'))){
            for(const peer of [r.previousSibling,r.nextSibling])if(peer?.nodeType===1 && peer.matches('div,section')){
              enqueue(peer,false);
              neighbours(peer);
            }
          }
        }
        if(el.nodeType!==1)continue;
        const block=owner(el) || el.parentElement?.closest(card+','+part);
        if(block)enqueue(block);
        else if(r.type!=='childList')enqueue(el);
        else if(el.matches(card+','+part) || (el.matches('div,span,section') && el.childElementCount<=12) ||
          !el.childElementCount)enqueue(el,false);
        if(r.type==='childList' && !block && el.matches('div,section') && el.childElementCount<=13)neighbours(el);
      }
    }
    function drain(){
      timer=null;
      if(!mode || signal.aborted || route())return;
      const changed=new Set(),removed=new Set();
      if(prune){
        prune=false;
        for(const [frame] of frames)if(!mounted(frame)){
          frame.removeEventListener('load',frameLoad);
          frames.delete(frame);
        }
        for(const [root,observer] of roots){
          if(root===document || (root.host?mounted(root.host):root.defaultView && frames.get(root.defaultView.frameElement)===root))continue;
          observer.disconnect();
          roots.delete(root);
        }
        for(const el of items)if(!mounted(el))removedItems.add(el);
      }
      for(const el of removedItems)if(!mounted(el)){
        items.delete(el);
        removed.add(el);
        if(el===target)target=null;
      }
      removedItems.clear();
      if(job && !job.root.isConnected)job=null;
      // A TreeWalker doesn't relocate its cursor after removal. Fall back to a
      // mutation-stable iterator if a recycler detached it between slices.
      if(job?.currentNode && !job.root.contains(job.currentNode))job=document.createNodeIterator(job.root,NodeFilter.SHOW_ELEMENT);
      const deadline=performance.now()+5;
      for(let i=0;i<180 && performance.now()<deadline;i++){
        if(!job){
          const root=pending.keys().next().value;
          if(!root)break;
          const subtree=pending.get(root);
          pending.delete(root);
          if(root.nodeType===1 && !mounted(root))continue;
          let covered=false;
          for(let p=root.parentElement;p;p=p.parentElement)if(pending.get(p)){covered=true;break;}
          if(covered)continue;
          // A loader beside a feed can change its sibling's layout signature.
          // Only a change of ownership requires revisiting existing descendants.
          // Added branches have their own full jobs and removals are tracked above.
          if(!subtree && !items.has(root) && !classify(root)){
            visited++;
            if(root.shadowRoot && !roots.has(root.shadowRoot))discover(root);
            continue;
          }
          // Only a fresh root has no old rows below protected elements. During
          // updates visit affected descendants so they can be unfolded again.
          job=freshRoots.delete(root)?document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT,{
            acceptNode:node=>hosts.has(node) || node.matches(skip)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
          }):document.createNodeIterator(root,NodeFilter.SHOW_ELEMENT);
        }
        const el=job.nextNode();
        if(!el){job=null;continue;}
        pending.delete(el);
        if(!mounted(el) || hosts.has(el))continue;
        visited++;
        discover(el);
        const type=classify(el);
        if(type){
          items.add(el);
          types.set(el,type);
          changed.add(el);
        }else if(items.delete(el)){
          if(el===target)target=null;
          removed.add(el);
          changed.delete(el);
        }
      }
      if(job || pending.size || prune){if(!timer)timer=setTimeout(drain,0);}
      if(changed.size || removed.size || !timer)flush({changed,removed});
    }
    function sync(next,reset=false){
      if(next!==mode || reset){
        stop();
        mode=next;
        if(mode){
          // Give a restored scroll position a head start without measuring every card.
          if(mode==='rules' && window.scrollY>0){
            for(const y of [.2,.5,.8]){
              const el=document.elementFromPoint(innerWidth/2,innerHeight*y);
              enqueue(el?.closest(card) || el?.closest(part));
            }
          }
          observe(document);
        }
      }
      if(next===false || (target && (!mounted(target) || protectedArea(target))))target=null;
      if(!mode)items.clear();
      if(target && !owner(target))items.add(target);
      return items;
    }
    function point(node,recheck=false){
      if(!node?.closest || node.matches(pageContainer) || protectedArea(node))return;
      const known=!recheck && owner(node);
      if(known)return known;
      const strong=node.closest(card);
      if(strong && safeCard(strong))return strong;
      const piece=node.closest('p,blockquote,figure,pre,h1,h2,h3,h4,h5,h6') || node.closest('a[href],img,video');
      if(piece && !piece.matches(pageContainer) && singleItem(piece))return piece;
      const leaf=node.closest('div,span,em,b,strong');
      if(leaf && !leaf.matches(pageContainer) && !leaf.childElementCount && leaf.textContent.trim())return leaf;
    }
    return {sync,owner,types,items,point,protectedArea,shape,eligible,peers,
      target(node){target=point(node);return target;},
      configure(next,words){template=next;keywords=words;},
      frames(value){includeFrames=value;},
      *frameDocuments(){
        if(!includeFrames)return;
        for(const [frame,doc] of frames)if(doc && doc===frame.contentDocument && mounted(frame) &&
            !frame.hasAttribute('sandbox') && !protectedArea(frame))yield doc;
      },
      state:()=>({mode,visited,indexed:items.size,observedRoots:roots.size,
        template:!!template,scanning:!!timer,frames:includeFrames,watching:!!mode})};
  }
  FeedSieve.webAdapter={create,read,isCard:el=>el.matches(card) && !protectedArea(el) && safeCard(el)};
})();
