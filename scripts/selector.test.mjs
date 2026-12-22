import {execFileSync} from 'node:child_process'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parseKey,estimateTone,readTags} from '../app/selectorTags.js'
import {train,transition,rate,restoreVotes,explain,harmonic,voteLimit,playingKey,uniquePicks} from '../app/selector.js'

const start={bpm:124,key:'8A',energy:6,genre:'Melodic House',language:'Instrumental',rank:2}
const rise={bpm:128,key:'9A',energy:8,genre:'Progressive House',language:'Instrumental',rank:1}
const smooth={bpm:126,key:'8A',energy:7,genre:'Deep House',language:'Instrumental',rank:3}
const personal={bpm:126,key:'8A',energy:7,genre:'Pop',language:'Mandarin',private:true}
test('model responds to energy direction, tempo changes, genre, vocals and key',()=>{
 const model=train()
 const score=(a,b,mode)=>model(transition(a,b,mode)).score
 assert.ok(score(start,smooth)>score(start,rise))
 assert.ok(score(start,smooth,'build')<score(start,rise,'build'))
 assert.ok(score(start,smooth)>score(start,{...smooth,bpm:164}))
 assert.ok(score(start,smooth)>score(start,{...smooth,key:'2B'}))
 assert.ok(score(start,smooth)>score(start,{...smooth,genre:'Pop'}))
 assert.ok(score(personal,personal)>score(personal,{...personal,language:'English'}))
 assert.ok(score(start,smooth)>score(start,{...smooth,rank:4}))
 assert.ok(score(start,{...smooth,energy:4},'ease')>score(start,smooth,'ease'))
 assert.equal(playingKey('8A',1,1),'3A')
 assert.equal(playingKey('8A',Math.pow(2,-1/12)),'1A')
 assert.equal(playingKey('8B',1,.5),'—')
 assert.ok(harmonic('1B','12B')>.8)
 assert.ok(harmonic('1B','1A')>.8)
 assert.match(explain(start,smooth),/2 BPM faster.*same key/)
 assert.match(explain({...start,bpm:130},smooth),/4 BPM slower/)
})
test('rating a transition changes rankings, generalizes to a similar candidate and can be undone',()=>{
 const profile=transition(start,rise),other=transition(start,smooth),variant=transition(start,{...rise,bpm:128.5})
 const base=train(),votes=rate([],profile,1),tuned=train(votes)
 assert.ok(base(profile).score<base(other).score)
 assert.ok(tuned(profile).score>tuned(other).score)
 assert.ok(tuned(variant).score>base(variant).score)
 assert.deepEqual(rate(votes,profile,1),[])
 const negative=rate(votes,profile,-1)
 assert.equal(negative.length,1)
 assert.ok(train(negative)(profile).score<base(profile).score)
})
test('only bounded musical descriptors can influence the learner',()=>{
 const profile=transition(start,{...personal,name:'A title',artist:'Me',id:'raw id',rank:1,url:'a reference',provider:'spotify',local:'data',peaks:[1,0]})
 assert.deepEqual(profile,transition(start,personal))
 const votes=Array.from({length:75},(_,k)=>({...profile,bpm:80+k,y:k%2?1:-1}))
 const saved=restoreVotes(JSON.stringify(votes))
 assert.equal(saved.length,voteLimit)
 assert.ok(Number.isFinite(train(saved)(profile).score))
 assert.deepEqual(restoreVotes('[{}]'),[])
 assert.deepEqual(restoreVotes('oops'),[])
 assert.deepEqual(restoreVotes('[null]'),[])
})
test('read MP3 tags and common vocal language codes, convert musical keys',()=>{
 const bytes=fs.readFileSync('public/music/0.mp3')
 assert.deepEqual(readTags(bytes),{artist:'Kairo',name:'Solar Drift',genre:'Melodic House',key:'8A'})
 const tagged=Buffer.from([73,68,51,4,0,0,0,0,0,14,84,76,65,78,0,0,0,4,0,0,3,99,109,110])
 assert.deepEqual(readTags(tagged),{language:'Mandarin'})
 assert.deepEqual(readTags(tagged.subarray(0,11)),{})
 assert.equal(parseKey('A minor'),'8A')
 assert.equal(parseKey('C'),'8B')
 assert.equal(parseKey('D♭'),'3B')
 assert.equal(parseKey('D#m'),'2A')
 assert.equal(parseKey('13B'),'')
})
test('estimate key from a musical triad and avoid labeling silence',()=>{
 const rate=22050,pcm=new Float32Array(rate*4),buf={sampleRate:rate,getChannelData:()=>pcm}
 assert.equal(estimateTone(buf).key,'—')
 for(let i=0;i<pcm.length;i++){
  const t=i/rate
  for(const f of [220,261.6256,329.6276])pcm[i]+=.2*Math.sin(2*Math.PI*f*t)
 }
 const analysis=estimateTone(buf)
 assert.equal(analysis.key,'8A')
 assert.ok(analysis.energy>=1&&analysis.energy<=10)
})
test('read local WAV, FLAC and MP4 metadata without requesting a service',{skip:!process.env.PHASE_TRACKS},()=>{
 for(const format of ['wav','flac','mp4']){
  const data=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=0.4',
   '-metadata','title=Blues','-metadata','genre=House','-metadata','artist=Jane','-metadata','language=eng',
   ...(format==='mp4'?['-movflags','frag_keyframe+empty_moov']:[]),'-f',format,'pipe:1'])
  const tags=readTags(data)
  assert.equal(tags.artist,'Jane')
  assert.equal(tags.name,'Blues')
  assert.equal(tags.genre,'House')
  if(format!=='mp4')assert.equal(tags.language,'English')
  assert.doesNotThrow(()=>readTags(data.slice(0,50)))
 }
})
test('duplicate recordings are omitted, preserving distinct mixes and the best available copy',()=>{
 const current={name:'Solar Drift',artist:'Kairo',duration:123.91}
 const alt={name:'Solar Drift (Radio Edit)',artist:'Kairo',duration:123}
 const next={name:'Afterglow',artist:'Nami',duration:120}
 const picks=uniquePicks([{t:{...current,name:'SOLAR DRIFT ',duration:124,private:true}},{t:next},{t:{...next,private:true}},{t:alt}],current)
 assert.deepEqual(picks,[{t:next},{t:alt}])
})
