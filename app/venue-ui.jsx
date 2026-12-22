import {useState,useEffect,useRef} from 'react'
import {ChevronDown, Maximize, Minimize, Disc3, Music2, Volume2, HandMetal, PartyPopper, ChevronUp, ChevronLeft, ChevronRight, ChevronsUp, Pause, Play, Hand, Sun, ScanLine, Wind, Monitor, Activity, Timer, X, Camera} from 'lucide-react'
export const rooms={
 prism:{name:'Prism Room',description:'Original club',color:'#9862ff',defaultCamera:'Floor'},
 zouk:{name:'Orbit',description:'Inspired by Zouk Singapore',color:'#438cff',defaultCamera:'Floor'},
 marquee:{name:'Midway',description:'Inspired by MARQUEE Singapore',color:'#ec429b',defaultCamera:'Gallery'},
 club:{name:'Neon Club',description:'Walk around',color:'#ec429b',world:true},
 rooftop:{name:'Rooftop',description:'Walk around',color:'#438cff',world:true},
 beach:{name:'Beach',description:'Walk around',color:'#ff903e',world:true},
 forest:{name:'Forest',description:'Walk around',color:'#1beccc',world:true},
 space:{name:'Space',description:'Walk around',color:'#9862ff',world:true}
}
export const acts={dance:Music2,cheer:PartyPopper,wave:Hand,jump:ChevronsUp,hands:HandMetal}
const swatches=['#9862ff','#ec429b','#1beccc','#438cff','#ff903e']
export function ShowControls({bus,room,refresh}){
 const update=(k,v)=>{bus.show[k]=v;refresh()}
 const cam=room?.cam,wait=cam?.phase?0:Math.ceil((cam?.restEnd-Date.now())/1000)||0,few=(room?.people.filter(p=>p.role==='guest'&&!p.muted).length||0)<2
 return <>
  <label className="siteChoice select"><Disc3/><select value={bus.show.venue||'prism'} onChange={e=>{
   const venue=e.target.value
   bus.show={...bus.show,venue,hue:rooms[venue].color};refresh()
  }} aria-label="Venue">{Object.entries(rooms).map(([key,r])=><option key={key} value={key}>{r.name} · {r.description}</option>)}</select><ChevronDown/></label>
  <div className="showBtns">{[['lights',Sun,'Lights'],['lasers',ScanLine,'Lasers'],['smoke',Wind,'Smoke'],['led',Monitor,'LED'],['reactive',Activity,'Beat']].map(([k,Icon,label])=><button aria-pressed={bus.show[k]} key={k} className={bus.show[k]?'lit':''} onClick={()=>update(k,!bus.show[k])}><Icon/>{label}</button>)}</div>
  <div className="colors"><span>Light colour</span>{swatches.map((c,i)=><button key={c} style={{background:c}} aria-label={['Violet','Pink','Mint','Blue','Amber'][i]+' lights'} aria-pressed={c===bus.show.hue} onClick={()=>update('hue',c)}>{c===bus.show.hue&&<span className="swatchSelected"/>}</button>)}</div>
  <div className="calls"><button onClick={()=>{bus.call={text:'Hands up!',end:Date.now()+4000};refresh()}}><HandMetal/>Hands up</button><button onClick={()=>{bus.call={text:'Count',end:Date.now()+4000};refresh()}}><Timer/>Countdown</button></div>
  <button className={'wide vibeButton'+(cam?.phase?' lit':'')} disabled={few||!!cam?.phase||wait>0} onClick={()=>room.manage('cam').catch(()=>{})}><Camera/>Vibe Cam<small>{cam?.phase?'On now':few?'Needs two guests':wait>0?'Ready in '+wait+'s':'Puts two guests on screen, if both say yes'}</small></button>
 </>
}
export function FloorControls({room}){
 const me=room.people.find(p=>p.slot===room.slot)
 return <>
  <div className="actRow">{Object.entries(acts).map(([a,Icon])=><button disabled={!!me?.muted} key={a} onClick={()=>room.react(a)}><Icon/>{({dance:'Dance',cheer:'Cheer',wave:'Wave',jump:'Jump',hands:'Hands up'})[a]}</button>)}</div>
  {!!me?.muted&&<p className="muted">The DJ muted your reactions.</p>}
  <div className="walk"><b>Move</b>{[[ChevronLeft,-.28,0,'left'],[ChevronUp,0,-.28,'forward'],[ChevronDown,0,.28,'back'],[ChevronRight,.28,0,'right']].map(([Icon,x,z,key])=><button aria-label={'Move '+key} key={key} onClick={()=>room.walk(x,z)}><Icon/></button>)}</div>
 </>
}
export function useStageScreen(root){
 const [full,setFull]=useState(false),[tray,setTray]=useState(false),[idle,setIdle]=useState(false)
 const timer=useRef(),native=useRef(false),btn=useRef()
 function wake(){
  setIdle(false);clearTimeout(timer.current)
  timer.current=setTimeout(()=>setIdle(true),4200)
 }
 function leave(){
  if(document.fullscreenElement===root.current)document.exitFullscreen().catch(()=>{})
  else if(document.webkitFullscreenElement===root.current)document.webkitExitFullscreen?.()
  setFull(false);setTray(false);native.current=false;setIdle(false)
  btn.current?.focus({preventScroll:true})
 }
 function toggle(){
  if(full){leave();return}
  const stage=root.current
  setFull(true);wake()
  try{
   const req=stage.requestFullscreen||stage.webkitRequestFullscreen
   if(req)Promise.resolve(req.call(stage)).catch(()=>{native.current=false})
  }catch{native.current=false}
 }
 useEffect(()=>{
  if(!full)return
  const old=document.body.style.overflow
  document.body.style.overflow='hidden'
  function change(){
   const elem=document.fullscreenElement||document.webkitFullscreenElement
   if(elem===root.current)native.current=true
   else if(native.current)leave()
  }
  function key(e){
   wake()
   if(e.key==='Escape')leave()
   if(e.key==='Tab'&&root.current){
    const elements=[...root.current.querySelectorAll('button:not([disabled]),input,select')].filter(x=>x.getClientRects().length)
    const first=elements[0],last=elements.at(-1)
    if((document.activeElement===first&&e.shiftKey)||(document.activeElement===last&&!e.shiftKey)){
     e.preventDefault();(e.shiftKey?last:first)?.focus()
    }
   }
  }
  change()
  document.addEventListener('fullscreenchange',change)
  document.addEventListener('webkitfullscreenchange',change)
  document.addEventListener('keydown',key)
  return()=>{
   document.body.style.overflow=old;clearTimeout(timer.current)
   document.removeEventListener('fullscreenchange',change);document.removeEventListener('webkitfullscreenchange',change)
   document.removeEventListener('keydown',key)
  }
 },[full])
 const label=full?'Exit fullscreen':'Fullscreen venue'
 return {full,tray,setTray,idle,wake,button:<button ref={btn} aria-label={label} title={label} onClick={toggle} className="fullButton">{full?<Minimize/>:<Maximize/>}</button>}
}
export function StageTray({room,bus,refresh,close,play}){
 const guest=room&&!room.host
 return <div className="panel stageTray">
  <div className="roomTitle"><h2>{guest?'Dance floor':'Show controls'}</h2><button className="plain icon" onClick={close} aria-label="Hide controls"><X/></button></div>
  {guest?<><FloorControls room={room}/><div className="miniMix"><Volume2/><input aria-label="Listening volume" type="range" min="0" max="1" step=".01" value={room.volume} onChange={e=>room.adjust(+e.target.value)}/></div></>:<>
    <ShowControls bus={bus} room={room} refresh={refresh}/>
    <div className="miniMix">{bus.decks.map(d=><button key={d.i} className={d.i?'deckB':'deckA'} onClick={()=>play(d)} aria-label={(d.playing?'Pause ':'Play ')+(d.i?'B':'A')}>{d.playing?<Pause/>:<Play/>}{d.i?'B':'A'}</button>)}
    <input type="range" min="0" max="1" step=".001" value={bus.cross} aria-label="Crossfader" onChange={e=>{bus.setCross(+e.target.value);refresh()}}/></div>
  </>}
 </div>
}
