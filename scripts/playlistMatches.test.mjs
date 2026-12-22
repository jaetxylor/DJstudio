import assert from 'node:assert/strict'
import test from 'node:test'
import {libraryMatches} from '../app/playlistMatches.js'

const song={name:'Solar Drift',artist:'Kairo'}
const local={...song,id:'import-1',private:true}

test('a match reuses the original private audio, follows playlist order and allows repeats',()=>{
 const other={name:'Afterglow',artist:'Nami',id:'file-2',private:true}
 const matches=libraryMatches([other,song,{...song,artist:'Another artist'},song],[local,other])
 assert.deepEqual([...matches.keys()],[0,1,3])
 assert.equal(matches.get(0),other)
 assert.equal(matches.get(1),local)
 assert.equal(matches.get(3),local)
 assert.equal(libraryMatches([song],[]).size,0)
})
test('numbered filenames, Unicode tags and title-only tags with a named file',()=>{
 for(const record of [
  {...local,name:'01. Kairo - Solar Drift',artist:'Private practice'},
  {...local,name:'02 - Kairo – Solar Drift',artist:''},
  {...local,fileName:'03 Kairo - SOLAR  DRIFT.mp3',artist:'Private practice'},
  {...local,fileName:'04 - Solar Drift.wav',name:'04 - Solar Drift'},
  {...local,fileName:'0004.aac'}
 ])assert.equal(libraryMatches([song],[record]).get(0),record)
 const tagged={...local,artist:'城',name:'Ｃａｆｅ\u0301 日光'}
 assert.equal(libraryMatches([{name:'Café 日光',artist:'城'}],[tagged]).get(0),tagged)
 const numbered={...local,artist:'Private practice',name:'50 Cent - Track'}
 assert.equal(libraryMatches([{name:'Track',artist:'50 Cent'}],[numbered]).get(0),numbered)
})
test('version labels are part of the title and conflicting file tags disqualify a match',()=>{
 const remix={...song,name:'Solar Drift - Extended Mix'}
 const filename={...local,artist:'Private practice',name:'Kairo - Solar Drift - Extended Mix'}
 for(const record of [filename,{...local,...remix},{...local,...remix,fileName:remix.name+'.mp3'}]){
  assert.deepEqual([...libraryMatches([song,remix],[record]).keys()],[1])
 }
 for(const record of [
  {...local,artist:'Someone else',fileName:'Kairo - Solar Drift.mp3'},
  {...local,name:'Solar Drift (Remix)',fileName:'Kairo - Solar Drift.wav'},
  {...local,fileName:'Kairo - Solar Drift (Live).m4a'},
  {...local,name:'SolarDrift'}
 ])assert.equal(libraryMatches([song],[record]).size,0)
})
test('avoid title-only, studio, malformed, and ambiguous matches',()=>{
 for(const records of [
  [{...local,artist:'Private practice'}],[{...local,private:false}],[{...local,private:undefined}],
  [local,{...local,id:'file-2'}],[null,{},song]
 ])assert.equal(libraryMatches([song],records).size,0)
 assert.equal(libraryMatches([{name:song.name},null,{}],[local]).size,0)
 const version={...song,url:'one'}
 assert.equal(libraryMatches([version,{...song,url:'two'}],[local]).size,0)
 assert.equal(libraryMatches([version,version],[local,local]).size,2)
})
