import test from 'node:test'
import assert from 'node:assert/strict'
import {showLevels} from '../app/show.js'

const on={lights:true,lasers:true,smoke:true,led:true,reactive:true}
const state=(show={},more={})=>({show:{...on,...show},intensity:.8,level:.5,bpm:124,...more})

test('Each show button turns off its own effect and no other',()=>{
 const all=showLevels(state(),0)
 for(const key of ['lights','lasers','smoke','led']){
  assert.ok(all[key]>0,key)
  assert.deepEqual(showLevels(state({[key]:false}),0),{...all,[key]:0})
 }
})

test('Beat lifts lights, lasers and screen together, and is steady when off or silent',()=>{
 const hit=showLevels(state(),8),rest=showLevels(state(),8.9)
 for(const key of ['lights','lasers','led'])assert.ok(hit[key]>rest[key]*1.2,key)
 assert.equal(hit.lights,hit.led)
 assert.equal(hit.lights,hit.lasers)
 for(const still of [state({reactive:false}),state({},{level:0})])assert.deepEqual(showLevels(still,8),showLevels(still,8.9))
})

test('No song flashes the lights three times a second',()=>{
 for(let bpm=60;bpm<=240;bpm++){
  let flashes=0,last=0
  for(let t=0;t<10;t+=.005){
   const {pulse}=showLevels(state({},{bpm}),t*bpm/60)
   if(pulse>last+.3)flashes++
   last=pulse
  }
  assert.ok(flashes/10<3,`${bpm} BPM: ${flashes/10} a second`)
 }
})

test('Reduced motion stays dimmer, steady and free of lasers and smoke',()=>{
 const calm=showLevels(state(),8,true)
 assert.deepEqual(calm,showLevels(state(),8.9,true))
 assert.ok(calm.lights<showLevels(state(),8.9).lights)
 assert.equal(calm.lasers+calm.smoke+calm.pulse,0)
})
