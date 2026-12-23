(() => {
  'use strict';
  const {t}=FeedSieveI18n;
  FeedSieve.webPicker=({web,hosts,rows,signal,notify,explain,preview,save})=>{
    let session;
    function close(){
      const current=session;
      session=null;
      current?.abort();
    }
    signal.addEventListener('abort',close,{once:true});
    function open(action){
      close();
      session=new AbortController();
      const {signal}=session;
      const previous=document.activeElement;
      const host=document.createElement('div');
      hosts.add(host);
      host.setAttribute('data-feedsieve-picker','');
      host.style.cssText='all:initial!important;position:fixed!important;inset:auto 12px 18px 12px!important;z-index:2147483647!important;pointer-events:none!important';
      const root=host.attachShadow({mode:'closed'});
      root.innerHTML=`<style>
        section{box-sizing:border-box;margin:auto;width:min(480px,100%);padding:14px 16px;border-radius:14px;
          font:14px/1.5 system-ui,sans-serif;color:#143d34;background:#fff;box-shadow:0 4px 28px #122f2940;
          border:1px solid #a7cec3;pointer-events:auto}
        b{color:#08604d} p{margin:5px 0 10px} div{display:flex;flex-wrap:wrap;gap:6px}
        button{border:0;border-radius:8px;background:#e6f4ef;color:#075846;cursor:pointer;padding:7px 10px;font:inherit}
        button:first-child{background:#08604d;color:white}button:disabled{opacity:.45;cursor:default}
        button:focus-visible{outline:3px solid #52bd9b;outline-offset:2px}
        @media(prefers-color-scheme:dark){section{background:#173631;color:#fff}b{color:#9ce4cc}}
        </style><section role="dialog" aria-labelledby="title"><b id="title">FeedSieve</b>
        <p role="status"></p><div></div></section>`;
      const status=root.querySelector('p');
      function button(label,handler){
        const el=document.createElement('button');
        el.textContent=label;
        el.onclick=e=>{if(e.isTrusted)handler();};
        root.querySelector('div').append(el);
        return el;
      }
      const marks=new Map();
      function clear(){
        for(const [el,old] of marks){
          if(el.style.outline===old.applied)el.style.setProperty('outline',old.value,old.priority);
        }
        marks.clear();
      }
      function mark(el,color){
        const old={value:el.style.outline,priority:el.style.getPropertyPriority('outline')};
        el.style.setProperty('outline','3px solid '+color,'important');
        old.applied=el.style.outline;
        marks.set(el,old);
      }
      // The site may replace the document root or remove extension overlays.
      // Stop intercepting clicks even if no button or Escape was pressed.
      const mounted=new MutationObserver(()=>{
        if(!host.isConnected)close();
      });
      signal.addEventListener('abort',()=>{
        mounted.disconnect();
        clear();
        host.remove();
        if(previous?.isConnected)previous.focus?.({preventScroll:true});
      },{once:true});
      let choices=[],index=0,signature;
      function* nearby(el){
        yield el;
        let left=el.previousElementSibling,right=el.nextElementSibling;
        for(let i=0;i<200 && (left || right);i++){
          if(left){yield left;left=left.previousElementSibling;}
          if(right){yield right;right=right.nextElementSibling;}
        }
      }
      function show(){
        clear();
        const el=choices[index];
        smaller.disabled=index<=0;
        larger.disabled=index>=choices.length-1;
        confirm.disabled=true;
        if(!el){
          status.textContent=t('未找到安全的重复结构，请点击另一条内容。');
          return;
        }
        signature=web.shape(el);
        let count=0,hits=0;
        // A preview is local to the clicked list. Bound work even for very long lists.
        for(const candidate of nearby(el)){
          if(marks.size>=80)break;
          if(web.shape(candidate)!==signature || web.protectedArea(candidate) || !web.eligible(candidate))continue;
          const hit=preview(candidate);
          if(hit)hits++;
          mark(candidate,hit?'#dc7837':'#12aa85');
          count++;
        }
        status.textContent=t('预览 {0} 条，本站屏蔽词命中 {1} 条。橙色表示命中。',count,hits);
        confirm.disabled=count<2;
        if(!confirm.disabled)confirm.focus({preventScroll:true});
      }
      const confirm=button(t('保存模板'),async()=>{
        const el=choices[index];
        if(!el?.isConnected || web.protectedArea(el) || !web.eligible(el) || web.shape(el)!==signature || !web.peers(el,signature,1)){
          status.textContent=t('页面已变化，请重新点选。');
          return;
        }
        confirm.disabled=true;
        const saved=await save(signature);
        if(signal.aborted)return;
        if(saved){
          close();
          notify(t('已保存识别模板'));
        }else{
          status.textContent=t('未能保存，请重试。');
          confirm.disabled=false;
        }
      });
      const smaller=button(t('缩小范围'),()=>{index--;show();});
      const larger=button(t('扩大范围'),()=>{index++;show();});
      const cancel=button(t('关闭'),close);
      document.documentElement.append(host);
      mounted.observe(document,{childList:true});
      mounted.observe(document.documentElement,{childList:true});
      const documents=[document,...web.frameDocuments()];
      for(const el of [confirm,smaller,larger]){
        el.hidden=action!=='pick';
        el.disabled=true;
      }
      cancel.focus({preventScroll:true});
      const escape=e=>{
        if(e.isTrusted && e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
      };
      for(const doc of documents){
        doc.defaultView.addEventListener('pagehide',close,{signal});
        doc.defaultView.addEventListener('keydown',escape,{capture:true,signal});
      }
      if(action==='highlight'){
        for(const el of web.items){
          if(marks.size>=100)break;
          if(documents.includes(el.ownerDocument) && !el.hasAttribute('data-feedsieve-folded'))mark(el,'#12aa85');
        }
        status.textContent=t('已标出 {0} 个未折叠内容块（最多 100 个）。',marks.size);
        return;
      }
      status.textContent=action==='pick'?t('点击列表中的一条内容，预览相似条目。按 Esc 取消。'):t('点击要检查的内容，按 Esc 退出。');
      const select=event=>{
        if(!event.isTrusted || event.composedPath().includes(host))return;
        if(event.currentTarget!==window && ![...web.frameDocuments()].includes(event.currentTarget.document)){
          close();
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        const el=event.composedPath()[0];
        if(!el?.closest || web.protectedArea(el)){
          clear();
          choices=[];
          confirm.disabled=smaller.disabled=larger.disabled=true;
          status.textContent=t('这里是受保护区域。');
          return;
        }
        if(action==='inspect'){
          const row=rows.get(web.owner(el));
          status.textContent=explain(row);
          return;
        }
        choices=[];
        for(let p=el;p && !p.matches('body,main,html');p=p.parentElement){
          if(web.eligible(p) && web.peers(p,web.shape(p),1))choices.push(p);
        }
        index=0;
        show();
      };
      for(const doc of documents)doc.defaultView.addEventListener('click',select,{capture:true,signal});
    }
    return {open,close,forget:()=>save(null)};
  };
})();
