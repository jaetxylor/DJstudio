import assert from 'node:assert/strict'
import test from 'node:test'
import {playlistRows,playableTracks,cuePrivate,pastedTracks} from '../app/playlistPlayer.js'
import {matchSlots} from '../app/playlists.js'

const first={name:'First',artist:'Singer A'},last={name:'Last',artist:'Singer B'}
const local=(meta,id)=>({...meta,id,private:true,fetchAudio:async()=>({audio:id})})
const tracks=[local(last,'import-last'),local(first,'file-first'),local({name:'Another song'},'extra')]
const library=new Map(tracks.map(t=>[t.id,t]))
const busFor=()=>({unlock:async()=>{},decks:['A','B'].map(id=>({track:{id},load(track){this.track=track}}))})
const pair=bus=>bus.decks.map((deck,i)=>({deck,record:tracks[i]}))

test('paste tracks preserves Unicode, order and version titles, rejects partial or link-only lists',()=>{
 const [list]=pastedTracks('Singer A – First\n\n星 - Night - Extended Mix\nSinger B — Last')
 assert.deepEqual(list.songs.map(t=>[t.artist,t.name]),[['Singer A','First'],['星','Night - Extended Mix'],['Singer B','Last']])
 assert.equal(pastedTracks('Track Name,Artist\nSong 1,Player')[0].songs[0].name,'Song 1')
 for(const input of ['Singer A - First\nincorrect','https://open.spotify.com/playlist/37i9dQZEVXbLRQDuF5jeBp','spotify:track:4uLU6hMCjMI75M1A2tKUQC',''])assert.deepEqual(pastedTracks(input),[])
})
test('queue uses the first two distinct ready playlist songs, omits unrelated files and removed library audio',()=>{
 const item={songs:[{name:'Missing'},first,first,last],files:[{id:'extra'}]}
 const rows=playlistRows(item,library)
 assert.equal(rows[0].record,undefined)
 assert.equal(rows.at(-1).extra,true)
 assert.deepEqual(playableTracks(rows),[tracks[1],tracks[0]])
 assert.deepEqual(playableTracks(playlistRows(item,new Map([['extra',tracks[2]]]))),[])
 assert.deepEqual(playableTracks(playlistRows({...item,songs:[]},library)),[tracks[2]])
})
test('manual pair overrides automatic matches and avoids conflicting tags on reimport',()=>{
 const file={fileName:'First.wav',meta:{...first,artist:'Someone else'},id:'extra'}
 assert.equal(matchSlots([first],[file])[0].slot,undefined)
 assert.equal(matchSlots([first],[{...file,meta:{...first,name:'First (Live)'}}])[0].slot,undefined)
 const files=matchSlots([first],[{...file,slot:0}])
 assert.equal(playlistRows({songs:[first],files},library)[0].record.id,'extra')
})
test('cue two private tracks in order and reuse a directly selected file without decoding twice',async()=>{
 const bus=busFor()
 await cuePrivate(bus,pair(bus))
 assert.deepEqual(bus.decks.map(d=>d.track.local.audio),['import-last','file-first'])
 assert.ok(bus.decks.every(d=>d.track.private))
 const buffer={decoded:true}
 await cuePrivate(bus,[{deck:bus.decks[1],record:{private:true},buffer}])
 assert.equal(bus.decks[1].track.local,buffer)
})
test('a failed second decode, active deck or live room leaves the pair intact',async()=>{
 for(const scenario of ['error','live','start','playing','pending','replace','missing','stream']){
  const bus=busFor(),targets=pair(bus)
  if(scenario==='live')bus.live=true
  if(scenario==='playing')bus.decks[0].playing=true
  if(scenario==='stream')targets[0].record={private:false,url:'spotify:track:example'}
  targets[1].record={private:true,fetchAudio:async()=>{
   if(scenario==='error')throw Error('File missing')
   if(scenario==='missing')return null
   if(scenario==='start')bus.live=true
   if(scenario==='pending')bus.decks[1].pending={}
   if(scenario==='replace')bus.decks[1].track={id:'C'}
   return {}
  }}
  await assert.rejects(cuePrivate(bus,targets))
  assert.deepEqual(bus.decks.map(d=>d.track.id),['A',scenario==='replace'?'C':'B'])
 }
})
