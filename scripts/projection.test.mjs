import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {art,projectionMesh,point,surface,place,putCamera,W,H} from '../app/projection.js'
const forward=['Floor','Decks','Rail']
const views=['prism','zouk','marquee'].flatMap(venue=>(venue==='prism'?forward:[...forward,'Gallery','Booth']).map(view=>[venue,view]))
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} vs ${b}`)

test('The software and 3D lenses project the source geometry onto the same pixels',()=>{
 for(const [v,view] of views){
  const spec=art(v,view)
  const layer=projectionMesh(spec,{width:W,height:H})
  const xyz=layer.group.children[0].geometry.attributes.position
  assert.equal(layer.group.children.length,spec.desk?2:1)
  for(const [w,h] of [[390,844],[820,1050],[1500,900]]){
   const camera=new THREE.PerspectiveCamera(45,1,.1,40)
   const {x,y,k}=putCamera(camera,w,h,view,{x:0,y:0},false)
   for(let i=0;i<xyz.count;i+=67){
    const u=W*(i%73)/72, r=H*Math.floor(i/73)/48
    const p=new THREE.Vector3().fromBufferAttribute(xyz,i).project(camera)
    close((p.x+1)*w/2,(u-x)*k)
    close((1-p.y)*h/2,(r-y)*k)
    assert.ok(p.z>0&&p.z<1)
   }
  }
  layer.dispose()
 }
})
test('The console hides the lower body of the DJ and dancers stay in front',()=>{
 for(const [v,view] of views){
  const spec=art(v,view)
  const dj=place(spec,{role:'dj'})
  assert.ok(point(W*.5,H,surface(spec,W*.5,H))[1]<.001)
  if(spec.rear){assert.equal(dj,null);continue}
  const [y,d]=spec.desk
  close(dj.y+1.055,point(W*.5,y,d)[1])
  assert.ok(-dj.z<surface(spec,W*.5,y))
  for(const z of [-1,0,1])assert.ok(place(spec,{role:'guest',x:0,z}).z>=dj.z+1)
 }
})
test('The two club lenses face opposite directions across the same dance floor',()=>{
 for(const v of ['zouk','marquee']){
  const guest={role:'guest',x:.42,z:.28}
  const a=place(art(v,'Floor'),guest),b=place(art(v,'Booth'),guest)
  close(a.x,-b.x)
  close((a.z+b.z)/2,-7.38)
  assert.ok(Math.cos(a.angle)<0 && Math.cos(b.angle)>0)
 }
})
