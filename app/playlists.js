import {parseLink} from './sources.js'

const text=value=>typeof value==='string'?value.trim().slice(0,220):''
export function spotifyPlaylist(value,acceptShort=false){
 const link=parseLink(value)
 if(link?.provider!=='spotify')return null
 if(link.url.startsWith('https://open.spotify.com/playlist/'))return link
 if(acceptShort&&/^https:\/\/spotify\.(app\.)?link\//.test(link.url))return link
 return null
}

export function restoreSource(entry){
 const link=parseLink(entry?.url)
 if(!link)return null
 const files=Array.isArray(entry.files)?entry.files.slice():[]
 if(!files.length&&entry.meta){
  files.push({
   id:'file-'+(entry.revision||entry.when)+'-'+entry.fileName,legacy:true,revision:entry.revision,
   meta:entry.meta,fileName:entry.fileName
  })
 }
 const playlist=!!spotifyPlaylist(link.url,entry.playlist===true)
 return {...link,playlist,files,when:entry.when,title:entry.title||link.slug,songs:playlist?entry.songs||[]:[]}
}

// File tags and the waveform are the only source of recommendation features.
// URL, imported playlist rows, song order and custom source labels are never copied.
export function localRecord(row,fetchAudio){
 const {name,artist,genre,key,language,energy,bpm,phase,peaks,duration}=row.meta
 return {
  id:row.id,private:true,revision:row.revision,fetchAudio,fileName:row.fileName,
  name:text(name)||text(row.fileName).replace(/\.[^.]+$/,'')||'Private audio',
  artist:text(artist)||'Private practice',genre:text(genre)||'Local',key:text(key)||'—',
  language:text(language),energy,bpm,phase,peaks,duration
 }
}

function song(name,artist,rawURL){
 const title=text(name)
 if(!title)return null
 const link=parseLink(rawURL)
 const url=link?.url.startsWith('https://open.spotify.com/track/')?link.url:''
 return {name:title,artist:text(artist),url}
}

// Read just the playlist names and track references from a user-selected export.
// Skip podcast episodes and unrelated Spotify account files.
function fromJSON(data){
 const playlists=Array.isArray(data)?data:(Array.isArray(data?.playlists)?data.playlists:[data])
 return playlists.map(list=>{
  const items=list?.items||list?.tracks?.items||list?.tracks
  if(!Array.isArray(items))return null
  const songs=items.map(item=>{
   const track=item?.track||item?.localTrack||item
   if(!track||item?.episode||track.type==='episode')return null
   return song(track.trackName||track.name||track.title,track.artistName||track.artist||track.artists?.[0]?.name,track.trackUri||track.trackURI||track.uri||track.external_urls?.spotify)
  }).filter(Boolean)
  return songs.length?{name:text(list.name)||'My playlist',songs}:null
 }).filter(Boolean)
}

function csvRows(raw){
 const first=raw.split(/\r?\n/,1)[0]
 const delimiter=first.includes('\t')?'\t':first.includes(';')&&!first.includes(',')?';':','
 const rows=[]
 let quoted=false,field='',row=[]
 for(let i=0;i<raw.length;i++){
  const ch=raw[i]
  if(ch==='"'){
   if(quoted&&raw[i+1]==='"'){field+='"';i++}
   else quoted=!quoted
  }else if(!quoted&&(ch===delimiter||ch==='\r'||ch==='\n')){
   row.push(field);field=''
   if(ch!==delimiter){rows.push(row);row=[];if(ch==='\r'&&raw[i+1]==='\n')i++}
  }else field+=ch
 }
 if(quoted)return []
 if(field||row.length)rows.push([...row,field])
 return rows
}

function fromCSV(raw,name){
 const [headers=[],...rows]=csvRows(raw)
 const keys=headers.map(k=>k.toLowerCase().replace(/[^a-z]/g,''))
 const column=(...names)=>keys.findIndex(k=>names.includes(k))
 const TITLE=column('trackname','name','title','track','song','songname')
 if(TITLE<0)return []
 const ARTIST=column('artistnames','artistname','artist','artists')
 const URI=column('trackuri','trackurl','uri','spotifyuri','spotifytrackuri','url')
 const songs=rows.map(row=>song(row[TITLE],row[ARTIST],row[URI])).filter(Boolean)
 return songs.length?[{name:text(name).replace(/\.(csv|tsv)$/i,'')||'My playlist',songs}]:[]
}

export function readLists(raw,fileName){
 const data=raw.trim()
 try{return /^[\[{]/.test(data)?fromJSON(JSON.parse(data)):fromCSV(data,fileName)}catch{return []}
}

// Matching is only a display convenience for a local playlist. Ambiguous titles
// stay unassigned, including duplicated songs and alternate mixes.
function clean(value){return text(value).normalize('NFKC').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu,'')}
export function matchSlots(songs,files){
 const titles=new Map(),used=new Set()
 function index(key,i){if(key)titles.set(key,titles.has(key)&&titles.get(key)!==i?null:i)}
 songs.forEach(({name,artist},i)=>{
  index(clean(name),i)
  if(artist){index(clean(artist+name),i);index(clean(name+artist),i)}
 })
 return files.map(file=>{
  const name=text(file.fileName).replace(/\.[^.]+$/,'')
  const candidates=[file.slot,titles.get(clean((file.meta.artist||'')+(file.meta.name||''))),titles.get(clean(file.meta.name)),titles.get(clean(name)),titles.get(clean(name.replace(/^\d+[\s._-]+/,'')))]
  const slot=candidates.find((i,index)=>{
   if(!Number.isInteger(i)||!songs[i]||used.has(i))return false
   // Explicit pairings take precedence. Never fall back to a title-only
   // match that conflicts with the artist or version in a file's tags.
   if(index===0)return true
   const artist=clean(file.meta.artist),title=clean(file.meta.name)
   return (!artist||!clean(songs[i].artist)||artist===clean(songs[i].artist))&&
    (!title||title===clean(songs[i].name))
  })
  if(slot!==undefined)used.add(slot)
  return {...file,slot}
 })
}
