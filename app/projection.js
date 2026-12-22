// Photo-matched interiors. Coordinates are measured on a 1672 x 941 capture.
// Distances are in metres. The far wall, ceiling, walls, floor and the
// booth have different depths and share a pinhole projection.
import * as THREE from 'three'
export const W=1672,H=941,F=1020,E=2.45
const halls={
 orbit:{depth:12,width:8.4,desk:[578,10.4],tint:'#9ebfff',rig:[[134,95],[289,168],[466,211],[603,225]],emit:[453,542],led:[[[415,429],[1265,429],[1265,550],[415,550]]],mirrors:[[835,401,53]]},
 'orbit-rear':{depth:12.2,width:7.4,tint:'#adcaff',rear:true,rig:[[25,214],[355,192],[493,256],[585,278]],emit:[255,498],led:[[[468,462],[1212,462],[1212,521],[468,521]]],mirrors:[[835,247,76]]},
 'midway-stage':{depth:12,width:7.6,desk:[589,9.65],tint:'#ff91cc',rig:[[304,23],[509,83],[648,44],[746,36]],emit:[420,556],led:[[[334,126],[591,211],[820,241],[1102,210],[1339,126],[1339,330],[1294,350],[1294,618],[374,619],[374,340],[334,300]],[[0,133],[104,251],[207,313],[374,386],[374,452],[249,417],[124,354],[0,251]],[[1289,411],[1451,365],[1554,293],[1672,178],[1672,292],[1554,376],[1451,432],[1289,463]],[[0,514],[374,551],[374,603],[0,597]],[[1301,548],[1672,504],[1672,588],[1301,594]]],keep:[[402,135,72,226],[1198,133,70,228],[578,598,516,28]],mirrors:[[839,262,82],[567,317,51],[1104,317,51],[662,208,24],[1010,208,24]]},
 midway:{depth:13.5,width:7.6,tint:'#ff91cc',rear:true,rig:[[191,12],[492,87],[646,42],[746,34]],emit:[343,455],mirrors:[[841,325,48],[838,79,19]],led:[[[0,489],[317,511],[562,548],[550,600],[0,581]],[[1672,489],[1354,511],[1113,548],[1123,600],[1672,581]],[[738,415],[935,415],[935,450],[738,450]],[[700,466],[978,466],[978,545],[700,545]],[[600,364],[1068,364],[1068,408],[600,408]]]},
 prism:{depth:12.7,width:6.2,desk:[496,8.3],tint:'#c27cff',rig:[[348,111],[527,265],[594,248],[686,284]],emit:[456,513],led:[[[661,504],[837,247],[1013,504]]],mirrors:[]}
}
export const art=(venue,view)=>{
 const back=view==='Gallery'||view==='Booth'
 const id=venue==='prism'?'prism':venue==='zouk'?back?'orbit-rear':'orbit':back?'midway':'midway-stage'
 return {id,...halls[id]}
}
export const point=(x,y,d)=>[(x-W/2)*d/F,E-(y-H/2)*d/F,-d]
export function surface(spec,x,y){
 const side=spec.width*F/Math.max(1,Math.abs(x-W*.5))
 const wall=spec.depth-.5*Math.pow(2*x/W-1,2)
 const floor=y>H*.5?E*F/(y-H*.5):Infinity
 const roof=y<H*.5?4.25*F/(H*.5-y):Infinity
 return Math.min(wall,side,floor,roof)
}
// Everything the LED screens cover in the photo, minus what hangs or stands in front.
export function screenMask(spec){
 const map=document.createElement('canvas')
 map.width=W;map.height=H
 const c=map.getContext('2d')
 c.fillStyle='#020205'
 for(const strip of spec.led){c.beginPath();for(const at of strip)c.lineTo(...at);c.fill()}
 c.globalCompositeOperation='destination-out'
 for(const [x,y,r] of spec.mirrors){c.beginPath();c.arc(x,y,r,0,7);c.fill()}
 for(const box of spec.keep||[])c.fillRect(...box)
 return map
}
export function projectionMesh(spec,image,dark){
 const tex=new THREE.Texture(image)
 tex.needsUpdate=true
 tex.anisotropy=4
 const mask=new THREE.CanvasTexture(dark)
 const geom=new THREE.PlaneGeometry(W,H,72,48)
 const pos=geom.getAttribute('position')
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i)+W*.5,y=H*.5-pos.getY(i)
  pos.setXYZ(i,...point(x,y,surface(spec,x,y)))
 }
 const m=new THREE.ShaderMaterial({
  uniforms:{plate:{value:tex},exposure:{value:1},mask:{value:mask},off:{value:0}},side:THREE.DoubleSide,
  vertexShader:`
    varying vec3 capture;
    void main() {
      capture=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    uniform sampler2D plate,mask;
    uniform float exposure,off;
    varying vec3 capture;
    void main(){
      vec2 uv=vec2(.5)+vec2(capture.x,capture.y-2.45)*1020./(-capture.z*vec2(1672.,941.));
      gl_FragColor=vec4(texture2D(plate,uv).rgb*exposure*(1.-off*texture2D(mask,uv).a),1.);
    }`
 })
 const mesh=new THREE.Mesh(geom,m)
 mesh.frustumCulled=false
 mesh.renderOrder=-10
 const group=new THREE.Group()
 group.add(mesh)
 let desk=null
 if(spec.desk){
   // Real depth occlusion keeps the performer behind the mixer, even
   // when friends cross in front and when the viewer moves sideways.
   const [top,d]=spec.desk
   const near=d-.39,mid=point(W*.5,top,near)[1]
   desk=new THREE.Mesh(new THREE.PlaneGeometry(2.45,2.6),new THREE.MeshBasicMaterial({colorWrite:false}))
   desk.position.set(0,mid-1.3,-near)
   desk.renderOrder=-4
   group.add(desk)
 }
 return {group,material:m,dispose(){group.removeFromParent();mask.dispose();geom.dispose();m.dispose();tex.dispose();desk?.geometry.dispose();desk?.material.dispose()}}
}
export function putCamera(camera,w,h,view,offset,gl){
 const zoom=({Decks:2.46,Booth:1.42,Rail:1.27,Floor:1,Gallery:1})[view]||1
 const k=Math.max(w/W,h/H)*zoom*(gl?1.048:1)
 const dx=gl?(view==='Rail'?.54:0)+offset.x*.14:0
 const dy=gl?(view==='Rail'?.29:0)+offset.y*.055:0
 const spanX=Math.max(0,(W-w/k)*.5)
 const spanY=Math.max(0,(H-h/k)*.5)
 const x=W*.5-w/k*.5+spanX*(view==='Rail'?-.36:0)+offset.x*spanX*.49
 const y=H*.5-h/k*.5+spanY*(view==='Decks'?.24:view==='Booth'?.59:.14)+offset.y*spanY*.42
 camera.fov=Math.atan(.5*H/F)*360/Math.PI
 camera.setViewOffset(W,H,x,y,w/k,h/k)
 camera.position.set(dx,E+dy,0)
 camera.updateMatrixWorld()
 return {x,y,k,dx,dy}
}
export function place(spec,p){
 if(p.role==='dj'){
  if(!spec.desk)return null
  const [y,d]=spec.desk
  return {x:0,y:point(836,y,d)[1]-1.055,z:-d,angle:0,scale:1}
 }
 const s=spec.rear?-1:1
 const inward=spec.rear?.06:.27
 // Keep a full body radius between the dancer and the front of the riser.
 const z=Math.max(spec.desk?1-spec.desk[1]:-Infinity,-7.38+s*p.z*1.48)
 return {x:p.x*2.47*s,y:0,z,angle:(s===1?Math.PI:0)+p.x*inward,scale:1}
}
export function shadowMap(){
 const map=document.createElement('canvas')
 map.width=map.height=128
 const c=map.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'rgba(1,0,9,.94)');g.addColorStop(.54,'rgba(3,2,13,.48)');g.addColorStop(1,'rgba(4,2,16,0)')
 c.fillStyle=g;c.fillRect(0,0,128,128)
 return map
}
