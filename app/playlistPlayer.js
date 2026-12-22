import {libraryMatches} from './playlistMatches.js'
import {readLists} from './playlists.js'

// Keep references separate from playable audio. Matches are derived each time
// the local library changes, so removing a source never leaves an audio alias.
export function playlistRows(item,records){
 const {songs,files}=item
 const own=new Set(files.map(f=>f.id))
 const slots=new Map(files.filter(f=>songs[f.slot]).map(f=>[f.slot,f]))
 const matches=songs.length?libraryMatches(songs,[...records.values()].filter(t=>!own.has(t.id))):new Map()
 const rows=songs.map((song,i)=>{
  const file=slots.get(i)
  return {i,song,file,record:file?records.get(file.id):matches.get(i)}
 })
 for(const file of files)if(!songs[file.slot])rows.push({file,record:records.get(file.id),extra:!!songs.length})
 return rows
}

export function playableTracks(rows){
 const result=new Map()
 for(const {record,extra} of rows){
  if(!extra&&record?.private&&!result.has(record.id))result.set(record.id,record)
 }
 return [...result.values()]
}

// A simple list lets someone key in a few favourites without a full export.
// Reject partial lists so a bad paste can't silently replace a saved order.
export function pastedTracks(raw){
 const input=raw.trim()
 if(!input)return []
 const lists=readLists(input,'My playlist.csv')
 if(lists.length)return lists
 const songs=[]
 for(const line of input.split(/\r?\n/)){
  if(!line.trim())continue
  if(line.length>1000)return []
  const m=line.trim().match(/^(.+?)\s[-–—]\s(.+)$/)
  if(!m||!m[1].trim()||!m[2].trim())return []
  songs.push({name:m[2].trim().slice(0,220),artist:m[1].trim().slice(0,220),url:''})
 }
 return songs.length?[{name:'My playlist',songs}]:[]
}

export async function cuePrivate(bus,targets){
 if(!targets.length||targets.length>2||targets.some(({record,deck})=>!record?.private||!bus.decks.includes(deck)))throw Error('Select local audio for a deck.')
 const start=targets.map(({deck})=>deck.track)
 function check(){
  if(bus.live)throw Error('End your live set to mix private files.')
  if(targets.some(({deck},i)=>deck.track!==start[i]||deck.playing||deck.pending))throw Error('Pause the selected decks and try again.')
 }
 check()
 await bus.unlock()
 // Decode in sequence for tablet memory limits. Leave both tracks intact
 // if a file is missing or if the user started playing during the read.
 const prepared=[]
 for(const {record,buffer} of targets){
  check()
  const local=buffer||await record.fetchAudio()
  if(!local)throw Error('Audio missing. Choose the file again.')
  prepared.push({...record,local})
 }
 check()
 targets.forEach(({deck},i)=>deck.load(prepared[i]))
}
