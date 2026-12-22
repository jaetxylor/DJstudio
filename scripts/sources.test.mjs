import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import fs from 'node:fs'
import {parseLink} from '../app/sources.js'

test('music links resolve to known providers without share trackers',()=>{
 const track='4uLU6hMCjMI75M1A2tKUQC'
 const links=[
  ['https://youtu.be/more-MUSIC1?si=abc','youtube','https://music.youtube.com/watch?v=more-MUSIC1'],
  ['https://music.youtube.com/watch?v=more-MUSIC1&list=RDabc1234','youtube','https://music.youtube.com/watch?v=more-MUSIC1'],
  ['https://open.spotify.com/intl-sg/track/'+track+'?si=abc','spotify','https://open.spotify.com/track/'+track],
  ['spotify:track:'+track,'spotify','https://open.spotify.com/track/'+track],
  ['https://soundcloud.com/kairo/solar-drift?utm_campaign=x','soundcloud','https://soundcloud.com/kairo/solar-drift'],
  ['https://on.soundcloud.com/exAMPle?si=x','soundcloud','https://on.soundcloud.com/exAMPle']
 ]
 for(const [input,provider,url] of links){
  assert.equal(parseLink(input)?.url,url)
  assert.equal(parseLink(input)?.provider,provider)
 }
})
test('untrusted locations, nonsecure schemes and partial links stay out of the collection',()=>{
 for(const u of ['http://soundcloud.com/user/song','https://soundcloud.com.example.com/user/song','https://a@music.youtube.com/watch?v=more-MUSIC1','javascript:void(0)','https://open.spotify.com/track/bad','https://music.youtube.com/watch?list=']) assert.equal(parseLink(u),null)
})
test('transpose worklet clears both delay lines after audio input disconnects',()=>{
 let Processor
 vm.runInNewContext(fs.readFileSync('public/pitch.js','utf8'),{sampleRate:48000,AudioWorkletProcessor:class{port={}},registerProcessor(_,p){Processor=p}})
 const fx=new Processor()
 const signal=v=>[new Float32Array(128).fill(v),new Float32Array(128).fill(v)]
 for(let i=0;i<40;i++) fx.process([signal(.7)],[signal(0)])
 fx.process([[]],[signal(0)])
 fx.port.onmessage({data:1.1})
 for(let i=0;i<32;i++){
  const out=signal(0)
  fx.process([signal(0)],[out])
  assert.ok(out.every(channel=>channel.every(v=>v===0)))
 }
 fx.port.onmessage({data:'dispose'})
 assert.equal(fx.process([signal(1)],[signal(0)]),false)
})
