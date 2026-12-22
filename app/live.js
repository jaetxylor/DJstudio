import {beginCapture,createListener} from './stream.js'
export const defaultShow={venue:'zouk',lights:true,lasers:true,smoke:false,led:true,reactive:true,hue:'#438cff',look:0}
async function api(body,keepalive=false){
 const result=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive,signal:globalThis.AbortSignal?.timeout?.(9000)})
 if(!result.headers.get('content-type')?.includes('json'))throw Error('Can’t reach the room. Check your connection.')
 const value=await result.json()
 if(!result.ok){const e=Error(value.error);e.closed=result.status===410;throw e}
 return value
}
const samples=new Float32Array(512)
export function meta(bus,delay=0){
 const [a,b]=bus.decks,lead=(b.playing&&(!a.playing||bus.cross>.5))?b:a
 let rms=0
 if(bus.out){
  bus.out.getFloatTimeDomainData(samples)
  for(const n of samples)rms+=n*n
 }
 const level=Math.min(1,Math.sqrt(rms/512)*4)
 const playing=bus.decks.filter(d=>d.playing&&(d.i?bus.cross>.01:bus.cross<.99))
 return {show:{...bus.show},call:bus.call?.end>Date.now()?{text:bus.call.text,left:Math.ceil((bus.call.end-Date.now())/1000)}:null,
  bpm:lead.bpm,beat:lead.beat-delay*lead.bpm/60,level,track:playing.map(d=>d.track.name).join('  ×  ')||'Waiting for the DJ'}
}
export const dj={id:'dj',role:'dj',color:'#df9dff',name:'DJ',x:0,z:0}
export const reaction={dance:'Dance',jump:'Jump',wave:'Wave',cheer:'Cheer',hands:'Hands up'}
// The beat you hear right now. Guests get it a few times per second, so count on between updates.
export function heard(room){
 const m=room.frame
 return (m?.beat||0)+(room.frameTime?Math.min(.5,(performance.now()-room.frameTime)/1000)*(m?.bpm||120)/60:0)
}
export async function connect(bus,options,update,ended){
 const host=!options.code
 if(!host&&bus.appearance!=null)options={...options,look:bus.appearance}
 if(host&&bus.decks.some(d=>d.track.private))throw Error('Load studio tracks on both decks before going live. Your uploads stay on this device.')
 if(host)bus.live=true
 // Request audio within the click event. A mobile browser can keep resume()
 // pending while a native sheet is open. Let the listener enter and resume
 // from inside the room instead of leaving the join button spinning forever.
 let audioTimer
 try{
  const unlocking=bus.unlock()
  await Promise.race([unlocking,new Promise(resolve=>{audioTimer=setTimeout(resolve,1300)})])
  if(!bus.out)throw Error('Audio is unavailable. Open this link in Safari or Chrome.')
 }catch(e){bus.live=false;throw e}finally{clearTimeout(audioTimer)}
 let auth
 try{auth=await api(host?{op:'create'}:{...options,op:'join'})}catch(e){bus.live=false;throw e}
 const room={host,look:bus.appearance??auth.slot,code:auth.code,slot:auth.slot,people:[dj],frame:null,locked:false,active:true,status:host?'live':'buffering',events:[],received:0}
 let heartbeat,lastAudio=Date.now(),pinging=false
 let cleanup,timer,latest=0,stamp=0,lastGood=Date.now(),inFlight=0,vol,action=null,move,answer,tap,seen=new Set()
 function leave(reason){
  if(!room.active)return
  room.active=false;bus.live=false;cleanup?.();clearTimeout(timer)
  clearInterval(heartbeat)
  window.removeEventListener('pagehide',hide)
  window.removeEventListener('pageshow',wake)
  document.removeEventListener('visibilitychange',visibility)
  bus.c.removeEventListener('statechange',stateChange)
  api({...auth,op:host?'end':'leave'},true).catch(()=>{})
  ended(reason)
 }
 // Only the host can renew a room. Keep it reachable when audio capture
 // pauses (for example while copying a link into a messaging app).
 async function ping(keepalive=false){
  if(!host||!room.active||pinging)return
  pinging=true
  try{members(await api({...auth,op:'ping'},keepalive))}
  catch(e){failure(e)}finally{pinging=false}
 }
 function hide(e){
  if(e.persisted){ping(true);return}
  leave()
 }
 function stateChange(){
  if(!room.active)return
  if(host&&bus.c.state!=='running'){room.status='paused';ping(true)}
  update()
 }
 function wake(){
  if(!room.active||document.hidden)return
  lastGood=Date.now()
  if(bus.c.state!=='running')bus.unlock().catch(()=>{})
  if(host)ping()
  else room.pollNow?.()
  stateChange()
 }
 function visibility(){if(document.hidden)ping(true);else wake()}
 room.leave=()=>leave()
 window.addEventListener('pagehide',hide)
 window.addEventListener('pageshow',wake)
 document.addEventListener('visibilitychange',visibility)
 bus.c.addEventListener('statechange',stateChange)
 function failure(e){
  if(!room.active)return
  if(e.closed||Date.now()-lastGood>(host?600000:30000))return leave(e.closed?e.message:'Room disconnected. Check your connection and rejoin.')
  if(Date.now()-lastGood>2200){room.status='stalled';update()}
 }
 function members(res){
  lastGood=Date.now()
  if(res.now<stamp||!room.active)return
  stamp=res.now
  room.people=[dj,...res.people.map(p=>({...p,id:'g'+p.slot,role:'guest',color:p.slot===1?'#53ffdc':'#ff985b',until:Date.now()+(p.until-res.now)}))]
  room.cam=res.cam&&{...res.cam,end:Date.now()+res.cam.left,restEnd:Date.now()+res.cam.rest}
  room.events=room.events.filter(ev=>ev.expires>Date.now())
  for(const p of res.people){
   const id=p.slot+':'+p.until
   if(p.until>res.now&&p.action&&!seen.has(id)){
    seen.add(id);room.events=[{id,name:p.name,action:p.action,expires:Date.now()+3300},...room.events].slice(0,3)
   }
  }
  if(seen.size>100)seen.clear()
  if(host)room.status=bus.c.state!=='running'||Date.now()-lastAudio>4000?'paused':'live'
  update()
 }
 if(host){
  heartbeat=setInterval(()=>{
   if(Date.now()-lastAudio>4000||Date.now()-lastGood>4000)ping()
  },6000)
  room.manage=async(op,target,value)=>{
   const r=await api({...auth,op,target,value});if(op==='lock')room.locked=value;members(r)
  }
  try{
   cleanup=await beginCapture(bus.c,bus.out,async(seq,data)=>{
    if(!room.active||inFlight>5)return
    lastAudio=Date.now();inFlight++
    try{members(await api({...auth,op:'push',seq,data,meta:meta(bus,.4)}))}catch(e){failure(e)}finally{inFlight--}
   })
  }catch(e){leave();throw e}
 }else{
  bus.decks.forEach(d=>d.stop())
  vol=bus.c.createGain()
  const meter=room.meter=bus.c.createAnalyser()
  meter.fftSize=1024;vol.connect(meter);meter.connect(bus.c.destination)
  room.volume=.82;vol.gain.value=room.volume
  room.adjust=n=>{room.volume=n;vol.gain.setTargetAtTime(n,bus.c.currentTime,.015);update()}
  const listener=createListener(bus.c,vol,m=>{
   if(!m||!room.active)return
   room.frame=m;room.frameTime=performance.now();room.status='live';update()
  })
  cleanup=()=>{listener.close();vol.disconnect();meter.disconnect()}
  room.react=a=>{action=a;pollNow()}
  room.answer=a=>{answer=a;pollNow()}
  room.five=()=>{tap=heard(room);pollNow()}
  const bound=v=>Math.min(1,Math.max(-1,v))
  room.moveTo=p=>{move={x:bound(p.x),z:bound(p.z)};pollNow()}
  room.walk=(x,z)=>{
   if(room.stroll)return room.stroll(x,z)
   const p=move||room.people.find(p=>p.slot===room.slot)
   if(!p)return
   move={x:bound(p.x+x),z:bound(p.z+z)};pollNow()
  }
  let busy=false
  room.pollNow=pollNow
  function pollNow(){if(room.active&&!busy){clearTimeout(timer);poll()}}
  async function poll(){
   if(!room.active)return
   const start=performance.now(),a=action,pos=move,cam=answer,five=tap
   action=null;move=null;answer=tap=undefined;busy=true
   try{
    const res=await api({...auth,op:'listen',look:room.look,after:Math.max(0,latest-1),action:a,move:pos,cam,five})
    if(!room.active)return
    if(res.packets.some(p=>p.seq>latest))lastAudio=Date.now()
    listener.push(res.packets)
    for(const p of res.packets)latest=Math.max(latest,p.seq)
    room.received=latest;room.status=Date.now()-lastAudio>4000?'waiting':listener.status;members(res)
   }catch(e){answer??=cam;failure(e)}
   finally{busy=false;if(room.active)timer=setTimeout(poll,action||move||tap!=null?0:Math.max(50,300-(performance.now()-start)))}
  }
  poll()
 }
 return room
}
