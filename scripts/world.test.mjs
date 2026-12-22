import test from 'node:test'
import assert from 'node:assert/strict'
import {SCENES,WORLD,toWorld,toRoom,step} from '../app/world/map.js'

test('Room coordinates survive the trip to metres and back',()=>{
 for(const x of [-1,-.41,0,.41,1])for(const z of [-1,-.3,0,.3,1]){
  const back=toRoom(toWorld({x,z}))
  assert.ok(Math.abs(back.x-x)<1e-9&&Math.abs(back.z-z)<1e-9,`${x},${z}`)
 }
 assert.deepEqual([toWorld({x:-1,z:-1}),toWorld({x:1,z:1})],[{x:WORLD.x[0],z:WORLD.z[0]},{x:WORLD.x[1],z:WORLD.z[1]}])
})

test('Guests start on free floor and cannot walk through the stage or out of any background',()=>{
 const go=(scene,at,dx,dz)=>{for(let i=0;i<2000;i++)at=step(scene,at,dx,dz);return at}
 for(const scene of SCENES){
  for(const slot of [1,2]){
   const at=toWorld({x:(slot-1.5)*.82,z:0})
   for(const [dx,dz] of [[.05,0],[-.05,0],[0,.05],[0,-.05]]){
    const to=step(scene,at,dx,dz)
    assert.ok(Math.hypot(to.x-at.x,to.z-at.z)>.04,`${scene} spawn ${slot}`)
   }
  }
  assert.ok(go(scene,{x:0,z:2},0,-.05).z>-5.6,scene+' stage')
  const out=go(scene,{x:0,z:2},.05,.02)
  assert.ok(out.x<=WORLD.x[1]&&out.z<=WORLD.z[1],scene+' edge')
 }
})
