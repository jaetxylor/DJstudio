// Resolve known share URL forms locally. A web link never enters the audio graph.
export const sources={
 youtube:{name:'YouTube Music',color:'#ff5666',home:'https://music.youtube.com/',find:q=>'https://music.youtube.com/search?q='+encodeURIComponent(q)},
 spotify:{name:'Spotify',color:'#40dc86',home:'https://open.spotify.com/',find:q=>'https://open.spotify.com/search/'+encodeURIComponent(q)},
 soundcloud:{name:'SoundCloud',color:'#ff914e',home:'https://soundcloud.com/',find:q=>'https://soundcloud.com/search/sounds?q='+encodeURIComponent(q)}
}
export function parseLink(raw){
 try{
  const value=raw.trim()
  const uri=value.match(/^spotify:(?:user:[^:]+:)?(track|playlist|album):([a-zA-Z0-9]{22})$/)
  if(uri)return parseLink('https://open.spotify.com/'+uri[1]+'/'+uri[2])
  const u=new URL(/^(?:open\.spotify\.com|spotify\.link|spotify\.app\.link)\//i.test(value)?'https://'+value:value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1700)return null
  const h=u.hostname.toLowerCase(),clean=u.pathname.replace(/\/$/,'')
  if(['youtube.com','music.youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(h)){
   const id=h==='youtu.be'?clean.slice(1):clean==='/watch'?u.searchParams.get('v'):null
   const list=u.searchParams.get('list')
   if(/^[\w-]{11}$/.test(id||''))return {provider:'youtube',url:sources.youtube.home+'watch?v='+id,slug:'Track '+id}
   if(['/playlist','/watch'].includes(clean)&&/^[\w-]{8,130}$/.test(list||''))return {provider:'youtube',url:sources.youtube.home+'playlist?list='+list,slug:'Playlist '+list.slice(0,8)}
  }
  if(h==='open.spotify.com'){
   const match=clean.match(/^\/(?:intl-[\w-]+\/)?(?:embed\/|user\/[\w-]+\/)?(track|playlist|album)\/([a-zA-Z0-9]{22})$/)
   if(match)return {provider:'spotify',url:sources.spotify.home+match[1]+'/'+match[2],slug:match[1][0].toUpperCase()+match[1].slice(1)+' '+match[2].slice(0,7)}
  }
  if((h==='spotify.link'||h==='spotify.app.link'||h==='on.soundcloud.com')&&/^\/[\w-]{4,120}$/.test(clean))return {provider:h==='on.soundcloud.com'?'soundcloud':'spotify',url:u.origin+clean,slug:'Shared link '+clean.slice(1,9)}
  if(['soundcloud.com','www.soundcloud.com','m.soundcloud.com'].includes(h)){
   const m=clean.match(/^\/([\w-]+)\/(?:sets\/)?([\w-]+)(?:\/s-[\w-]+)?$/)
   if(m)return {provider:'soundcloud',url:'https://soundcloud.com'+clean,slug:(m[1]+' · '+m[2]).replaceAll('-',' ')}
  }
 }catch{}
 return null
}
let database
function open(){
 if(!database)database=new Promise((ok,fail)=>{
  const req=indexedDB.open('phase-private-sources',1)
  req.onupgradeneeded=()=>{req.result.createObjectStore('links',{keyPath:'url'});req.result.createObjectStore('files')}
  req.onerror=()=>fail(req.error)
  req.onsuccess=()=>ok(req.result)
 })
 return database
}
async function access(mode,fn){
 const db=await open()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['links','files'],mode)
  const req=fn(tx.objectStore('links'),tx.objectStore('files'))
  tx.oncomplete=()=>resolve(req?.result)
  tx.onabort=()=>reject(tx.error)
  tx.onerror=()=>reject(tx.error)
 })
}
export const getSources=()=>access('readonly',links=>links.getAll())
export const getFile=url=>access('readonly',(_,files)=>files.get(url))
// All file copies and the list that owns them are updated in the same transaction.
// Pre-playlist versions stored at most one audio blob keyed directly by the link.
export const sourceKey=(owner,record)=>record.legacy?owner.url:record.id
export const putSource=(entry,add,remove=[])=>access('readwrite',(links,files)=>{
 for(const key of remove)files.delete(key)
 if(add)files.put(add.file,add.id)
 return links.put(entry)
})
export const removeSource=item=>access('readwrite',(links,files)=>{
 for(const row of item.files)files.delete(sourceKey(item,row))
 return links.delete(item.url)
})
