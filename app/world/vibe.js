// What the big screen shows during Vibe Cam: the pair, live, in a frame of stars and sound waves.
import * as THREE from 'three'
import {createHumans} from '../humans.js'
import {NOISE,shared} from './light.js'

const COLORS=['#4bebd1','#ff985a','#ec429b','#ffd84b','#7a8cff'].map(c=>new THREE.Color(c))
const smooth=THREE.MathUtils.smoothstep
/** Seconds from the start of the high five until the palms touch. */
export const CLAP=.5
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
/** The turn that carries direction a and its side n onto direction b and its side m. */
const turn=(a,n,b,m)=>{
 const basis=(d,e)=>{const x=d.clone().normalize(),z=x.clone().cross(e).normalize();return new THREE.Matrix4().makeBasis(x,z.clone().cross(x),z)}
 return new THREE.Quaternion().setFromRotationMatrix(basis(b,m).multiply(basis(a,n).transpose()))
}
/** Bends one arm so the wrist lands on a point, elbow low, palm and fingers facing where asked. */
function reach(bones,i,wrist,palm,fingers,elbow,weight){
 const [arm,fore,hand]=[7,9,11].map(n=>bones[n+i]),tips=[0,1,2,3].map(j=>bones[19+i*4+j])
 const u=fore.position,f=hand.position,a=u.length(),b=f.length(),from=arm.getWorldPosition(vec()),line=wrist.clone().sub(from)
 const d=Math.min(line.length(),(a+b)*.985),x=(a*a-b*b+d*d)/(2*d);line.normalize()
 const bend=elbow.clone().addScaledVector(line,-elbow.dot(line)).normalize()
 const upper=line.clone().multiplyScalar(x).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-x*x))),lower=line.clone().multiplyScalar(d).sub(upper)
 const rest=u.clone().cross(f),hinge=upper.clone().cross(lower)
 const along=tips.reduce((v,t)=>v.add(t.position),vec()),flat=tips[3].position.clone().sub(tips[0].position).cross(along).multiplyScalar(i?-1:1)
 const qa=turn(u,rest,upper,hinge),qh=turn(along,flat,fingers,palm),qf=turn(f,rest,lower,hinge)
 // The forearm takes half of the wrist's twist, as a real one does.
 const axis=f.clone().normalize(),rel=qf.clone().invert().multiply(qh),half=Math.atan2(axis.dot(vec(rel.x,rel.y,rel.z)),rel.w)
 qf.multiply(new THREE.Quaternion().setFromAxisAngle(axis,Math.atan2(Math.sin(half*2),Math.cos(half*2))/2))
 let parent=arm.parent.getWorldQuaternion(new THREE.Quaternion())
 for(const [bone,q] of [[arm,qa],[fore,qf],[hand,qh]]){bone.quaternion.slerp(parent.invert().multiply(q),weight);parent=q.clone()}
 for(const t of tips)t.rotation.set(t.rotation.x*(1-weight),t.rotation.y*(1-weight),t.rotation.z*(1-weight))
}
const FULL='varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

/** Paper that falls once inside a box, then hides. The moves are worked out on the graphics card. */
export class Confetti extends THREE.Mesh{
 constructor(count,size){
  const g=new THREE.InstancedBufferGeometry(),paper=new THREE.PlaneGeometry(.075,.05)
  g.index=paper.index;g.setAttribute('position',paper.getAttribute('position'));g.instanceCount=count
  const seed=new Float32Array(count*4),color=new Float32Array(count*3)
  for(let i=0;i<count;i++){for(let k=0;k<4;k++)seed[i*4+k]=Math.random();COLORS[i%5].toArray(color,i*3)}
  g.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seed,4));g.setAttribute('aColor',new THREE.InstancedBufferAttribute(color,3))
  super(g,new THREE.ShaderMaterial({
   uniforms:{uT:{value:0},uBox:{value:new THREE.Vector3(...size)}},side:THREE.DoubleSide,
   vertexShader:`attribute vec4 aSeed; attribute vec3 aColor; uniform float uT; uniform vec3 uBox; varying vec3 vC;
    void main() {
     float t = max(0., uT - aSeed.w * .7), a = t * (2. + 4. * aSeed.y) + aSeed.x * 6.3, b = t * (1.5 + 3. * aSeed.z);
     vec3 p = vec3((aSeed.x - .5) * uBox.x, uBox.y * (1. + aSeed.y * .25) - t * (.13 + .12 * aSeed.z) * uBox.y, (aSeed.z - .5) * uBox.z);
     p.xz += .25 * vec2(sin(t * 1.7 + aSeed.w * 9.), cos(t * 1.3 + aSeed.y * 9.));
     vec3 q = position; q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz; q.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xy;
     vC = aColor * (.55 + .45 * abs(cos(a)));
     gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.);
    }`,
   fragmentShader:'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }'
  }))
  this.frustumCulled=false;this.visible=false
 }
 run(t){this.visible=t>0&&t<9;this.material.uniforms.uT.value=t}
}

export class VibeCam{
 scene=new THREE.Scene()
 camera=new THREE.PerspectiveCamera(30,960/422,.1,20)
 cast=createHumans(this.scene)
 confetti=new Confetti(260,[5,2.9,1.6])
 canvas=Object.assign(document.createElement('canvas'),{width:1440,height:634})
 text=new THREE.CanvasTexture(this.canvas)
 since=0
 shown=''
 constructor(){
  this.text.colorSpace=THREE.SRGBColorSpace
  const full=(material,order)=>{
   const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({vertexShader:FULL,depthTest:false,depthWrite:false,...material}))
   m.frustumCulled=false;m.renderOrder=order;this.scene.add(m)
  }
  full({uniforms:shared,fragmentShader:`uniform vec3 uA, uB; uniform float uTime, uBeat; varying vec2 vUv; ${NOISE}
   void main() {
    vec2 p = (vUv * 2. - 1.) * vec2(2.27, 1.);
    vec3 c = mix(uA, uB, vUv.x) * (.1 + .16 * smoothstep(2.2, .2, length(p)));
    float n = floor((p.x + 2.3) * 9.), h = .08 + .34 * noise(vec2(n * .47, uBeat * .5)) * smoothstep(.5, 1.7, abs(p.x));
    c += mix(uB, uA, vUv.x) * step(.25, fract((p.x + 2.3) * 9.)) * step(abs(p.y), h) * smoothstep(.6, 1.2, abs(p.x)) * .55;
    vec2 g = p * 4., s = fract(g) - .5; float r = hash(floor(g)); s += (vec2(r, fract(r * 17.)) - .5) * .5;
    float star = max(0., 1. - 26. * abs(s.x * s.y) - length(s) * 3.6) * step(.72, r) * (.55 + .45 * sin(uTime * 1.2 + r * 40.));
    gl_FragColor = vec4(c + vec3(1., .93, .75) * star, 1.);
   }`},-10)
  full({uniforms:{uText:{value:this.text}},transparent:true,fragmentShader:'uniform sampler2D uText; varying vec2 vUv; void main() { gl_FragColor = texture2D(uText, vUv); }'},10)
  const front=new THREE.DirectionalLight(0xffeedd,2),left=new THREE.DirectionalLight(COLORS[0],1.6),right=new THREE.DirectionalLight(COLORS[2],1.6)
  front.position.set(.5,2,5);left.position.set(-4,2,-2);right.position.set(4,2,-2)
  this.scene.add(new THREE.HemisphereLight(0xffffff,0x554466,1.9),front,left,right,this.confetti)
  this.camera.position.set(0,1.42,4.05);this.camera.lookAt(0,1.3,0)
 }
 write(title,names){
  const key=[title,...names].join('\n')
  if(key===this.shown)return
  this.shown=key
  const c=this.canvas.getContext('2d'),{width:w,height:h}=this.canvas
  c.clearRect(0,0,w,h);c.textAlign='center';c.fillStyle='#fff';c.shadowColor='#000';c.shadowBlur=24
  const put=(text,x,y,px,align)=>{c.textAlign=align;c.font=`700 ${px}px 'Space Grotesk Variable', sans-serif`;c.fillText(text,x,y,align==='left'?w-120:names.length?w*.38:w)}
  if(names.length)put(title,60,168,title==='VIBE CAM'?64:92,'left')
  else put(title,w/2,h/2+50,150,'center')
  // Beside the people, because the booth hides the middle of the lower edge.
  names.forEach((name,i)=>put(name,w*(i?.8:.2),h-70,name.length>10?54:80,'center'))
  this.text.needsUpdate=true
 }
 render(renderer,target,cam,people,beat,time,dt,calm){
  this.since=cam.five?this.since+dt:0
  const t=this.since,pair=cam.phase==='pair'?cam.slots.map(s=>people.find(p=>p.slot===s)).filter(Boolean):cam.phase==='dj'?people.filter(p=>p.role==='dj'):[]
  const hit=t>0&&t<1.25
  this.write(cam.phase==='pair'?(t>CLAP?'HIGH FIVE!':'VIBE CAM'):cam.phase==='dj'?'DJ CAM':'VIBE CAM',cam.phase==='ask'?[]:pair.map(p=>p.name))
  this.cast.update(pair.map((p,i)=>({...p,role:'guest',until:0,action:hit?'':t?'cheer':'dance'})),beat,time,dt,calm,'',p=>{
   const side=pair.length<2?0:p.slot===cam.slots[0]?-1:1
   return {x:side*.62,y:0,z:0,angle:-side*(hit?.95:.3),scale:1}
  })
  const undo=t>0&&t<1.6&&pair.length===2?this.highFive(pair,t):null
  this.confetti.run(calm?-1:t-CLAP)
  renderer.setRenderTarget(target);renderer.render(this.scene,this.camera);renderer.setRenderTarget(null)
  undo?.()
 }
 /** Wind up, swing, palms meet, spring back. Joints are solved each frame, so any two heights touch. */
 highFive(pair,t){
  const roots=pair.map(p=>this.cast.roots.get(p.id)),rigs=roots.map(root=>{let b;root?.traverse(o=>{if(o.isSkinnedMesh)b=o.skeleton.bones});return b})
  if(!rigs[0]||!rigs[1])return null
  const ready=smooth(t,0,.24),swing=Math.min(1,Math.max(0,(t-.27)/(CLAP-.27)))**2,back=smooth(t,CLAP+.13,CLAP+.45),weight=ready*(1-smooth(t,1.2,1.55))
  rigs.forEach((b,i)=>{
   const s=i?-1:1,twist=(ready*(1-swing)*.3-swing*(1-back)*.22)*s*weight
   b[1].rotation.y+=twist*.4;b[2].rotation.y+=twist*.6;b[1].rotation.x+=(swing*(1-back)*.09-ready*(1-swing)*.05)*weight
   b[3].rotation.y+=s*.2*weight-twist*.6;roots[i].updateWorldMatrix(true,true)
  })
  const shoulders=rigs.map((b,i)=>b[7+i].getWorldPosition(vec())),y=(shoulders[0].y+shoulders[1].y)/2+.27
  const moves=rigs.map((b,i)=>{
   const s=i?-1:1,from=shoulders[i],length=b[9+i].position.length()+b[11+i].position.length()
   const touch=vec(-s*.024,y-.09,.04),dy=touch.y-from.y,dz=touch.z-from.z
   const step=touch.x-s*Math.sqrt(Math.max(.02,(length*.9)**2-dy*dy-dz*dz))-from.x,move=vec(step*smooth(t,.12,CLAP)*(1-smooth(t,1.1,1.6)))
   roots[i].position.add(move);roots[i].updateWorldMatrix(true,true);from.add(move)
   const cocked=from.clone().add(vec(-s*.03,.3,-.12)),wrist=cocked.lerp(touch,swing*(1-back*.45))
   wrist.y+=Math.sin(swing*Math.PI)*.05
   reach(b,i,wrist,vec(s,0,0),vec(-s*(.08+.47*(1-swing)+.1*back),1,0),vec(s*.1,-1,-.35),weight)
   return move
  })
  return ()=>roots.forEach((root,i)=>root.position.sub(moves[i]))
 }
 dispose(){this.cast.dispose();this.text.dispose();this.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}
}
