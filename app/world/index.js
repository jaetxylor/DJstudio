// A walkable world with five backgrounds. Same contract as club.js and hall.js.
import * as THREE from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {createHumans} from '../humans.js'
import {shared} from './light.js'
import {SCENES,toWorld,toRoom,solid,step} from './map.js'
import {scenery} from './scenery.js'
import {SKY} from './sky.js'
import {STAGE,Venue} from './venue.js'
import {CLAP,Confetti,VibeCam} from './vibe.js'

const {clamp,euclideanModulo}=THREE.MathUtils
// Light of the open sky, and how thick the haze is.
const WEATHER={club:['#39456e',1],rooftop:['#2a3252',.3],beach:['#5a3a44',.3],forest:['#2c4a5c',.45],space:['#4a4a78',.12]}
// The second light colour that goes with each swatch in the show controls.
const PARTNER={'#9862ff':'#ff5a2a','#ec429b':'#1fb6ff','#1beccc':'#c02bff','#438cff':'#ff2f9a','#ff903e':'#6a4bff'}
const WALK=2.2,RUN=4.8,SEND_EVERY=300
const KEYS={KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]}
const turnTo=(from,to,k)=>from+(euclideanModulo(to-from+Math.PI,Math.PI*2)-Math.PI)*k

export function createClub(container,_venue,onMove){
 const canvas=document.createElement('canvas')
 const renderer=new THREE.WebGLRenderer({canvas,powerPreference:'high-performance'})
 Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',pointerEvents:'none'})
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(46,1,.1,260)
 scene.background=new THREE.Color('#050409')
 const sky=new THREE.Mesh(new THREE.SphereGeometry(200,32,24),new THREE.ShaderMaterial({...SKY,uniforms:shared,side:THREE.BackSide,depthWrite:false}))
 sky.renderOrder=-10;sky.frustumCulled=false
 const venue=new Venue(),places=new Map()
 // The world lights itself in its shaders. These lamps are only for the avatars.
 const open=new THREE.HemisphereLight(0xffffff,0x2a2434,2.4),key=new THREE.DirectionalLight(0xffe2cc,1.7),left=new THREE.DirectionalLight(),right=new THREE.DirectionalLight()
 key.position.set(1,5,7);left.position.set(-6,4,-5);right.position.set(6,4,-5)
 scene.add(sky,venue,open,key,left,right)
 const cast=createHumans(scene),party=new Confetti(700,[13,7,15])
 party.position.set(0,0,2);scene.add(party)
 let vibe=null
 const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4})
 const composer=new EffectComposer(renderer,target),bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.5,.65,.9)
 const finish=new ShaderPass({
  uniforms:{tDiffuse:{value:null},uTime:shared.uTime},
  vertexShader:'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader:`uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
   void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb * 1.15 * (1. - .4 * pow(length(vUv - .5) * 1.25, 2.5));
    c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
    gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .028, 1.);
   }`
 })
 for(const pass of [new RenderPass(scene,camera),bloom,finish])composer.addPass(pass)

 let state={},where='',updated=0,raf=0,last=performance.now(),disposed=false,visible=true
 let ratio=Math.min(devicePixelRatio||1,1.75),slow=0,counted=0
 let danceClock=0,yaw=0,pitch=.14,far=4.4,reach=4.4,shot='',cut=true
 let goal=null,sent=0,unsent=false,pointer=null
 const held=new Set(),people=new Map(),eye=new THREE.Vector3(),look=new THREE.Vector3()
 // Your own place. A guest's avatar stands here; for the DJ only the camera walks, the avatar stays at the decks.
 const me={...toWorld({x:0,z:0}),angle:Math.PI,joined:false}
 const walking=()=>state.camera==='Walk'

 function setPlace(name){
  where=name
  if(!places.has(name)){const g=scenery(name);places.set(name,g);scene.add(g)}
  for(const [key,group] of places)group.visible=key===name
  venue.hall.visible=name==='club';venue.frame.visible=name!=='club'
  shared.uScene.value=SCENES.indexOf(name);shared.uSky.value.set(WEATHER[name][0])
  open.color.set(WEATHER[name][0]).lerp(new THREE.Color('#fff'),.35)
  goal=null
 }
 function resize(){
  const w=container.clientWidth,h=container.clientHeight
  if(!w||!h)return
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);composer.setPixelRatio(ratio);composer.setSize(w,h)
  bloom.setSize(w*ratio/2,h*ratio/2)
  camera.aspect=w/h;camera.fov=clamp(64-camera.aspect*11,42,58);camera.updateProjectionMatrix()
 }

 function walk(dt,now){
  let x=0,y=0
  for(const code of held){x+=KEYS[code]?.[0]||0;y+=KEYS[code]?.[1]||0}
  const push=Math.hypot(x,y)
  let dx=0,dz=0,speed=0
  if(push){
   goal=null
   const c=Math.cos(yaw),s=Math.sin(yaw)
   dx=(x*c-y*s)/push;dz=(-x*s-y*c)/push;speed=held.has('Shift')?RUN:WALK
   yaw-=x*dt*.9 // The view swings round slowly, so keys alone are enough to explore.
  }else if(goal){
   dx=goal.x-me.x;dz=goal.z-me.z
   const left=Math.hypot(dx,dz)
   if(left<.12)goal=null
   else{speed=Math.min(left>5?RUN:WALK,left/dt);dx/=left;dz/=left}
  }
  const to=step(where,me,dx*speed*dt,dz*speed*dt),went=Math.hypot(to.x-me.x,to.z-me.z)
  if(goal&&went<speed*dt*.2)goal=null // Something is in the way.
  if(went>.0005){me.angle=Math.atan2(to.x-me.x,to.z-me.z);unsent=true}
  me.x=to.x;me.z=to.z
  if(unsent&&now-sent>SEND_EVERY){sent=now;unsent=false;if(me.joined)onMove?.(toRoom(me))}
 }
 // Friends arrive as a few places per second. Walk between them instead of jumping.
 function friend(p,dt){
  const to=toWorld(p)
  let f=people.get(p.id)
  if(!f)people.set(p.id,f={...to,angle:Math.PI,face:Math.PI,to,speed:0})
  if(to.x!==f.to.x||to.z!==f.to.z){f.to=to;f.speed=clamp(Math.hypot(to.x-f.x,to.z-f.z)/.45,1.2,9)}
  const dx=to.x-f.x,dz=to.z-f.z,left=Math.hypot(dx,dz)
  if(left>.01){const k=Math.min(1,f.speed*dt/left);f.x+=dx*k;f.z+=dz*k;f.face=Math.atan2(dx,dz)}
  f.angle=turnTo(f.angle,f.face,1-Math.exp(-dt*9))
  return {x:f.x,y:0,z:f.z,angle:f.angle,scale:1}
 }

 // Behind you. Comes closer when a wall or pillar would be in between.
 function follow(dt){
  const from=new THREE.Vector3(me.x,1.62,me.z),back=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
  let clear=.4
  while(clear<far&&!solid(where,from.clone().addScaledVector(back,clear+.2)))clear+=.1
  reach=cut||clear<reach?clear:reach+(clear-reach)*(1-Math.exp(-dt*4))
  look.lerp(from,cut?1:1-Math.exp(-dt*14))
  eye.copy(look).addScaledVector(back,reach)
  camera.position.copy(eye);camera.lookAt(look.x,look.y+.32,look.z)
 }
 function shoot(dt,t){
  if(shot!==state.camera){shot=state.camera;cut=true}
  if(walking())follow(dt)
  else{
   const to=new THREE.Vector3(),aim=new THREE.Vector3()
   if(shot==='Decks'){to.set(Math.sin(t*.06)*.8,2.95,-4.4);aim.set(0,2.55,-8)}
   else if(shot==='Booth'){to.set(1.5,3.3,-9.9);aim.set(-.2,1.3,1)}
   else{to.set(Math.sin(t*.06)*2.5,3.4+Math.sin(t*.045)*.4,10.6);aim.set(0,2.6,-5)}
   const k=cut?1:1-Math.exp(-dt*2.2)
   eye.lerp(to,k);look.lerp(aim,k)
   camera.position.copy(eye);camera.lookAt(look)
  }
  cut=false;camera.updateMatrixWorld();sky.position.copy(eye)
 }
 // Slow device: draw fewer pixels, step by step, before it looks jerky for long.
 function keepUp(real){
  if(real>.2)return
  slow+=real
  if(++counted<45)return
  const average=slow/counted;slow=counted=0
  if(average<1/38||ratio<=.55)return
  ratio=Math.max(.55,ratio*.8);resize()
 }

 function frame(now){
  if(disposed)return
  raf=requestAnimationFrame(frame)
  const real=(now-last)/1000;last=now
  if(!visible||!where||container.clientWidth<2)return
  const dt=Math.min(.05,real),show=state.show||{},calm=!!state.reduced,level=clamp(+state.level||0,0,1),playing=level>.001
  const time=shared.uTime.value+=Math.min(real,.25)
  const hz=clamp((state.bpm||124)/60,.5,4)
  if(playing&&Number.isFinite(state.beat))danceClock=state.beat+Math.min(.48,(now-updated)/1000)*hz
  else danceClock+=dt*hz
  // The light follows half the tempo of very fast songs. No strobe, and nothing near a brightness change that can trigger seizures.
  const beat=danceClock*(calm?.25:hz>2.5?.5:1),reactive=show.reactive!==false&&playing&&!calm
  const kick=reactive?Math.exp(-euclideanModulo(beat,1)*3.2):.3,energy=reactive?.5+.4*level:.45
  const gain=clamp(state.intensity??1,0,1)*(calm?.65:1),lights=show.lights!==false?gain:0,led=show.led!==false?gain:0
  const hue=/^#[\da-f]{6}$/i.test(show.hue)?show.hue:'#9862ff'
  shared.uBeat.value=beat;shared.uKick.value=kick;shared.uAir.value=WEATHER[where][1]*(show.smoke&&!calm?1.7:1)
  shared.uA.value.lerp(new THREE.Color(hue),dt*2);shared.uB.value.lerp(new THREE.Color(PARTNER[hue]||'#ffffff'),dt*2)
  shared.uLed.value.copy(shared.uA.value).lerp(shared.uB.value,.5+.5*Math.sin(beat*.2)).multiplyScalar((.42+.08*kick)*led)
  left.color.copy(shared.uA.value);right.color.copy(shared.uB.value);left.intensity=right.intensity=.4+1.6*lights
  // The rig rises for Vibe Cam, so it never hides the pair.
  venue.lift+=((state.cam?.phase?2.8:0)-venue.lift)*(1-Math.exp(-dt*1.5))
  venue.update(time,beat,energy,lights,show.lasers!==false&&!calm?gain:0)

  const own=state.selfId==='dj'?null:state.selfId,mine=own&&state.people?.find(p=>p.id===own)
  if(mine&&!me.joined)Object.assign(me,toWorld(mine),{joined:true})
  // Small steps, so slow machines walk as fast as quick ones and nobody jumps through a wall.
  for(let rest=Math.min(.5,real);rest>.0001;rest-=.05)walk(Math.min(.05,rest),now)
  for(const id of people.keys())if(!state.people?.some(p=>p.id===id))people.delete(id)
  cast.update(state.people||[],danceClock,time,dt,calm,state.selfId,p=>{
   if(p.role==='dj')return {x:0,y:STAGE+.25,z:-7.98,angle:0,scale:1}
   if(p.id!==own)return friend(p,dt)
   me.shown=turnTo(me.shown??me.angle,me.angle,1-Math.exp(-dt*12))
   return {x:me.x,y:0,z:me.z,angle:me.shown,scale:1}
  })
  shoot(dt,calm?0:time)
  const body=own&&cast.roots.get(own)
  if(body)body.visible=!walking()||reach>.9
  const cam=state.cam?.phase?state.cam:null
  // Vibe Cam borrows the big screen, even when the DJ has it switched off.
  if(cam){vibe??=new VibeCam();vibe.render(renderer,venue.screen.target,cam,state.people||[],danceClock,time,dt,calm)}
  else if(led)venue.screen.render(renderer)
  else{renderer.setRenderTarget(venue.screen.target);renderer.clear();renderer.setRenderTarget(null)}
  party.run(cam?.five&&!calm?vibe.since-CLAP:-1)
  composer.render(dt)
  keepUp(real)
 }

 const down=e=>{
  if(e.target!==container||!walking())return
  pointer={x:e.clientX,y:e.clientY,moved:0};container.setPointerCapture(e.pointerId)
 }
 const move=e=>{
  if(!pointer)return
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  pointer={x:e.clientX,y:e.clientY,moved:pointer.moved+Math.hypot(dx,dy)}
  yaw-=dx*.005;pitch=clamp(pitch+dy*.004,-.25,1.1)
 }
 const up=e=>{
  if(pointer&&pointer.moved<8){
   const box=container.getBoundingClientRect(),ray=new THREE.Raycaster()
   ray.setFromCamera(new THREE.Vector2((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2),camera)
   const hit=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0)),new THREE.Vector3())
   if(hit&&hit.distanceTo(camera.position)<45)goal=hit
  }
  pointer=null
 }
 const cancel=()=>{pointer=null}
 // Only in full screen, so the wheel still scrolls the page elsewhere.
 const wheel=e=>{if(walking()&&container.closest('.expanded')){e.preventDefault();far=clamp(far*(1+e.deltaY*.001),1.6,9)}}
 const press=e=>{
  if(e.key==='Shift'){held.add('Shift');return}
  if(!KEYS[e.code]||!walking()||!visible||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[role=dialog]'))return
  e.preventDefault();held.add(e.code)
 }
 const release=e=>held.delete(e.key==='Shift'?'Shift':e.code),drop=()=>held.clear()
 const events=[[container,'pointerdown',down],[container,'pointermove',move],[container,'pointerup',up],[container,'pointercancel',cancel],[container,'wheel',wheel],[window,'keydown',press],[window,'keyup',release],[window,'blur',drop]]
 const observer=new ResizeObserver(resize),visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)drop()})
 function fail(){if(!disposed)container.dispatchEvent(new CustomEvent('cluberror',{bubbles:true}))}
 function dispose(){
  if(disposed)return
  disposed=true;cancelAnimationFrame(raf)
  canvas.removeEventListener('webglcontextlost',fail)
  for(const [el,name,fn] of events)el.removeEventListener(name,fn)
  observer.disconnect();visibility.disconnect();cast.dispose();vibe?.dispose()
  scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose()})
  const {screen}=venue
  screen.target.dispose();screen.text.dispose();screen.material.dispose()
  bloom.dispose();finish.dispose();composer.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove()
 }
 container.appendChild(canvas)
 canvas.addEventListener('webglcontextlost',fail)
 for(const [el,name,fn] of events)el.addEventListener(name,fn,{passive:false})
 observer.observe(container);visibility.observe(container);resize()
 raf=requestAnimationFrame(frame)
 return {
  supportsExplore:false,
  update(next){
   state=next;updated=performance.now()
   const name=next.show?.venue
   if(name!==where&&SCENES.includes(name))setPlace(name)
   venue.screen.write(next.track||'','',[])
   if(!walking())held.clear()
  },
  // The four move buttons: two metres, seen from the camera.
  stroll(x,z){
   const dx=Math.sign(x)*2,dz=Math.sign(z)*2,c=Math.cos(yaw),s=Math.sin(yaw)
   goal={x:me.x+dx*c+dz*s,z:me.z-dx*s+dz*c}
  },
  dispose
 }
}
