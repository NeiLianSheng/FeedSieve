// SentencePiece-style Unigram Viterbi. Compact UTF-8 dictionary with exact collision checks.
export function tokenizer(buffer){
  const [count,capacity]=new Uint32Array(buffer,0,2);
  const slots=new Uint32Array(buffer,8,capacity);
  const offsets=new Uint32Array(buffer,8+capacity*4,count+1);
  const scores=new Float32Array(buffer,offsets.byteOffset+offsets.byteLength,count);
  const bytes=new Uint8Array(buffer,scores.byteOffset+scores.byteLength);
  const encoder=new TextEncoder();
  function pieces(word){
    const input=encoder.encode('▁'+word), n=input.length;
    const best=new Float64Array(n+1).fill(-Infinity), prev=new Uint16Array(n+1), ids=new Uint32Array(n+1);
    best[0]=0;
    for(let i=0;i<n;i++){
      if(best[i]===-Infinity)continue;
      const end=i+(input[i]<128?1:input[i]<224?2:input[i]<240?3:4);
      let h=2166136261;
      for(let j=i;j<Math.min(n,i+48);j++){
        h=Math.imul(h^input[j],16777619);
        if(j+1<end || (input[j+1]&192)===128)continue;
        let k=h&(capacity-1),id=-1;
        while(slots[k]){
          const t=slots[k]-1;
          if(offsets[t+1]-offsets[t]===j+1-i){
            let p=i;
            while(p<=j && bytes[offsets[t]+p-i]===input[p])p++;
            if(p>j){id=t;break;}
          }
          k=(k+1)&(capacity-1);
        }
        if(id<0 && j+1!==end)continue;
        const score=best[i]+(id<0?-30.365:scores[id]);
        if(score>best[j+1]){
          best[j+1]=score;prev[j+1]=i;ids[j+1]=id<0?3:id;
        }
      }
    }
    const out=[];
    for(let i=n;i;i=prev[i])out.push(ids[i]);
    return out.reverse();
  }
  return text=>{
    const ids=[0];
    for(const word of text.normalize('NFKC').trim().split(/\s+/u)){
      if(!word)continue;
      ids.push(...pieces(word));
      if(ids.length>95)return null; // Never compare only a prefix.
    }
    if(ids.length===1 || ids.includes(3))return null;
    ids.push(2);
    return ids;
  };
}
