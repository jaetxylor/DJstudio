import * as THREE from 'three'
import {createHumans} from './humans.js'
import {art,projectionMesh,putCamera,place,shadowMap,F,W,H,E} from './projection.js'
import {renderLighting} from './lighting.js'

const {min,max,abs,floor}=Math
const clamp=(x,l=0,h=1)=>min(h,max(l,x))
const images=new Map()
function backdrop(id){
 if(!images.has(id)){
  const img=new Image()
  img.decoding='async'
  img.src='/halls/'+id+'.webp'
  images.set(id,img)
 }
 return images.get(id)
}
function canvas(parent){
 const c=document.createElement('canvas')
 parent.appendChild(c);c.setAttribute('aria-hidden','true')
 c.style.pointerEvents='none'
 return c
}
export function createClub(container,venue){
 const stage=canvas(container)
 stage.style.visibility='hidden'
 const opts={alpha:false,antialias:true,stencil:false,powerPreference:'low-power'}
 let renderer=null
 const ctx=stage.getContext('webgl2',opts)
 if(ctx)renderer=new THREE.WebGLRenderer({...opts,canvas:stage,context:ctx})
 const gpu=!!renderer
 const soft=gpu?null:stage.getContext('2d',{alpha:false})
 const top=(gpu?canvas(container):stage).getContext('2d')
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,40)
 const cast=createHumans(scene)
 const fill=new THREE.HemisphereLight(0xfff3ff,0x9581b9,1.36)
 const front=new THREE.DirectionalLight(0xffe2cc,1.38),rim=new THREE.DirectionalLight(0x71bcff,3),back=new THREE.DirectionalLight(0xf15ca9,3)
 front.position.set(-2,4,1);rim.position.set(4,2,-2);back.position.set(-4,3,-3)
 scene.add(fill,front,rim,back)
 const shade=shadowMap(),marks=[]
 if(gpu){
  const map=new THREE.CanvasTexture(shade)
  const geo=new THREE.PlaneGeometry(1.55,1.04),mat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,map})
  for(let i=0;i<2;i++){
   const foot=new THREE.Mesh(geo,mat)
   foot.rotation.x=-Math.PI/2;marks.push(foot);scene.add(foot)
  }
 }
 let stopped=false,visible=true,t=0,last=0,lastSync=0,raf,capture,plate=null,spec=null
 let w,h,state={},name,move=null,quality=1,average=0,n=0,clock=0
 const offset={x:0,y:0}
 function resize(){
  const a=container.clientWidth,b=container.clientHeight
  if(!a||!b)return
  const scale=quality*min(devicePixelRatio||1,2,Math.sqrt((gpu?2140000:1410000)/(a*b)))
  w=Math.round(a*scale);h=Math.round(b*scale)
  if(gpu)renderer.setSize(w,h,false)
  top.canvas.width=w;top.canvas.height=h
 }
 function handleDown(e){
  if(e.button||e.target!==container)return
  move={x:e.clientX,y:e.clientY,a:offset.x,b:offset.y}
  container.setPointerCapture(e.pointerId)
 }
 function handleMove(e){
  if(!move)return
  offset.x=clamp(move.a+(move.x-e.clientX)/container.clientWidth*2.5,-1,1)
  offset.y=clamp(move.b+(move.y-e.clientY)/container.clientHeight*2,-1,1)
 }
 function stopMove(){move=null}
 function center(){offset.x=offset.y=0}
 function switchView(next){
  const selected=art(venue,next),im=backdrop(selected.id)
  if(!im.complete)return false
  if(!im.naturalWidth)throw Error('Venue asset unavailable')
  if(spec?.id!==selected.id){
   capture=im;spec=selected
   if(gpu){plate?.dispose();plate=projectionMesh(spec,capture);scene.add(plate.group)}
   // An opposing lens reverses the room reference frame, not the guest's world position.
   cast.dispose()
  }
  center();name=next
  stage.style.visibility='visible'
  container.dataset.lens=selected.id
  return true
 }
 function render(now){
  if(stopped)return
  raf=requestAnimationFrame(draw)
  if(!w||!h||!visible||document.hidden)return
  const reduced=!!state.reduced,interval=reduced?70:gpu?30:42
  if(now-last<interval)return
  const elapsed=last?now-last:40, dt=min(.11,elapsed*.001)
  last=now
  if(!reduced&&elapsed<210&&quality>.7){
   average+=elapsed;n++
   if(n>=50){if(average/n>79){quality*=.81;resize()}n=average=0}
  }
  if(!reduced)t+=dt
  const mode=state.camera||'Floor'
  if(mode!==name&&!switchView(mode))return
  const show=state.show||{},intensity=(state.intensity??.85)*(reduced?.58:1)
  const light=show.lights?intensity:0
  const rate=(state.bpm||124)/60,audio=state.level>.002
  const beat=(state.beat||0)+min(.5,(now-lastSync)/1000)*rate
  if(audio)clock=beat
  else clock+=dt*rate
  const pulse=show.reactive&&!reduced&&audio?Math.exp(-5*(beat-floor(beat)))*min(1,state.level*5):0
  const v=putCamera(camera,w,h,name,offset,gpu)
  const people=mode==='Decks'?(state.people||[]).filter(p=>p.role==='dj'):(state.people||[]),ratio=w/h
  const locate=p=>{
   const m=place(spec,p)
   if(m&&p.role!=='dj'){
    m.x*=min(1,ratio*(mode==='Booth'?.86:1.17))
    m.z=min(m.z,spec.desk?-5.9:-5.7)
   }
   return m
  }
  cast.update(people,clock,t,dt,reduced,state.selfId,locate)
  const exposure=clamp((show.lights?.77+.198*intensity:.35)+(show.led?0:-.126)+pulse*.049)
  const roots=cast.roots
  if(gpu){
   rim.color.set(spec.tint)
   back.color.set(/^#[a-f\d]{6}$/i.test(show.hue)?show.hue:spec.tint)
   fill.intensity=.66+.98*light;front.intensity=.4+light*(1.52+.19*pulse)
   back.intensity=light*(3.75+1.4*pulse);rim.intensity=light*(3.14+1.21*pulse)
   plate.material.uniforms.exposure.value=exposure
   marks.forEach((mesh,j)=>{
    const root=roots.get('g'+(j+1))
    mesh.visible=!!root?.children.length
    if(root)mesh.position.set(root.position.x,.012,root.position.z)
   })
   renderer.render(scene,camera)
   top.clearRect(0,0,w,h)
  }else{
   // Same pinhole calibration, with the lens fixed at the capture origin.
   soft.fillStyle='#03030a';soft.fillRect(0,0,w,h)
   soft.globalAlpha=exposure;soft.drawImage(capture,-v.x*v.k,-v.y*v.k,W*v.k,H*v.k);soft.globalAlpha=1
   const dj=roots.get('dj')
   for(const [id,root] of roots){
    if(id==='dj')continue
    const k=v.k*F/-root.position.z
    const x=(W/2-v.x)*v.k+root.position.x*k,y=(H/2-v.y)*v.k+E*k
    soft.drawImage(shade,x-.78*k,y-.104*k,k*1.56,k*.216)
   }
   if(dj&&spec.desk){
    // Clip only the DJ's legs, never a dancer walking in front.
    soft.save();soft.beginPath();soft.rect(0,0,w,(spec.desk[0]-v.y)*v.k);soft.clip()
    for(const [id,root] of roots)root.visible=id==='dj'
    cast.drawCPU(soft,camera);soft.restore()
   }
   for(const [id,root] of roots)root.visible=id!=='dj'
   if(roots.size>(dj?1:0))cast.drawCPU(soft,camera)
   for(const root of roots.values())root.visible=true
   if(exposure<.7){
    soft.globalAlpha=.25;soft.fillStyle='#040419';soft.fillRect(0,0,w,h);soft.globalAlpha=1
   }
  }
  renderLighting(top,spec,v,show,t,pulse,intensity,reduced)
 }
 function draw(now){try{render(now)}catch(e){console.warn('Venue renderer unavailable',e);fail()}}
 function fail(){if(!stopped){cancelAnimationFrame(raf);container.dispatchEvent(new CustomEvent('cluberror'))}}
 const events=[['pointerdown',handleDown],['pointermove',handleMove],['lostpointercapture',stopMove],['dblclick',center]]
 for(const ev of events)container.addEventListener(...ev)
 stage.addEventListener('webglcontextlost',fail)
 const observer=new ResizeObserver(resize)
 observer.observe(container)
 const vis=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting})
 vis.observe(container)
 resize();raf=requestAnimationFrame(draw)
 return {
  supportsExplore:gpu,
  update(props){state=props;lastSync=performance.now()},
  dispose(){
   stopped=true;cancelAnimationFrame(raf);observer.disconnect();vis.disconnect()
   stage.removeEventListener('webglcontextlost',fail)
   for(const ev of events)container.removeEventListener(...ev)
   cast.dispose();plate?.dispose();scene.clear()
   if(gpu){
    marks[0].material.map.dispose();marks[0].material.dispose();marks[0].geometry.dispose()
    renderer.dispose();renderer.forceContextLoss();top.canvas.remove()
   }
   stage.remove();delete container.dataset.lens
  }
 }
}
