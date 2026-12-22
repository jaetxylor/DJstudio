import {useState,useRef,useEffect} from 'react'
import {Volume2,Users,LogOut,Copy,Lock,LockOpen,AudioLines,Radio,Hand,HandMetal,ScanLine,Flashlight,Wind,Timer,Monitor,Mic2,Music2,ThumbsUp,ChevronsUp,ChevronDown,ChevronLeft,ChevronUp,ChevronRight,VolumeX,UserMinus,Settings2,Waypoints,Camera,AudioWaveform,Activity,PartyPopper,Headphones,Sun,Check,Play} from 'lucide-react'
import {dj,heard,meta,reaction} from './live'
import {inviteLink,parseInvite} from './invite.js'
import {rooms,acts,ShowControls,FloorControls,useStageScreen,StageTray} from './venue-ui'
import {SlidersHorizontal,Share2,X,Pause,Smile} from 'lucide-react'
import {catalog} from './audio'
import './room-hud.css'
const names=['Kai','Noa','Zane','Mia','Ash','Rae']
const lookImage=n=>'/models/look-'+(Number.isInteger(n)&&n>=0&&n<6?n:0)+'.webp'
const Face=({i,on})=><><img alt="" src={lookImage(i)}/><span>{names[i]}{on&&<Check/>}</span></>
function keepLook(bus,n){
 bus.appearance=n
 try{localStorage.setItem('phase-appearance',String(n))}catch{}
}
function Wardrobe({current,select,close}){
 return <section className="wardrobe panel">
  <div className="roomTitle"><h2>My avatar</h2><button className="plain icon" aria-label="Close avatar picker" onClick={close}><X/></button></div>
  <div className="profiles">{names.map((name,i)=>
   <button key={i} title={name} aria-pressed={current===i} aria-label={'Choose '+name} onClick={()=>select(i)}>
    <Face i={i} on={current===i}/>
   </button>)}</div>
 </section>
}
export function Join({bus,code,join,loading,error}){
 const [name,setName]=useState(''),[value,set]=useState(code||''),[quiet,setQuiet]=useState(false)
 const [invalid,flag]=useState(false),[look,setLook]=useState(bus.appearance)
 function submit(e){
  e.preventDefault()
  const key=parseInvite(value)
  if(!key){flag(true);return}
  flag(false);keepLook(bus,look);join({code:key,name,quiet})
 }
 function edit(raw){
  flag(false)
  set(parseInvite(raw)||raw.toUpperCase().trimStart())
 }
 return <form onSubmit={submit}>
  <label className="field">Room code<input autoFocus={!code} required maxLength={2048} placeholder="6 characters or paste an invite link" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={value} onChange={e=>edit(e.target.value)}
   onPaste={e=>{const key=parseInvite(e.clipboardData?.getData('text/plain'));if(key){e.preventDefault();edit(key)}}}/></label>
  <label className="field">Display name<input autoFocus={!!code} required maxLength={20} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>
  <fieldset className="field" disabled={loading}><legend>Choose your avatar</legend>
   <div className="profiles">{names.map((name,i)=><label key={i}><input type="radio" name="look" required checked={look===i} onChange={()=>setLook(i)}/><Face i={i} on={look===i}/></label>)}</div>
  </fieldset>
  <label className="check"><input type="checkbox" checked={quiet} onChange={e=>setQuiet(e.target.checked)}/>Join in audio-only mode</label>
  {(invalid||error)&&<p className="error" role="alert">{invalid?'Enter a six-character code or paste the full invite link.':error}</p>}
  <button type="submit" className="primary wide" disabled={loading||look==null}><Headphones/>{loading?'Connecting…':look==null?'Choose an avatar to join':'Join & listen'}</button>
 </form>
}
// Tap together when the ring closes, every fourth beat of the song you hear.
function HighFive({room}){
 const ring=useRef(null),[count,setCount]=useState(''),[tapped,setTapped]=useState(false)
 useEffect(()=>{
  let raf
  const draw=()=>{
   raf=requestAnimationFrame(draw)
   const beat=((heard(room)%4)+4)%4
   ring.current?.style.setProperty('--ring',String(1+(4-beat)*.16))
   setCount(beat<.6?'Now!':String(4-Math.floor(beat)))
  }
  draw()
  return()=>cancelAnimationFrame(raf)
 },[room])
 useEffect(()=>{if(!tapped)return;const t=setTimeout(()=>setTapped(false),700);return()=>clearTimeout(t)},[tapped])
 return <button className="primary five" onPointerDown={()=>{setTapped(true);room.five()}} onKeyDown={e=>{if(!e.repeat&&(e.key==='Enter'||e.key===' ')){setTapped(true);room.five()}}}><i ref={ring} aria-hidden="true"/><Hand/>High five<b aria-hidden="true">{tapped?'Tapped':count}</b></button>
}
function VibeCam({room,picture}){
 const {phase,slots,mine,five,end}=room.cam,pair=phase==='pair'?slots.map(s=>room.people.find(p=>p.slot===s)).filter(Boolean):[]
 const other=pair.find(p=>p.slot!==room.slot),onScreen=!room.host&&!!slots?.includes(room.slot)
 return <div className="vibe" role="status">
  {picture&&pair.length===2&&<div className="vibePair">{pair.map(p=><img key={p.id} src={lookImage(p.look)} alt=""/>)}<b>{pair.map(p=>p.name).join(' × ')}</b>{five&&<span>High five!</span>}</div>}
  {mine==='ask'&&<div className="vibeCard panel"><b>Go on Vibe Cam?</b><p>If someone else says yes too, you both go on the big screen. A no stays private.</p>
   <div><button className="primary" onClick={()=>room.answer('yes')}>I’m in</button><button onClick={()=>room.answer('no')}>Not now</button><small aria-hidden="true">{Math.max(0,Math.ceil((end-Date.now())/1000))}s</small></div></div>}
  {mine==='yes'&&<div className="vibeCard panel"><b>You’re in</b><p>Watch the big screen.</p></div>}
  {onScreen&&!five&&<div className="vibeCard panel"><b>You and {other?.name} are on screen</b><p>Tap together when the ring closes.</p><div className="fiveRow"><HighFive room={room}/><button onClick={()=>room.answer('no')}>Step off</button></div></div>}
  {onScreen&&five&&<div className="vibeCard panel"><b>High five, {other?.name}!</b></div>}
 </div>
}
const poses={
 dance:'M12 10L14 20 7 29M14 20L22 23M3 13L8 16 12 11 19 8 21 3',
 cheer:'M12 10V20L5 28M12 20L19 28M2 5L6 12H18L22 5',
 wave:'M12 10V20L7 29M12 20L17 29M4 20L6 12H17L21 4',
 jump:'M12 10V19L5 23 2 19M12 19L19 23 22 19M2 8L12 13 22 8',
 hands:'M12 10V20L6 29M12 20L18 29M5 2L6 9 12 13 18 9 19 2'
}
function RoomWheel({room,bus,refresh}){
 const guest=room&&!room.host
 const muted=guest&&room.people.some(p=>p.slot===room.slot&&p.muted)
 const [open,setOpen]=useState(true)
 function send(action){
  if(muted)return
  if(guest)room.react(action)
  else{
   bus.call={text:reaction[action]+'!',end:Date.now()+3500}
   refresh()
  }
 }
 return <div className={'phaseWheel'+(open?'':' collapsed')} role="group" aria-label={guest?'Guest emotes':'DJ crowd calls'}>
  <button className="plain wheelHub" title={guest?'Guest reactions':'Send a DJ crowd call'} aria-expanded={open} onClick={()=>setOpen(!open)}>
   <Smile/>{muted?'Muted':'Emotes'}
  </button>
  {open&&Object.keys(poses).map((key,i)=>{
   const angle=i*2*Math.PI/5
   return <button key={key} className="plain wheelAction" disabled={muted} onClick={()=>send(key)}
    style={{left:50+35*Math.sin(angle)+'%',top:50-35*Math.cos(angle)+'%'}}>
    <svg viewBox="0 0 24 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
     <circle cx="12" cy="5" r="3" fill="currentColor"/><path d={poses[key]}/>
    </svg>{reaction[key]}
   </button>
  })}
 </div>
}

const clock=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
function StagePlayer({guest,bus,frame,play,refresh}){
 const [selected,select]=useState(null)
 const deck=guest?null:bus.decks[selected??(bus.decks[1].playing&&(!bus.decks[0].playing||bus.cross>.5)?1:0)]
 const level=frame?.level||0
 return <section className="prCard prPlayer" aria-label="Room player">
  <div className="prCover" aria-hidden="true"/>
  <div className="prInfo">
   <div><small>{deck?deck.playing?'Now playing':'On deck':'Live mix'}</small><span>{Math.round(deck?.bpm||frame?.bpm||0)} BPM</span></div>
   <div><b>{deck?.track.name||frame?.track||'Waiting for DJ'}</b>
    <span className="prWave" aria-hidden="true">{Array.from({length:23},(_,i)=><i key={i} style={{height:3+Math.abs(Math.sin(i*4.4))*Math.min(24,level*42)}}/>)}</span>
   </div>
   <span>{deck?.track.artist||'Room audio'}</span>
   {deck&&<div><input type="range" min="0" max={deck.dur} step=".1" aria-label="Seek selected deck" value={deck.time}
    style={{'--amount':100*deck.time/deck.dur+'%'}} onChange={e=>{deck.seek(+e.target.value);refresh()}}/>
    <span>{clock(deck.time)} / {clock(deck.dur)}</span></div>}
  </div>
  {deck&&<div className="prTransport">
   <button className="plain" aria-pressed={deck.i===0} onClick={()=>select(0)}>A</button>
   <button className="plain" aria-label="Back 10 seconds" onClick={()=>deck.seek(Math.max(0,deck.time-10))}><ChevronLeft/></button>
   <button className="plain prPlay" aria-label={deck.playing?'Pause':'Play'} onClick={()=>play(deck)}>{deck.playing?<Pause/>:<Play/>}</button>
   <button className="plain" aria-label="Forward 10 seconds" onClick={()=>deck.seek(Math.min(deck.dur-.01,deck.time+10))}><ChevronRight/></button>
   <button className="plain" aria-pressed={deck.i===1} onClick={()=>select(1)}>B</button>
  </div>}
 </section>
}

// A local shortlist. Loading is explicit so a live deck is never interrupted.
function StageQueue({bus,refresh}){
 const [queue,setQueue]=useState(()=>catalog.filter(t=>bus.decks.every(d=>d.track.id!==t.id)))
 const [adding,add]=useState(false),[chosen,choose]=useState(null)
 const tracks=adding?catalog.filter(t=>!queue.includes(t)):queue
 return <section className="prCard prQueue">
  <strong>{adding?'Studio tracks':'Queue ('+queue.length+')'}<button className="plain" onClick={()=>{add(!adding);choose(null)}}>{adding?'Done':'Add +'}</button></strong>
  {!tracks.length&&<small>{adding?'All tracks added':'Add a studio track'}</small>}
  {tracks.map(track=><div key={track.id}>
   <button className="plain prRow" aria-expanded={chosen===track} onClick={()=>{
    if(adding){setQueue([...queue,track]);add(false)}
    else choose(chosen===track?null:track)
   }}><span>{track.name}</span><small>{track.bpm} BPM</small>{adding?'+':'⋮'}</button>
   {chosen===track&&<div className="prLoad">
    {bus.decks.map(d=><button className="plain" key={d.i} disabled={d.playing||!!d.pending}
     onClick={()=>{if(d.playing||d.pending)return;d.load(track);setQueue(queue.filter(x=>x!==track));choose(null);refresh()}}>Load {d.i?'B':'A'}</button>)}
    <button className="plain" aria-label="Remove from queue" onClick={()=>{setQueue(queue.filter(x=>x!==track));choose(null)}}><X/></button>
   </div>}
  </div>)}
 </section>
}

function StageHud({room,bus,frame,play,refresh,look,venue,camera,hidden}){
 const guest=room&&!room.host,people=room?.people||[dj]
 return <div className="prHud" hidden={hidden}>
  <section className="prCard prRoom">
   <strong>Phase <small>{room?.status||'Preview'}</small></strong>
   <div>{rooms[venue].name}<span><Users/> {people.length}/3</span></div>
   <div><span>● {room?guest?'Guest':'Host':'Local session'}</span>{camera}</div>
  </section>
  <StagePlayer guest={guest} bus={bus} frame={frame} play={play} refresh={refresh}/>
  {!guest&&<StageQueue bus={bus} refresh={refresh}/>}
  <aside className="phaseRoster">
   <strong><Users/> Room members ({people.length})</strong>
   {people.map(p=>{
    const self=p.id==='dj'?!guest:p.slot===room?.slot
    return <div key={p.id}>
     <img src={lookImage(self?look:p.id==='dj'?frame?.show?.look:p.look??p.slot)} alt=""/>
     <span>{p.name}{self?' (you)':''}</span>
     {p.muted?<VolumeX aria-label="Muted"/>:p.id==='dj'?<Radio aria-label="DJ"/>:null}
    </div>
   })}
  </aside>
  <svg className="prMap" viewBox="0 0 140 140" role="img" aria-label="Room positions">
   <path d="M26 30H114V48H127V95H114V112H26V95H13V48H26Z" fill="#281538" stroke="#c9a9ec"/>
   <path fill="#784799" d="M39 31H101V45H39Z"/>
   <text x="70" y="41">DJ</text><text x="70" y="19">N</text>
   {people.map(p=><circle key={p.id} cx={70+(p.x||0)*40} cy={p.id==='dj'?50:79+(p.z||0)*28} r="4" fill={p.color||'#66efff'}/>)}
  </svg>
  <RoomWheel room={room} bus={bus} refresh={refresh}/>
  <div className="prCard prLevel" role="meter" aria-label="Room mix level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((frame?.level||0)*100)}>
   <small>Room audio · {rooms[venue].name}</small>
   {[0,1].map(side=><span key={side}>{Array.from({length:11},(_,i)=><i key={i} style={{height:6+i*1.7,opacity:i<(frame?.level||0)*15?1:.18}}/>)}</span>)}
   <Music2/>
  </div>
 </div>
}

// Use the LED wall for DJ prompts without changing the player or live metadata.
function stagePrompt(frame,room){
 const call=frame?.call
 if(!call||room?.status==='stalled')return ''
 if(room&&!room.host&&room.frameTime&&performance.now()-room.frameTime>=call.left*1000)return ''
 return call.text==='Count'?(call.left>1?String(call.left-1):'DROP!'):call.text
}

function Venue({bus,room,muted3D,setMuted3D,refresh,play,children,go}){
 const frame=room&&!room.host?room.frame:meta(bus),prompt=stagePrompt(frame,room)
 const venue=Object.hasOwn(rooms,frame?.show?.venue)?frame.show.venue:'prism',world=!!rooms[venue].world
 // The walkable world changes its background without loading again.
 const sceneKey=world?'world':venue
 const rootStage=useRef(null),screen=useStageScreen(rootStage)
 const guest=!!(room&&!room.host)
 const [freeCamera,setFree]=useState(false),free=freeCamera&&!world,[available,canExplore]=useState(false),[picking,pick]=useState(false)
 const look=guest?room.look:bus.show.look
 const choose=n=>{
  if(guest)room.look=n
  else bus.show.look=n
  keepLook(bus,n);pick(false);refresh()
  if(!free)setCam(guest?(world?'Walk':venue==='prism'?'Floor':'Booth'):'Decks')
 }
 const cameras=world?(guest?['Walk','Floor','Decks','Booth']:['Floor','Decks','Booth','Walk']):free?(venue==='prism'?['Floor','Booth','Balcony']:['Floor','Booth','Balcony','Gallery']):(venue==='prism'?['Floor','Decks','Rail']:['Floor','Decks','Gallery','Booth','Rail'])
 const mount=useRef(null),[failed,setFailed]=useState(false)
 const [camera,setCam]=useState('Floor'),[intensity,setIntensity]=useState(.85),[reduced,setReduced]=useState(false),[options,setOptions]=useState(false)
 const props=useRef({});props.current={camera,intensity,reduced}
 useEffect(()=>{setCam(rooms[sceneKey]?.defaultCamera||(guest?'Walk':'Floor'))},[sceneKey,free,guest])
 useEffect(()=>{setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches)},[])
 useEffect(()=>{
  if(muted3D)return
  let inst,disposed=false,timer
  const root=mount.current
  const fallback=()=>{
   if(disposed)return
   if(free){canExplore(false);setFree(false);return}
   setFailed(true);setMuted3D(true)
  }
  root.addEventListener('cluberror',fallback)
  ;(sceneKey==='world'?import('./world/index.js'):free?import('./club'):import('./hall')).then(({createClub})=>{
   if(!disposed)return createClub(root,sceneKey,room?.moveTo)
  }).then(scene=>{
   if(!disposed)canExplore(scene?.supportsExplore??true)
   if(disposed){scene?.dispose();return}
   inst=scene
   if(guest&&scene.stroll)room.stroll=scene.stroll
   function draw(){
    const m=room&&!room.host?room.frame:meta(bus)
    const beat=room&&!room.host?heard(room):m?.beat||0
    const people=(room?.people||[dj]).map(p=>p.id==='dj'?{...p,look:m?.show?.look??0}:p.slot===room?.slot?{...p,look:room.look}:p)
    const track=sceneKey==='world'?(stagePrompt(m,room)||m?.track):m?.track
    inst.update({...props.current,...m,track,beat,selfId:room?.slot?'g'+room.slot:'dj',people,cam:room?.cam})
   }
   draw();timer=setInterval(draw,65)
  }).catch(()=>{if(!disposed)fallback()})
  return ()=>{disposed=true;clearInterval(timer);root.removeEventListener('cluberror',fallback);if(room)room.stroll=null;inst?.dispose()}
 },[room,muted3D,bus,sceneKey,free])
 // A new room opens its controls so the invite is in view.
 useEffect(()=>{if(room?.host&&room.people.length===1)screen.setTray(true)},[room?.code])
 const hidden=screen.full&&screen.idle&&!screen.tray&&!options&&!picking
 return <div ref={rootStage} className={'venue'+(screen.full?' expanded':'')+(hidden?' hideChrome':'')+(room?.cam?.phase?' vibeOn':'')} onPointerMove={screen.full?screen.wake:undefined} onPointerDown={screen.full?screen.wake:undefined} onFocus={screen.full?screen.wake:undefined}>
  <div className={'stage'+(world&&camera!=='Walk'?' still':'')} style={{backgroundImage:muted3D||world?'none':'url(/halls/'+(venue==='marquee'?'midway':venue==='zouk'?'orbit':'prism')+'.webp)'}} role="img" aria-label={rooms[venue].name+' dance floor'+(world&&camera==='Walk'?'. Walk with the arrow keys or W, A, S and D.':'')} ref={mount}/>
  {muted3D&&<div className="fallback"><AudioLines size={54}/><b>Audio only</b>{failed&&<small>3D is unavailable on this device.</small>}</div>}
  <StageHud key={room?.code||"preview"} hidden={hidden||screen.tray||options||picking} venue={venue} camera={camera} room={room} bus={bus} frame={frame} play={play} refresh={refresh} look={look}/>
  <div className="stageTop"><div className="indicator"><i className={'dot '+(room?.status||'')}/>{room?(room.status==='live'?'LIVE':room.status==='buffering'?'Connecting':room.status==='waiting'?'Waiting':room.status==='paused'?'Paused':'Reconnecting'):'Preview'}</div>
  {!muted3D&&<button className="lookButton" aria-label="My avatar" title="My avatar" onClick={()=>{screen.setTray(false);setOptions(false);pick(!picking)}}><img alt="" src={lookImage(look)}/><span>Avatar</span></button>}
  <button aria-label="View settings" onClick={()=>{pick(false);screen.setTray(false);setOptions(!options)}}><Settings2/>View</button>{screen.button}
  {!muted3D&&<button className="phaseCamera" title={'Change camera · '+camera} aria-label="Change camera" onClick={()=>{pick(false);setOptions(false);setCam(cameras[(cameras.indexOf(camera)+1)%cameras.length])}}><Camera/>{camera}</button>}
  </div>
  {picking&&<Wardrobe current={look} select={choose} close={()=>pick(false)}/>}
  {options&&<div className="options panel"><b>My view</b><label className="check"><input type="checkbox" checked={muted3D} onChange={e=>{setFailed(false);setMuted3D(e.target.checked)}}/>Audio only</label>
   {!muted3D&&<>
    <label className="select cameraChoice"><Camera/><select aria-label="Camera" value={camera} onChange={e=>setCam(e.target.value)}>{cameras.map(n=><option key={n} value={n}>{({Decks:'DJ close-up',Gallery:'Wide reverse',Booth:'Booth view',Rail:'Side rail',Floor:'Dance floor',Walk:'Walk around'})[n]||n}</option>)}</select><ChevronDown/></label>
    {available&&<label className="check"><input type="checkbox" checked={free} onChange={e=>setFree(e.target.checked)}/>Free camera</label>}
    <label className="check"><input type="checkbox" checked={reduced} onChange={e=>setReduced(e.target.checked)}/>Reduced effects</label><label>Intensity<input type="range" min="0" max="1" step=".01" value={intensity} onChange={e=>setIntensity(+e.target.value)}/></label></>}
   <button onClick={()=>setOptions(false)}>Done</button>
  </div>}
  {room?.host&&room.status==='paused'&&<button className="resumeMix onStage" onClick={()=>bus.unlock().catch(()=>{})}><Play/>Resume live audio</button>}
  {guest&&room.status==='waiting'&&<div className="waitForDJ" role="status">You’re in. Waiting for the DJ’s audio.</div>}
  {prompt&&<div role="status" className={world&&!muted3D&&frame?.show?.led!==false&&intensity>0?'phasePromptSR':'phasePrompt'}>{prompt}</div>}
  {room?.cam?.phase&&<VibeCam room={room} picture={!world||muted3D}/>}
  <div className="reactions">{room?.events.map(e=>{const Icon=acts[e.action]||Hand;return <div key={e.id}><Icon/>{e.name} · {reaction[e.action]}</div>})}</div>
  {screen.full&&screen.tray&&<StageTray room={room} bus={bus} refresh={refresh} play={play} close={()=>screen.setTray(false)}/>}
  {!screen.full&&screen.tray&&<div className="phaseDrawer">
   <button className="plain icon phaseClose" aria-label="Close room controls" onClick={()=>screen.setTray(false)}><X/></button>
   {children}
  </div>}
  <div className="stageBottom"><div className="phaseCaption"><b>{rooms[venue].name}</b><small>{frame?.track||'Waiting for the DJ'}</small>{world&&camera==='Walk'&&!muted3D&&<small className="walkHint">Drag to look. Tap or WASD to walk.</small>}</div>
  {!screen.full&&!room&&<button className="primary phaseCreate" aria-label="Create private room" onClick={go}><Radio/>Create<span>private room</span></button>}
  <button onClick={()=>{pick(false);setOptions(false);screen.setTray(!screen.tray)}} aria-expanded={screen.tray} aria-label="Venue controls"><SlidersHorizontal/>{guest?'Dance':'Show'}</button>
  </div>
 </div>
}
function SoundMeter({room}){
 const meter=useRef()
 useEffect(()=>{
  const samples=new Float32Array(1024)
  const timer=setInterval(()=>{
   if(!room.meter||!meter.current)return
   room.meter.getFloatTimeDomainData(samples)
   let sum=0
   for(const s of samples)sum+=s*s
   const rms=Math.sqrt(sum/1024)
   meter.current.style.setProperty('--level',Math.min(100,420*rms)+'%')
   meter.current.setAttribute('aria-valuenow',String(Math.round(1000*rms)))
  },90)
  return()=>clearInterval(timer)
 },[room])
 return <span className="soundMeter" role="meter" aria-label="Live audio level" aria-valuemin="0" aria-valuemax="1000" ref={meter}/>
}
export function RoomPanel({bus,room,refresh,notify,go,quiet,setQuiet,play}){
 const guest=room&&!room.host,me=room?.people.find(p=>p.slot===room.slot)
 const [,tick]=useState(0)
 useEffect(()=>{const t=setInterval(()=>tick(v=>v+1),250);return()=>clearInterval(t)},[])
 const manage=(...args)=>room.manage(...args).catch(e=>notify(e.message))
 const [shown,reveal]=useState('')
 const share=async (link,native=false)=>{
  if(room.locked)return notify('Unlock the room to invite friends.')
  const text=link?inviteLink(location.origin,room.code):room.code
  reveal(link?room.code:'')
  if(native&&navigator.share){
   try{await navigator.share({title:'Join my Phase DJ set',url:text});return}
   catch(e){if(e.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(text);notify(link?'Invite link copied':'Room code copied')}
  catch{if(link)notify('Select the link below your room code to copy it.');else window.prompt('Copy this room code',text)}
 }

 return <section className={'room phaseLive '+(guest?'guest':'hosting')}>
  <div className="venueColumn">
   <Venue bus={bus} room={room} muted3D={quiet} setMuted3D={setQuiet} refresh={refresh} play={play} go={go}>
  <div className="panel control">
  <div className="roomTitle"><h2>{guest?'Dance floor':'Show controls'}</h2><span><Users/>{room?.people.length||1} / 3</span></div>
  {guest?<FloorControls room={room}/>:<ShowControls bus={bus} room={room} refresh={refresh}/>}
  {room?<div className="roomManager">
   <div className="invite"><b className="roomCode">{room.code}</b>
    {!guest&&<><button disabled={room.locked} title="Copy code" aria-label="Copy code" onClick={()=>share(false)}><Copy/></button><button disabled={room.locked} onClick={()=>share(true)}>Copy invite</button>
    {typeof navigator!=='undefined'&&navigator.share&&<button disabled={room.locked} aria-label="Share invite" title="Share invite" onClick={()=>share(true,true)}><Share2/></button>}</>}
   </div>
   {!guest&&!room.locked&&shown===room.code&&<div className="shownInvite">
    <textarea aria-label="Invite link" rows={2} readOnly spellCheck={false} onFocus={e=>e.target.select()} onClick={e=>e.target.select()} value={inviteLink(location.origin,room.code)}/>
    <button className="plain icon" aria-label="Hide invite link" onClick={()=>reveal('')}><X/></button>
   </div>}
   {!guest&&<div className={'roomAccess'+(room.locked?' locked':'')}>
     <span>{room.locked?<Lock/>:<LockOpen/>}{room.locked?'Guests can’t join':room.people.length===3?'Room full':'Open by invite'}</span>
     <button className={room.locked?'lit':''} onClick={()=>manage('lock',0,!room.locked)}>{room.locked?'Unlock room':'Lock room'}</button>
   </div>}
   {room.people.slice(guest?0:1).map(p=><div className="member" key={p.id}><img className="fanPic" src={lookImage(p.id==='dj'?room.frame?.show?.look??0:p.look??p.slot)} alt="" style={{borderColor:p.color}}/>{p.name}{me===p?' (you)':''}{p.muted?' · muted':''}{!guest&&<><button aria-label={(p.muted?'Unmute ':'Mute ')+p.name} title="Mute reactions" onClick={()=>manage('mute',p.slot,!p.muted)}>{p.muted?<Volume2/>:<VolumeX/>}</button><button aria-label={'Remove '+p.name} title="Remove guest" onClick={()=>manage('kick',p.slot)}><UserMinus/></button></>}</div>)}
   {!guest&&!room.locked&&room.people.length===1&&<small>Invite up to two friends. Keep this tab open while you DJ.</small>}
  </div>:<button className="primary wide" onClick={go}><Radio/>Create private room</button>}
  </div>
   </Venue>
   {guest&&<div className="listener"><SoundMeter room={room}/><Volume2/><input type="range" aria-label="Listening volume" min="0" max="1" step=".01" value={room.volume} onChange={e=>room.adjust(+e.target.value)}/>
   {bus.c.state!=='running'&&<button onClick={()=>bus.unlock().catch(()=>notify('Open the link in Safari or Chrome and tap Resume audio.'))}>Resume audio</button>}
   <button onClick={room.leave}><LogOut/>Leave</button></div>}
  </div>
 </section>
}
