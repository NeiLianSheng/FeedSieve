(() => {
  // Partition by hostname so a tab reads only the buckets for its own suffixes.
  const bucket=host=>{
    let n=0;
    for(const c of host)n=(n*31+c.charCodeAt(0))&63;
    return 'agBucket'+n;
  };
  function empty(){
    const data={agCommon:[],agCount:0};
    for(let i=0;i<64;i++)data['agBucket'+i]={};
    return data;
  }
  const literal=/^[.#][a-zA-Z_][a-zA-Z0-9_-]{1,99}$/;
  function compile(generic,specific){
    const data=empty(),common=new Set();
    for(const line of generic.split(/\r?\n/)){
      if(line.startsWith('##') && literal.test(line.slice(2)))common.add(line.slice(2));
    }
    if(!common.size || common.size>1500)throw Error('Unexpected generic list');
    data.agCommon=[...common];
    data.agCount=common.size;
    for(const line of specific.split(/\r?\n/)){
      if(line.length>4096)continue;
      const match=line.match(/^([a-z0-9.,-]+)(#@?#)(.+)$/i);
      if(!match || !literal.test(match[3]))continue;
      const value=(match[2]==='#@#'?'!':'')+match[3];
      for(const host of match[1].toLowerCase().split(',')){
        if(!host.includes('.') || host.length>253 || host.includes('..'))continue;
        const list=data[bucket(host)][host]??=[];
        if(list.includes(value))continue;
        if(++data.agCount>40000 || list.length>=500)throw Error('Unexpected site list');
        list.push(value);
      }
    }
    return data;
  }
  function forHost(host){
    const names=host.split('.'),suffixes=[];
    for(let i=0;i<names.length-1;i++)suffixes.push(names.slice(i).join('.'));
    const keys=[...new Set(['agCommon',...suffixes.map(bucket)])];
    function rules(data){
      const all=new Set(data.agCommon||[]),exceptions=[];
      for(const host of suffixes){
        for(const s of data[bucket(host)]?.[host]||[]){
          if(s.startsWith('!'))exceptions.push(s.slice(1));
          else all.add(s);
        }
      }
      for(const item of exceptions)all.delete(item);
      return all;
    }
    const youtube=/^(?:www\.)?youtube\.com$/.test(host);
    // Match the ad unit, never the localized text of a title or a creator disclosure.
    const units=youtube?'ytd-ad-slot-renderer,ytd-promoted-video-renderer,ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer':'';
    function sponsoredCard(el){
      if(!el.closest('ytd-rich-grid-renderer,ytd-search,ytd-item-section-renderer') ||
        el.closest('#movie_player,ytd-player,ytd-watch-metadata,ytd-comments') || el.parentElement?.closest(units))return;
      const card=el.closest('ytd-rich-item-renderer');
      return card && !card.querySelector('ytd-rich-grid-media,ytd-video-renderer,yt-lockup-view-model')?card:el;
    }
    return {keys,rules,units,sponsoredCard};
  }
  // The store build opts in to rule downloads from Settings.
  globalThis.FeedSieveAds={compile,empty,forHost,autoDefault:true};
})();
