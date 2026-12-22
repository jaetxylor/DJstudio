import {useEffect,useRef,useState} from 'react'
import {Headphones,Repeat,Plus,Minus,Play,Pause,RefreshCw,ChevronDown,Music2,RotateCcw,Bookmark,Check,LoaderCircle,SlidersHorizontal,Volume2,VolumeX,Maximize,Minimize,Settings2,StepBack,Ellipsis,Disc3,ChevronUp} from 'lucide-react'
import {clamp} from './audio'
export const fmt=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
export const side=i=>i?'B':'A'
export const Cover=({track})=><span className={'cover art'+(track.private?'Private':track.id)}>{track.private&&<Music2 size={18}/>}</span>
function Wave({deck:d,refresh}){
 const ref=useRef(null)
 useEffect(()=>{
  const el=ref.current
  function draw(){
   const ratio=Math.min(window.devicePixelRatio||1,2)
   const w=el.clientWidth,h=el.clientHeight
   el.width=w*ratio;el.height=h*ratio
   const ctx=el.getContext('2d');ctx.scale(ratio,ratio)
   const peaks=d.track.peaks
   const grad=ctx.createLinearGradient(0,0,0,h)
   const col=d.i?'255,147,78':'62,236,208'
   ;[[0,.68],[.46,1],[.56,.96],[1,.58]].forEach(([p,a])=>grad.addColorStop(p,'rgba('+col+','+a+')'))
   ctx.fillStyle=grad
   const N=Math.floor(w/2.35)
   for(let x=0;x<N;x++){
    const idx=Math.floor(x*peaks.length/N)
    const peak=peaks[idx],adj=peaks[Math.min(idx+1,peaks.length-1)]
    const amp=h*.47*Math.pow(peak,1.58)
    ctx.fillRect(x*w/N,h*.5-amp,1.59,Math.max(1,amp*(1.35+adj*.83)))
   }
  }
  const o=new ResizeObserver(draw);o.observe(el);draw();return()=>o.disconnect()
 },[d.track])
 function scrub(e){
  const box=e.currentTarget.getBoundingClientRect()
  d.seek(clamp((e.clientX-box.left)/box.width)*d.dur);refresh()
 }
 return <div aria-label={'Seek deck '+side(d.i)} role="slider" tabIndex={0} aria-valuemin="0" aria-valuemax={d.dur} aria-valuenow={d.time} className="wave"
 onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();d.seek(d.time+(e.key==='ArrowRight'?1:-1)*60/d.track.bpm);refresh()}}}
 onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);scrub(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e)}}>
  <canvas ref={ref}/><div className="waveBars"/><div className="played"/><div className="playhead"/>
  {d.cue>0&&<i className="cueMark" style={{left:d.cue/d.dur*100+'%'}}/>}
  {d.loop&&<i className="loopMark" style={{left:d.loop.start/d.dur*100+'%',width:(d.loop.end-d.loop.start)/d.dur*100+'%'}}/>}
 </div>
}
function Wheel({d,refresh}){
 const start=useRef(null)
 const angle=e=>{const box=e.currentTarget.getBoundingClientRect();return Math.atan2(e.clientY-box.top-box.height/2,e.clientX-box.left-box.width/2)}
 function end(){
  if(!start.current)return
  const resume=start.current.playing;start.current=null
  if(resume&&!d.playing)d.run()
  refresh()
 }
 return <div className="turntable" aria-label={'Jog deck '+side(d.i)} title="Drag to jog" onPointerDown={e=>{
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId)
  start.current={angle:angle(e),playing:d.playing};d.stop()
 }} onLostPointerCapture={end} onPointerMove={e=>{
  if(!start.current)return
  const a=angle(e),delta=a-start.current.angle
  d.seek(d.time+Math.atan2(Math.sin(delta),Math.cos(delta))*1.8/(2*Math.PI));start.current.angle=a
 }}>
  <div className="vinyl"><div className="grooves"/><div className="record"><div className="needle"/><Cover track={d.track}/><i/></div></div>
 </div>
}
export function Deck({d,refresh,play,focus,monitor,openDetail,details,notify}){
 const i=d.i,id=side(i),ref=useRef(null)
 useEffect(()=>{
  const el=ref.current,head=el.querySelector('.playhead'),record=el.querySelector('.record'),played=el.querySelector('.played'),clock=el.querySelector('.elapsed'),rem=el.querySelector('.remain')
  let frame=0,prev=-1
  function render(){
   const t=d.time
   if(prev!==t||prev===0){
    const pct=t/d.dur*100+'%';head.style.left=pct;played.style.width=pct
    record.style.transform='rotate('+(t*200)+'deg)'
    clock.textContent=fmt(t);rem.textContent='−'+fmt(Math.ceil(d.dur-t))
    prev=t
   }
   frame=requestAnimationFrame(render)
  }
  render();return()=>cancelAnimationFrame(frame)
 },[d,d.track])
 const tempo=n=>{d.synced=false;d.other.synced=false;d.setRate(1+Number(n)/100);refresh()}
 const sync=()=>{d.sync();refresh();notify('Deck '+id+' matched to '+d.bpm.toFixed(1)+' BPM')}
 const size=by=>{const loop=d.loop;if(loop)d.toggleLoop();d.size=clamp(d.size*by,1,32);if(loop)d.toggleLoop();refresh()}
 return <section className={'deck panel deck'+id} ref={ref} aria-label={'Deck '+id}>
  <div className="trackHead">
   <span className="deckBadge">{id}</span>
   <div className="trackName"><b>{d.track.name}</b><small>{d.track.artist} <span>·</span> {d.track.key}</small></div>
   <button className="bpm plain" title="Tempo, pitch & cue" onClick={()=>openDetail(i)}>{d.bpm.toFixed(1)} <small>BPM</small></button>
   <button className="plain icon more" aria-label={'Deck '+id+' settings'} onClick={()=>openDetail(i)}><Ellipsis/></button>
  </div>
  <Wave deck={d} refresh={refresh}/>
  <div className="times"><span className="elapsed">00:00</span><span className="remain">−{fmt(Math.ceil(d.dur))}</span></div>
  <div className="recordArea">
   <div className="sideControls">
    <button aria-label={'Cue headphones '+id} className={'monitor '+(d.monitor?'lit':'')} title="Headphone cue" onClick={()=>monitor(d)}><Headphones/></button>
    <div className="loopBox">
     <button className={'loop '+(d.loop?'lit':'')} aria-label={'Loop '+id} onClick={()=>{d.toggleLoop();refresh()}}><Repeat/><span>{d.size}</span></button>
     <div><button aria-label={'Halve loop '+id} onClick={()=>size(.5)} disabled={d.size===1}><Minus/></button><button aria-label={'Double loop '+id} onClick={()=>size(2)} disabled={d.size===32}><Plus/></button></div>
    </div>
   </div>
   <Wheel d={d} refresh={refresh}/>
   <div className="tempo">
    <button className="plain micro" onClick={()=>openDetail(i)}>TEMPO</button>
    <div className="tempoRail"><input className="vertical" type="range" aria-label={'Tempo '+id} min={-16} max={16} step={.05} value={(d.rate-1)*100} onDoubleClick={()=>tempo(0)} onChange={e=>tempo(e.target.value)}/></div>
    <button className="plain percent" title="Reset tempo" onClick={()=>tempo(0)}>{d.rate>=1?'+':''}{((d.rate-1)*100).toFixed(1)}%</button>
   </div>
  </div>
  {details&&<div className="clubPad">{[1,2,3,4].map((v,j)=><button key={v} className={d.pads?.[j]!=null?'lit':''} onClick={e=>{d.pads??=[];if(e.shiftKey)delete d.pads[j];else if(d.pads[j]==null)d.pads[j]=d.time;else d.seek(d.pads[j]);refresh()}} title="Tap to set or jump. Shift-click to clear.">{d.pads?.[j]!=null?fmt(d.pads[j]):'C'+v}</button>)}</div>}
  <div className="transport">
   <button aria-label={'Return to cue '+id} onClick={()=>{d.stop();d.seek(d.cue);refresh()}}>CUE</button>
   <button className={'play '+(focus==='play'+i?'hint':'')} aria-label={(d.playing?'Pause ':'Play ')+id} onClick={()=>play(d)}>{d.pending?<LoaderCircle className="spin"/>:d.playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
   <button aria-label={'Sync '+id} className={(d.synced?'lit ':'')+(focus==='sync'+i?'hint':'')} onClick={sync}><RefreshCw/>SYNC</button>
  </div>
 </section>
}
export function Detail({d,refresh,notify}){
 const setPitch=async n=>{
  await d.bus.unlock();await d.bus.pitchReady
  if(!d.shifter)return notify('Independent pitch needs AudioWorklet support.')
  d.pitch=n;d.apply();refresh()
 }
 return <>
  <p className="muted">Set the pitch independently of playback speed, or save a position to return to with CUE.</p>
  <div className="setting"><b>Pitch</b><input type="range" min="-6" max="6" step=".1" value={d.pitch} onChange={e=>setPitch(+e.target.value)}/><span>{d.pitch.toFixed(1)} st</span></div>
  <div className="setting"><b>Tempo</b><input type="range" min="65" max="145" step=".1" value={d.rate*100} onChange={e=>{d.synced=false;d.setRate(e.target.value/100);refresh()}}/><span>{d.bpm.toFixed(1)} BPM</span></div>
  <button className="wide" onClick={()=>{d.cue=d.time;refresh();notify('Cue saved at '+fmt(d.cue))}}><Bookmark/>Set cue here · {fmt(d.cue)}</button>
  <button className="wide" onClick={()=>{d.cue=0;d.setRate(1);d.pitch=0;d.pads=[];d.synced=false;d.apply();refresh()}}><RotateCcw/>Reset tempo, pitch and cues</button>
 </>
}
function Knob({d,k,refresh}){
 const v=d[k],lim=k==='filter'?1:12,angle=v/lim*136,drag=useRef(null)
 function set(n){d[k]=Math.round(clamp(n,-lim,lim)*100)/100;d.apply();refresh()}
 return <div className={'knobWrap deck'+side(d.i)} style={{'--rotation':angle+'deg'}} title={k+' · '+(k==='filter'?v.toFixed(2):v.toFixed(1)+' dB')+' · Double tap to reset'}>
   <span className="arc"/><div className="knob"><i/></div>
   <input aria-label={k+' '+side(d.i)} type="range" min={-lim} max={lim} step={lim/100} value={v} onChange={e=>set(+e.target.value)} onDoubleClick={()=>set(0)}
    onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,v};e.currentTarget.focus({preventScroll:true})}}
    onLostPointerCapture={()=>{drag.current=null}} onPointerMove={e=>{const p=drag.current;if(!p)return;e.preventDefault();set(p.v+(p.y-e.clientY+e.clientX-p.x)*lim/86)}}/>
 </div>
}
function Meter({d}){
 const ref=useRef(null)
 useEffect(()=>{
  let f=0,prev=0;const arr=new Float32Array(512)
  function run(){
   if(!ref.current)return
   if(d.meter){d.meter.getFloatTimeDomainData(arr);let v=0;for(let s of arr)v+=s*s
    prev=Math.max(prev*.89,Math.sqrt(v/512)*2.9);ref.current.style.height=(100-clamp(prev)*100)+'%'}
   f=requestAnimationFrame(run)
  }run();return()=>cancelAnimationFrame(f)
 },[d])
 return <div className="meter"><div ref={ref}/></div>
}
export function Mixer({bus,refresh,focus}){
 const [a,b]=bus.decks
 const cross=n=>{bus.setCross(+n);refresh()}
 return <section aria-label="Mixer" className="mixer panel">
  <div className="mixTitle"><span>A</span>MIXER<span>B</span></div>
  <div className="eq">{['high','mid','low','filter'].map(k=><div className="eqRow" key={k}><Knob k={k} d={a} refresh={refresh}/><span className="micro">{k}</span><Knob k={k} d={b} refresh={refresh}/></div>)}</div>
  <div className="vol">
   {bus.decks.map(d=><div className={'fader deck'+side(d.i)} key={d.i}><input type="range" className="vertical" min="0" max="1" step=".01" value={d.volume} onChange={e=>{d.volume=+e.target.value;d.apply();refresh()}} aria-label={'Volume '+side(d.i)}/></div>)}
   <div className="meters"><Meter d={a}/><Meter d={b}/></div>
  </div>
  <div className={'cross '+(focus==='cross'?'hint':'')}>
   <div className="crossLabel"><button className="plain" onClick={()=>cross(0)}>A</button><span className="micro">Crossfader</span><button className="plain" onClick={()=>cross(1)}>B</button></div>
   <div className="crossRail"><input aria-label="Crossfader" type="range" min="0" max="1" step=".001" value={bus.cross} onChange={e=>cross(e.target.value)} onDoubleClick={()=>cross(.5)}/></div>
  </div>
 </section>
}
