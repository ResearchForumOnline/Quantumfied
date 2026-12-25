'use strict';
// One CPU forward pass. Only the ten named next tokens can be emitted.
// The weights are signed five-bit values stored as ZMath V14 words.
function localGuide(meta,bytes,alphabet){
 const D=meta.dim,H=meta.heads,K=D/H,lookup=new Int8Array(65536).fill(-100);
 const vocab=new Map(meta.tokens.map((x,i)=>[x,i]));
 const w={};let pos=0,total=0;
 if(alphabet.length!==31)throw Error('Incomplete V14 dictionary');
 for(const [a,x] of alphabet){
  if(a < -15||a>15||x<0||x>16383||lookup[x]!==-100)throw Error('Invalid V14 dictionary');
  lookup[x]=a
 }
 for(const [name,r,c] of meta.arrays){
  const scale=new Float32Array(bytes.buffer,bytes.byteOffset+pos,r);pos+=r*4;
  const words=new Uint16Array(bytes.buffer,bytes.byteOffset+pos,r*c);pos+=r*c*2;
  const data=new Int8Array(r*c);total+=data.length;
  for(let i=0;i<data.length;i++){
   const v=lookup[words[i]];
   if(v===-100)throw Error('Invalid V14 model word');
   data[i]=v
  }
  if(!scale.every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid row scale');
  w[name.split('.weight')[0]]={data,scale,r,c}
 }
 if(bytes.length!==pos||total!==meta.parameters)throw Error('Model size mismatch');
 function row(a,x){const y=new Float32Array(a.c);for(let i=0;i<y.length;i++)y[i]=a.scale[x]*a.data[x*a.c+i];return y}
 function add(a,b){for(let i=0;i<a.length;i++)a[i]+=b[i];return a}
 function norm(x){
  let avg=0,s=0;for(let v of x)avg+=v;avg/=x.length;
  for(let v of x)s+=(v-avg)**2;
  const r=1/Math.sqrt(s/x.length+1e-5);return x.map(v=>(v-avg)*r)
 }
 function linear(a,x,n=a.r,first=0){
  const y=new Float32Array(n),data=a.data;
  for(let i=0;i<n;i++){
   let sum=0,z=(first+i)*a.c;
   for(let j=0;j<x.length;j++)sum+=x[j]*data[z+j];
   y[i]=sum*a.scale[i+first]
  }
  return y
 }
 function softmax(a){
  const peak=Math.max(...a);let total=0;
  for(let i=0;i<a.length;i++){a[i]=Math.exp(a[i]-peak);total+=a[i]}
  for(let i=0;i<a.length;i++)a[i]/=total;
  return a
 }
 function attend(qkv,i){
  const v=new Float32Array(D);
  for(let h=0;h<H;h++){
   const p=new Float32Array(i+1),start=K*h,end=start+K;
   for(let j=0;j<=i;j++){
    let s=0;for(let k=start;k<end;k++)s+=qkv[i][k]*qkv[j][D+k];
    p[j]=s/Math.sqrt(K)
   }
   softmax(p);
   for(let j=0;j<=i;j++)for(let k=start;k<end;k++)v[k]+=p[j]*qkv[j][D*2+k]
  }
  return v
 }
 return input=>{
  const words=input.toLowerCase().match(/[a-z0-9]+/g)||[];
  const known=words.filter(s=>vocab.has(s));
  if(known.length===0||known.length>meta.context-2||known.length/words.length<.25)return {choice:'other',score:0};
  const tokens=[1,...known.map(s=>vocab.get(s)),2];
  let x=tokens.map((id,i)=>add(row(w.embedding,id),row(w.pos,i)));
  for(let l=0;l<meta.layers;l++){
   const b=k=>w['blocks.'+l+'.'+k];
   const qkv=x.map(v=>linear(b('qkv'),norm(v)));
   x=x.map((v,i)=>{
    if(l===meta.layers-1&&i+1!==x.length)return v;
    const u=add(v,linear(b('out'),attend(qkv,i)));
    return add(u,linear(b('down'),linear(b('up'),norm(u)).map(t=>Math.max(0,t))))
   })
  }
  const scores=softmax(linear(w.head,norm(x[x.length-1]),meta.actions.length,4));
  const score=Math.max(...scores),choice=meta.actions[scores.indexOf(score)];
  return {score,choice}
 }
}
if(typeof module!=='undefined')module.exports=localGuide;
