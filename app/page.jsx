'use client'
import {useEffect,useRef,useState,useReducer} from 'react'
import {AudioLines,Radio,Disc3,BookOpen,SlidersVertical,Users,ChevronDown,Settings,GraduationCap,LayoutGrid,Headphones,Volume2,VolumeX,Maximize,Minimize,Settings2,X,RotateCcw,Check,LogIn,Lock,DoorOpen,Play,Sparkles,MicVocal,LoaderCircle,PartyPopper,Clock3,AudioWaveform} from 'lucide-react'
import {Studio,catalog,mod} from './audio'
import {Deck,Mixer,Detail} from './desk'
import {Library} from './library'
import {Join,RoomPanel} from './room'
import {rooms} from './venue-ui'
import {parseInvite} from './invite.js'
import {connect,defaultShow} from './live'
function Modal({title,close,children}){
 const ref=useRef(null)
 useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="modal"><div className="modalHead"><h2>{title}</h2><button className="plain icon" aria-label="Close" onClick={close}><X/></button></div>{children}</div>
 </dialog>
}
function Headphone({bus,deck,refresh,close,notify}){
 const [devices,setDevices]=useState([])
 const devicesApi=typeof navigator!=='undefined'?navigator.mediaDevices:null
 useEffect(()=>{devicesApi?.enumerateDevices?.().then(d=>setDevices(d.filter(t=>t.kind==='audiooutput'&&t.deviceId&&t.deviceId!=='default'))).catch(()=>{})},[])
 const choose=async id=>{
  try{
   await bus.unlock()
   if(!id)id=(await devicesApi.selectAudioOutput()).deviceId
   await bus.sink(id);deck.monitor=true;deck.apply();refresh();close();notify('Headphone cue on')
  }catch{notify('Couldn’t open that output. Check device access.')}
 }
 return <><p className="muted">Route the deck to a second audio output before the crossfader. The cue stays out of your live mix.</p>
 {typeof HTMLMediaElement!=='undefined'&&HTMLMediaElement.prototype.setSinkId&&(devices.length||devicesApi?.selectAudioOutput)?<>
  {devices.map((d,i)=><button className="wide" key={i} onClick={()=>choose(d.deviceId)}>{d.label||'Output '+(i+1)}</button>)}
  {devicesApi?.selectAudioOutput&&<button className="primary wide" onClick={()=>choose()}>Choose headphones</button>}
 </>:<p>No separate output detected. Connect headphones and open Phase in a browser with audio output selection.</p>}</>
}
const lesson=[
 ['Start with deck A','Press Play on A. Listen for the kick and count in groups of four.','play0'],
 ['Match the tempo','Afterglow lifts the energy and is only 4 BPM faster. Tap Sync on B to match A.','sync1'],
 ['Bring in deck B','Press Play on B at the start of an 8-bar phrase. Sync aligns the beats.','play1'],
 ['Blend the tracks','Slide from A to B over four beats. For a cleaner blend, turn down LOW on A as B comes in.','cross']
]
function Lesson({start,step,bus,cancel,room,feedback,joining}){
 const [left,setLeft]=useState(0)
 useEffect(()=>{
  if(step!==2)return
  const t=setInterval(()=>setLeft(Math.ceil(32-mod(bus.decks[0].beat,32))),80)
  return()=>clearInterval(t)
 },[step,bus])
 return <div className={'lesson '+(step>=0?'activeLesson':'')}>
  <div className="learnIcon">{step===4?<Check/>:<GraduationCap/>}</div>
  <div className="lessonText">
   <b>{step===4?'Transition complete':step<0?'Your first transition':lesson[step][0]}</b>
   <span>{step===4?feedback:step<0?'Learn to beatmatch and blend two tracks in 4 steps.':lesson[step][1]}</span>
  </div>
  {step===2&&<strong className="beatCount">{left===32||left===1?'Play now':left+' beats'}</strong>}
  {step<0?<button onClick={start}><Play size={15} fill="currentColor"/>Start lesson</button>:<>
   {step===4?<button onClick={start}><RotateCcw/>Replay</button>:<div className="steps"><span>Step {step+1} of 4</span><div>{lesson.map((a,j)=><i key={j} className={j<=step?'done':''}/>)}</div></div>}
   <button className="plain icon" onClick={cancel} aria-label="Leave lesson"><X/></button>
  </>}
 </div>
}
export default function App(){
 const [bus]=useState(()=>Object.assign(new Studio(),{show:{...defaultShow}}))
 const [,refresh]=useReducer(n=>n+1,0)
 const [mode,setMode]=useState('Beginner'),[view,setView]=useState('Studio'),[dialog,setDialog]=useState(null),[toast,setToast]=useState(''),[wide,max]=useState(false)
 const [step,setStep]=useState(-1),[feedback,report]=useState(''),[room,setRoom]=useState(null),[quiet,setQuiet]=useState(false),[joining,code]=useState(''),[busy,wait]=useState(false),[err,error]=useState('')
 const timer=useRef(),blend=useRef({}),live=useRef(null)
 const [a,b]=bus.decks
 const notify=msg=>{clearTimeout(timer.current);setToast(msg);timer.current=setTimeout(()=>setToast(''),3400)}
 const show=(kind,deck)=>{error('');setDialog({kind,deck})},close=()=>{
  if(busy)return
  if(dialog?.kind==='join'&&parseInvite(location.href))history.replaceState(history.state,'',location.pathname)
  setDialog(null)
 }
 useEffect(()=>{
  try{
   const v=localStorage.getItem('phase-appearance')
   if(v!==null&&/^[0-5]$/.test(v))bus.appearance=bus.show.look=+v
  }catch{}
  // Keep the invite through refresh and in-app browser handoff to Safari.
  const joinCode=parseInvite(location.href)
  if(joinCode){code(joinCode);show('join')}
  return()=>{clearTimeout(timer.current);live.current?.leave();if(bus.c&&bus.c.state!=='closed')bus.c.close().catch(()=>{})}
 },[bus])
 async function play(d){
  try{const task=d.toggle();refresh();await task
   if(d===b&&d.playing&&a.playing&&step>=0)blend.current.entry=a.beat-b.beat
  }catch(e){notify(e.message||'Could not start audio. Tap Play to retry.')}refresh()
 }
 useEffect(()=>{
  if(step<0||step===4)return
  const t=setInterval(()=>{
   if(!a.playing){setStep(0);return}
   const matched=Math.abs(a.bpm-b.bpm)<.15
   if(!matched){setStep(1);return}
   if(!b.playing){setStep(2);return}
   setStep(3)
   const m=blend.current
   if(bus.cross<.035)m.time=undefined
   if(bus.cross>=.035&&!m.time)m.time=bus.c.currentTime
   if(a.low < -2 && bus.cross<.87)m.swapped=true
   if(bus.cross<.965)return
   const dist=(value,len)=>Math.abs(mod(value+len/2,len)-len/2)
   const timing=m.entry??(a.beat-b.beat)
   const beats=dist(a.beat-b.beat,1)<.12
   const phrase=dist(timing,32)
   const result=!beats?'The beats were offset. Sync B while both decks play.':phrase<1.1?'Your beats and 8-bar phrases lined up.':'Beats aligned. B entered '+Math.round(mod(timing,32))+' beats into A’s 32-beat phrase.'
   report(result+' '+((bus.c.currentTime-m.time)*a.bpm/60>=3.7?'Smooth, gradual fade.':'Try fading over four beats next time.')+(m.swapped?' Nice bass handoff.':''))
   setStep(4)
  },70)
  return()=>clearInterval(t)
 },[step,bus,a,b])
 function begin(){
  setDialog(null);setView('Studio');blend.current={};report('')
  bus.decks.forEach((d,i)=>{d.load(catalog[i]);d.filter=d.high=d.mid=d.low=0;d.volume=.82;d.apply()})
  bus.setCross(0);setStep(0);window.scrollTo({top:0,behavior:'smooth'})
 }
 function teach(){
  if(room&&room.host)return notify('End your live set before starting a lesson.')
  setView('Studio')
  if(step>=0){window.scrollTo({top:0,behavior:'smooth'});return}
  if(a.playing||b.playing||a.track!==catalog[0]||b.track!==catalog[1])show('reset')
  else begin()
 }
 const monitor=d=>{if(!bus.hasCue)show('headphones',d);else{d.monitor=!d.monitor;d.apply();refresh()}}
 async function enter(options={}){
  if(busy)return
  error('');wait(true)
  try{
   const r=await connect(bus,options,refresh,reason=>{
    if(!live.current?.host&&parseInvite(location.href))history.replaceState(history.state,'',location.pathname)
    live.current=null;setRoom(null);setView('Studio');setDialog(null)
    if(reason)notify(reason)
   })
   if(!r.host&&parseInvite(location.href)&&parseInvite(location.href)!==r.code)history.replaceState(history.state,'',location.pathname+'?join='+r.code)
   live.current=r;setRoom(r);setView('Live room');setStep(-1);setQuiet(!!options.quiet);setDialog(null);max(false)
   window.scrollTo(0,0)
  }catch(e){error(e.message||'Unable to open this room. Please retry.')}finally{wait(false)}
 }
 const guest=room&&!room.host
 const go=()=>room?show('end'):show('go')
 const desk=<div className="desk">
  {bus.decks.map(d=><Deck key={d.i} d={d} refresh={refresh} play={play} focus={lesson[step]?.[2]} monitor={monitor} details={mode==='Club'} openDetail={i=>show('deck',bus.decks[i])} notify={notify}/>)}
  <Mixer bus={bus} refresh={refresh} focus={lesson[step]?.[2]}/>
 </div>
 const fields={join:'Join a room',go:'Go live',end:'End this set?',deck:'Deck '+(dialog?.deck?.i?'B':'A')+' settings',headphones:'Headphone cue',reset:'Start your first transition?'}
 return <div className={'app '+mode.toLowerCase()+(wide?' focusMode':'')+(guest?' isGuest':'')}>
  <header><div className="shell top">
   <div className="brand"><svg viewBox="0 0 42 38" aria-hidden="true"><path stroke="currentColor" strokeWidth="5" strokeLinecap="round" d="M5 17v7m8-15v21M21 4v30m8-23v16m8-13v7" transform="skewX(-12) translate(4)"/></svg>Phase</div>
   {!guest&&<nav>{[['Studio',SlidersVertical],['Learn',GraduationCap],['Live room',Radio]].map(([name,Icon])=><button className={'plain '+((step>=0&&view==='Studio'?'Learn':view)===name?'current':'')} key={name} onClick={()=>{if(name==='Learn')teach();else{if(name==='Studio')setStep(-1);setView(name)}}}><Icon/>{name}</button>)}</nav>}
   <div className="headerBtns">
    {guest?<span className="guestCode"><Lock/>{room.code}</span>:room?<><button onClick={()=>setView('Live room')} className="liveCode"><i className={'dot '+room.status}/>{room.locked&&<Lock size={14}/>}{room.code} · {room.people.length}/3</button><button className="danger" onClick={go}>End set</button></>:<>
     <button onClick={()=>{code('');show('join')}}><Users/>Join room</button><button className="primary" onClick={go}><Radio/>Go live</button>
    </>}
   </div>
  </div></header>
  <main className="shell">
   {room?.host&&view!=='Live room'&&room.status==='paused'&&<button className="resumeMix" onClick={()=>bus.unlock().catch(()=>notify('Open the DJ tab in your browser to resume.'))}><Play/>Resume live audio</button>}
   {view==='Live room'&&<RoomPanel play={play} bus={bus} room={room} refresh={refresh} quiet={quiet} setQuiet={setQuiet} notify={notify} go={go}/>}
   {!guest&&<>
    <div className="toolbar">
     <h1>Mixing desk</h1>
     <label className="select layout"><LayoutGrid/><select value={mode} aria-label="Controller layout" onChange={e=>setMode(e.target.value)}><option>Beginner</option><option value="Club">Club</option><option value="Touch">Touch</option></select><ChevronDown/></label>
     <div className="master"><button className="plain" title="Mute master" onClick={()=>{if(bus.volume)bus.last=bus.volume;bus.setVolume(bus.volume?0:bus.last||.8);refresh()}}>{bus.volume?<Volume2/>:<VolumeX/>}<span>Master</span></button>
      <input aria-label="Master volume" type="range" value={bus.volume} min="0" max="1" step=".01" style={{'--amount':bus.volume*100+'%'}} onChange={e=>{bus.setVolume(+e.target.value);refresh()}}/>
     </div>
     <button aria-label="Toggle focus mode" className="plain icon expand" title="Focus mode" onClick={()=>max(!wide)}>{wide?<Minimize/>:<Maximize/>}</button>
    </div>
    {step>=0&&<Lesson step={step} bus={bus} start={begin} cancel={()=>setStep(-1)} feedback={feedback}/>}
    {desk}
    {view==='Studio'&&!room&&step<0&&<Lesson step={-1} bus={bus} start={teach}/>}
    <Library bus={bus} notify={notify} refresh={refresh} cancelLesson={()=>setStep(-1)}/>
   </>}
  </main>
  {dialog&&<Modal title={fields[dialog.kind]} close={close}>
   {dialog.kind==='join'&&<Join bus={bus} code={joining} join={enter} loading={busy} error={err}/>}
   {dialog.kind==='go'&&<>
    <p>Host a private set in {rooms[bus.show.venue].name} for up to two friends. Share the code after you go live.</p>
    <label className="select siteChoice"><Disc3/><select aria-label="Select venue" value={bus.show.venue} onChange={e=>{bus.show.venue=e.target.value;bus.show.hue=rooms[bus.show.venue].color;refresh()}}>{Object.entries(rooms).map(([id,r])=><option key={id} value={id}>{r.name} · {r.description}</option>)}</select><ChevronDown/></label><div className="notice"><Lock/><span>Only studio tracks can go live. Your microphone and private uploads stay off air.</span></div>
    {err&&<p className="error" role="alert">{err}</p>}
    <button className="primary wide" onClick={()=>enter()} disabled={busy}>{busy?<LoaderCircle className="spin"/>:<Radio/>}{busy?'Opening room…':'Create private room'}</button></>}
   {dialog.kind==='end'&&<><p>Your guests will disconnect. The decks will keep playing locally.</p><button className="danger wide" onClick={room?.leave}>End set for everyone</button></>}
   {dialog.kind==='reset'&&<><p>This reloads Solar Drift and Afterglow, resets the mixer and pauses playback.</p><button className="primary wide" onClick={begin}>Start lesson</button></>}
   {dialog.kind==='deck'&&<Detail d={dialog.deck} refresh={refresh} notify={notify}/>}
   {dialog.kind==='headphones'&&<Headphone deck={dialog.deck} bus={bus} refresh={refresh} notify={notify} close={close}/>}
  </Modal>}
  {toast&&<div className="toast" role="status">{toast}</div>}
 </div>
}
