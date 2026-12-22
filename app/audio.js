import p0 from "./wave/0.json"
import p1 from "./wave/1.json"
import p2 from "./wave/2.json"
import p3 from "./wave/3.json"
export const catalog=[
 ['Solar Drift','Kairo',124,'Melodic House','8A',6,2,p0],
 ['Afterglow','Nami',128,'Progressive House','9A',8,1,p1],
 ['Night Signal','Vela',126,'Deep House','8A',7,3,p2],
 ['Phase Shift','Oryn',132,'Techno','10A',9,4,p3]
].map(([name,artist,bpm,genre,key,energy,rank,peaks],id)=>({id,name,artist,bpm,genre,key,energy,rank,peaks,duration:15360/bpm}))
export const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x))
const change=(p,v,c,t=.012)=>{p.cancelScheduledValues(c.currentTime);p.setTargetAtTime(v,c.currentTime,t)}
export const mod=(n,d)=>((n%d)+d)%d
export function analyze(buffer){
 const s=buffer.getChannelData(0),rate=buffer.sampleRate,step=Math.round(rate/200)
 const peaks=[],e=[],jumps=[]
 let max=0
 for(let n=0;n<1400;n++){
  let pk=0
  for(let i=Math.floor(n*s.length/1400);i<(n+1)*s.length/1400;i+=4)pk=Math.max(pk,Math.abs(s[i]||0))
  peaks.push(pk);max=Math.max(max,pk)
 }
 let lp=0
 for(let j=0;j<s.length-step&&j<rate*100;j+=step){
  let ener=0
  for(let k=0;k<step;k++){lp+=.022*(s[j+k]-lp);ener+=lp*lp}
  e.push(Math.sqrt(ener));jumps.push(Math.max(0,e.at(-1)-(e.at(-4)||0)))
 }
 let best=0,bpm=120
 for(let b=70;b<=180;b+=.25){
  let score=0,lag=rate*60/(step*b)
  for(let i=Math.ceil(lag*2);i<jumps.length;i++){
   const pos=i-lag,m=Math.floor(pos)
   score+=jumps[i]*(jumps[m]*(m+1-pos)+jumps[m+1]*(pos-m)+.5*jumps[Math.round(i-lag*2)])
  }
  if(b>92&&b<150)score*=1.1
  if(score>best){best=score;bpm=b}
 }
 let phase=0,top=0,period=60*rate/(bpm*step)
 for(let p=0;p<period;p++){
  let sum=0
  for(let j=p;j<jumps.length-1;j+=period)sum+=jumps[Math.round(j)]
  if(sum>top){top=sum;phase=Math.max(0,(p-2)*step/rate)}
 }
 return {bpm,phase,peaks:peaks.map(p=>p/(max||1)),duration:buffer.duration}
}
class Deck{
 constructor(bus,i){
  this.bus=bus;this.i=i;this.track=catalog[i];this.offset=0;this.started=0;this.rate=1;this.cue=0
  this.high=0;this.mid=0;this.low=0;this.filter=0;this.pitch=0;this.volume=.82;this.size=4
 }
 get c(){return this.bus.c}
 get other(){return this.bus.decks[1-this.i]}
 get bpm(){return this.rate*this.track.bpm}
 get dur(){return this.track.duration}
 get playing(){return !!this.source}
 get time(){
  let pos=this.offset+(this.playing?(this.c.currentTime-this.started)*this.rate:0)
  if(this.loop&&pos>=this.loop.end)pos=this.loop.start+mod(pos-this.loop.start,this.loop.end-this.loop.start)
  return mod(pos,this.dur)
 }
 get beat(){return (this.time-(this.track.phase||0))*this.track.bpm/60}
 connect(){
  const c=this.c
  this.input=c.createGain()
  this.nodes={}
  let node=this.input
  for(let [k,f,type] of [['high',6000,'highshelf'],['mid',1050,'peaking'],['low',200,'lowshelf'],['hp',18,'highpass'],['lp',21000,'lowpass']]){
   const a=c.createBiquadFilter();a.type=type;a.frequency.value=f;a.Q.value=type==='peaking'?.65:-2
   node.connect(a);node=a;this.nodes[k]=a
  }
  this.head=c.createGain();this.head.gain.value=0;node.connect(this.head);if(this.bus.headphones)this.head.connect(this.bus.headphones)
  this.channel=c.createGain();node.connect(this.channel)
  this.meter=c.createAnalyser();this.meter.fftSize=512;this.channel.connect(this.meter)
  this.fade=c.createGain();this.meter.connect(this.fade);this.fade.connect(this.bus.master)
  this.apply()
 }
 apply(){
  if(!this.channel)return
  const c=this.c
  for(const k of ['low','mid','high'])change(this.nodes[k].gain,this[k],c)
  change(this.nodes.hp.frequency,18*Math.pow(430,Math.max(0,this.filter)),c)
  change(this.nodes.lp.frequency,Math.min(21000,c.sampleRate*.49)*Math.pow(.009,Math.max(0,-this.filter)),c)
  change(this.channel.gain,this.volume,c)
  change(this.fade.gain,this.i?Math.sin(this.bus.cross*Math.PI/2):Math.cos(this.bus.cross*Math.PI/2),c)
  change(this.head.gain,this.monitor?.72:0,c)
  if(this.shifter)this.shifter.port.postMessage(2**(this.pitch/12))
 }
 setRate(rate){
  this.offset=this.time;this.started=this.c?.currentTime||0;this.rate=clamp(rate,.65,1.45)
  if(this.source)this.source.playbackRate.value=this.rate
 }
 sync(){
  this.synced=true;this.other.synced=false;this.setRate(this.other.bpm/this.track.bpm)
  if(this.playing&&this.other.playing)this.align()
 }
 align(){
  const beats=Math.floor(this.beat)+mod(this.other.beat,1)
  this.seek(beats*60/this.track.bpm+(this.track.phase||0))
 }
 async toggle(){
  if(this.source||this.pending){this.stop();return}
  const id=this.pending={}
  try{
   await this.bus.unlock()
   const buf=await this.bus.decode(this.track)
   if(this.pending!==id)return
   this.buffer=buf
   if(this.synced&&this.other.playing){this.setRate(this.other.bpm/this.track.bpm);this.align()}
   this.run()
  }finally{if(this.pending===id)this.pending=null}
 }
 run(){
  const c=this.c,s=c.createBufferSource(),g=c.createGain();s.buffer=this.buffer;s.playbackRate.value=this.rate
  s.loop=true;s.loopStart=this.loop?.start||0;s.loopEnd=this.loop?.end||Math.min(this.dur,s.buffer.duration)
  g.gain.value=0;g.gain.linearRampToValueAtTime(1,c.currentTime+.006)
  s.connect(g);g.connect(this.shifter||this.input);this.env=g;this.started=c.currentTime;this.source=s
  s.start(0,this.offset)
 }
 stop(){
  this.pending=null
  if(this.source){
   this.offset=this.time;const c=this.c,g=this.env
   change(g.gain,0,c,.003);this.source.stop(c.currentTime+.02)
   this.source.onended=()=>g.disconnect();this.source=null
  }
 }
 seek(t){
  const run=this.playing;this.stop();this.offset=clamp(t,0,this.dur-.001)
  if(this.loop&&(t<this.loop.start||t>=this.loop.end))this.loop=null
  if(run)this.run()
 }
 toggleLoop(){
  if(this.loop){this.offset=this.time;this.started=this.c?.currentTime||0;this.loop=null}
  else{
   const len=this.size*60/this.track.bpm
   let start=clamp(Math.floor(this.beat)*60/this.track.bpm+(this.track.phase||0),0,Math.max(0,this.dur-len))
   this.loop={start,end:Math.min(this.dur,start+len)}
  }
  if(this.source){this.source.loopStart=this.loop?.start||0;this.source.loopEnd=this.loop?.end||this.dur}
 }
 enablePitch(){
  this.shifter=new AudioWorkletNode(this.c,'transpose',{outputChannelCount:[2]})
  this.shifter.connect(this.input)
  if(this.playing){this.env.disconnect();this.env.connect(this.shifter)}
 }
 updateTags(patch){
  if(this.track.bpm!==patch.bpm)this.synced=this.other.synced=false
  this.track={...this.track,...patch}
 }
 load(track){
  if(this.bus.live&&track.private)throw Error('End the live room before loading a private track.')
  this.stop()
  // Discard any filter and pitch memory when leaving a private source.
  if(this.track.private&&this.channel){
   const hadPitch=!!this.shifter
   this.shifter?.disconnect();this.shifter?.port.postMessage('dispose')
   this.shifter=null
   this.input.disconnect();this.head.disconnect();this.fade.disconnect()
   this.connect()
   if(hadPitch)this.enablePitch()
  }
  this.offset=this.pitch=this.cue=0;this.rate=1;this.track=track;this.pads=[];this.buffer=null;this.loop=null
  this.synced=this.other.synced=false;this.apply()
 }
}
export class Studio{
 constructor(){
  this.decks=[new Deck(this,0),new Deck(this,1)];this.cross=.5;this.volume=.78;this.cache=new Map()
 }
 async unlock(){
  if(!this.c){
   const c=this.c=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'})
   this.master=c.createGain();this.master.gain.value=this.volume
   const limit=c.createDynamicsCompressor()
   Object.assign(limit.threshold,{value:-4});limit.ratio.value=14;limit.attack.value=.002;limit.release.value=.14;limit.knee.value=4
   this.master.connect(limit);this.out=c.createAnalyser();this.out.fftSize=512;limit.connect(this.out)
   this.out.connect(c.destination)
   try{this.headphones=c.createMediaStreamDestination?.()}catch{this.headphones=null}
   this.decks.forEach(d=>d.connect())
   this.pitchReady=c.audioWorklet?.addModule('/pitch.js').then(()=>{
    for(const d of this.decks){
     d.enablePitch()
    }
   }).catch(()=>{})
  }
  await this.c.resume()
 }
 async decode(t){
  if(t.local)return t.local
  if(!this.cache.has(t.id)){
   this.cache.set(t.id,fetch('/music/'+t.id+'.mp3').then(r=>{if(!r.ok)throw Error('Track unavailable. Try again.');return r.arrayBuffer()}).then(a=>this.c.decodeAudioData(a)).catch(err=>{this.cache.delete(t.id);throw err}))
   if(this.cache.size>2)for(const id of this.cache.keys())if(!this.decks.some(d=>d.track.id===id))this.cache.delete(id)
  }
  return this.cache.get(t.id)
 }
 setCross(n){this.cross=clamp(n);this.decks.forEach(d=>d.apply())}
 setVolume(n){this.volume=n;if(this.c)change(this.master.gain,n,this.c)}
 async sink(id){
  await this.unlock()
  if(!this.headphones)throw Error("Separate output unavailable")
  if(!this.audio){this.audio=new Audio();this.audio.srcObject=this.headphones.stream}
  await this.audio.setSinkId(id);await this.audio.play();this.hasCue=true
 }
}
