import * as THREE from 'three'
import {createHumans} from './humans.js'
// One avatar dancing at 120 BPM. Falls back to the software renderer, like the venues.
export function createPreview(root,look){
 const canvas=root.appendChild(document.createElement('canvas')),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(27,1,.1,20)
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,cast=createHumans(scene)
 let renderer,soft,raf,last=0
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(context){
  renderer=new THREE.WebGLRenderer({canvas,context,alpha:true})
  const key=new THREE.DirectionalLight(0xffeedd,2.2),left=new THREE.DirectionalLight(0x438cff,1.6),right=new THREE.DirectionalLight(0xec429b,1.6)
  key.position.set(.5,2,5);left.position.set(-4,2,-2);right.position.set(4,2,-2)
  scene.add(new THREE.HemisphereLight(0xffffff,0x554466,1.9),key,left,right)
 }else soft=canvas.getContext('2d')
 camera.position.set(0,1.2,4.7);camera.lookAt(0,1.02,0)
 function draw(now){
  raf=requestAnimationFrame(draw)
  const ratio=Math.min(devicePixelRatio||1,2),w=Math.round(root.clientWidth*ratio),h=Math.round(root.clientHeight*ratio)
  if(!w||!h)return
  if(canvas.width!==w||canvas.height!==h){
   if(renderer)renderer.setSize(w,h,false)
   else{canvas.width=w;canvas.height=h}
   camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  const t=now/1000,dt=Math.min(.1,t-last);last=t
  cast.update([{id:'me',role:'guest',look:look(),action:'dance',until:0}],t*2,t,dt,calm,'me',()=>({x:0,y:0,z:0,angle:.25,scale:1}))
  root.classList.toggle('ready',!!cast.roots.get('me')?.children.length)
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  if(renderer)renderer.render(scene,camera)
  else{soft.clearRect(0,0,w,h);cast.drawCPU(soft,camera)}
 }
 raf=requestAnimationFrame(draw)
 return ()=>{cancelAnimationFrame(raf);cast.dispose();renderer?.dispose();renderer?.forceContextLoss();canvas.remove()}
}
