import assert from 'node:assert/strict'
import test from 'node:test'
import {spotifyPlaylist,readLists,restoreSource,matchSlots,localRecord} from '../app/playlists.js'
import {sourceKey} from '../app/sources.js'

const id='37i9dQZEVXbLRQDuF5jeBp'
const url='https://open.spotify.com/playlist/'+id
const canonicalTrack='https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
test('playlist links, URIs, localized shares and embed URLs normalize to one entry',()=>{
 for(const input of [
  'spotify:playlist:'+id,'spotify:user:someone:playlist:'+id,'open.spotify.com/playlist/'+id,
  url+'?si=secret#other',url+'/',url.replace('/playlist','/intl-sg/playlist'),
  url.replace('/playlist','/embed/playlist'),url.replace('/playlist','/user/example/playlist')
 ]){
  assert.equal(spotifyPlaylist(input)?.url,url)
 }
 assert.equal(spotifyPlaylist('https://spotify.link/example?foo=123',true)?.url,'https://spotify.link/example')
 for(const input of [null,'','https://open.spotify.com.evil/playlist/'+id,'https://evil@open.spotify.com/playlist/'+id,'http://open.spotify.com/playlist/'+id,canonicalTrack,'spotify:album:'+id,'spotify:playlist:short','javascript:alert(1)',url+'/another'])assert.equal(spotifyPlaylist(input,true),null)
})
test('user-selected Spotify account export keeps ordered song references only',()=>{
 const playlists=[{name:'Studio A',description:'not saved',items:[
  {track:{trackName:'Track one',artistName:'Someone',trackUri:'spotify:track:4uLU6hMCjMI75M1A2tKUQC'}},
  {track:null,localTrack:{trackName:'Track two'}},
  {track:null,episode:{name:'Skip this item'}},
  {track:{trackName:'Track three',trackUri:'javascript:alert(1)'}},null
 ]},{name:'Studio B',items:[{track:{trackName:'日光',artistName:'城'}}]}]
 const parsed=readLists(JSON.stringify({playlists}),'Playlist1.json')
 assert.deepEqual(parsed,[{name:'Studio A',songs:[{name:'Track one',artist:'Someone',url:canonicalTrack},{name:'Track two',artist:'',url:''},{name:'Track three',artist:'',url:''}]},{name:'Studio B',songs:[{name:'日光',artist:'城',url:''}]}])
 for(const s of ['','{','{"name":"Other"}','{"playlists":[{}]}','email,gender,username'])assert.deepEqual(readLists(s,'unrelated.json'),[])
})
test('CSV import preserves quoted titles, Unicode and direct song links',()=>{
 const csv='\ufeffTrack URI,Track Name,Artist Name(s),Album Name\r\nspotify:track:4uLU6hMCjMI75M1A2tKUQC,"Drift, ""Night""",星,Album\r\n,Afterglow,Nami,\n'
 assert.deepEqual(readLists(csv,'My set.csv'),[{name:'My set',songs:[{name:'Drift, "Night"',artist:'星',url:canonicalTrack},{name:'Afterglow',artist:'Nami',url:''}]}])
 assert.equal(readLists('Title;Artist\nSong;One','list.csv')[0].songs[0].name,'Song')
})
test('local pairing supports explicit slots, unique matches, ambiguous names and missing songs',()=>{
 const songs=['Solar Drift','Afterglow','Afterglow','Breathe','日光'].map((name,i)=>({name,artist:'Artist '+i}))
 const files=['01 - Solar Drift.mp3','Afterglow.wav','Artist 2 - Afterglow.mp3','Another.mp3','日光.flac','Unknown.mp3'].map((fileName,i)=>({fileName,meta:{},slot:i===3?3:undefined}))
 const paired=matchSlots(songs,files)
 assert.deepEqual(paired.map(x=>x.slot),[0,undefined,2,3,4,undefined])
 assert.deepEqual(matchSlots([],files).map(x=>x.slot),Array(6).fill(undefined))
})
test('private records exclude reference metadata and use independent keys, legacy single-file playlists migrate',()=>{
 const old={title:'Reference only',url,revision:1671338400,when:1671338400,meta:{bpm:124,duration:27,phase:0,peaks:[1,0,1]},fileName:'Original file.mp3'}
 const restored=restoreSource(old)
 assert.equal(restored.playlist,true)
 assert.equal(restored.files.length,1)
 assert.equal(sourceKey(restored,restored.files[0]),url)
 const file={id:'file-1',fileName:'New file.mp3',slot:4,meta:{...old.meta,genre:'House',name:'Local song',uri:url},url}
 assert.equal(sourceKey(restored,file),'file-1')
 for(const row of [restored.files[0],file]){
  const rec=localRecord(row,()=>null)
  assert.equal(rec.private,true)
  assert.equal(rec.bpm,124)
  assert.ok(!JSON.stringify(rec).includes(id))
  assert.ok(!JSON.stringify(rec).includes('Reference only'))
  assert.equal('slot' in rec,false)
 }
 assert.equal(localRecord(file).name,'Local song')
 assert.equal(localRecord(restored.files[0]).name,'Original file')
 assert.equal(restoreSource({url:'javascript:void(0)'}),null)
})
