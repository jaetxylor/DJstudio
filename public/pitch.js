// Two overlapping delay lines with complementary cosine envelopes.
class Transpose extends AudioWorkletProcessor {
 constructor(){
  super();this.buf=[new Float32Array(16384),new Float32Array(16384)];this.p=0;this.i=0;this.r=1
  this.port.onmessage=e=>{if(e.data==='dispose')this.done=true;else this.r=e.data}
 }
 process([src],[dest]){
  if(this.done)return false
  if(!src?.length){
   if(this.active){
    for(const channel of this.buf)channel.fill(0)
    this.p=this.i=0;this.active=false
   }
   return true
  }
  this.active=true
  const len=Math.round(.058*sampleRate)
  for(let j=0;j<dest[0].length;j++){
   let p=this.p,q=(p+.5)%1,w=.5-.5*Math.cos(p*2*Math.PI),i=this.i
   for(let c=0;c<dest.length;c++){
    let b=this.buf[c],v=(src[c]||src[0])[j]
    b[i]=v
    if(Math.abs(this.r-1)<.0001){dest[c][j]=v;continue}
    const x=16384+i-2-p*len,y=16384+i-2-q*len,a=Math.floor(x),z=Math.floor(y)
    dest[c][j]=w*(b[a&16383]*(1-x+a)+b[(a+1)&16383]*(x-a))+(1-w)*(b[z&16383]*(1-y+z)+b[(z+1)&16383]*(y-z))
   }
   this.i=(i+1)&16383;this.p=(1+p+(1-this.r)/len)%1
  }
  return true
 }
}
registerProcessor('transpose',Transpose)
