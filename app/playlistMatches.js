// Keep version labels and word boundaries. A remix must never collapse into
// the original, even when that is the only copy available on the device.
function normalize(value){
 return typeof value==='string'?value.normalize('NFKC').trim().toLowerCase()
  .replace(/[‐‑‒–—−]/g,'-').replace(/[‘’]/g,"'").replace(/\s+/g,' '):''
}
function key(artist,title){
 if(!artist||!title||['private practice','unknown artist','unknown','various artists'].includes(artist))return
 if(['private audio','unknown title','unknown'].includes(title))return
 return JSON.stringify([artist,title])
}
function fileKey(record){
 const artist=normalize(record.artist),tagged=artist&&artist!=='private practice'
 const name=normalize(record.name)
 const stem=normalize(record.fileName).replace(/\.[^.]+$/,'')
 // A normal library import may only expose the filename stem as its name.
 const raw=stem||name
 const base=raw.replace(/^(?:\d{1,3}\s*[-._]\s*|0\d )/,'')
 const parts=/^(.+?) - (.+)$/.exec(base)
 if(parts){
  const [,who,title]=parts
  // A file named after the title alone can include " - Remix".
  if(tagged&&artist!==who)return name===raw||name===base?key(artist,name):undefined
  if(name&&name!==raw&&name!==base&&name!==title)return
  return key(who,title)
 }
 if(tagged)return key(artist,stem&&name===stem?base:name)
}

// This is a lookup only. Each returned record still belongs to its original
// source. Deleting that source does not leave a copy in another playlist.
export function libraryMatches(songs,records){
 const files=new Map(),urls=new Map(),matches=new Map()
 if(!songs.length||!records.length)return matches
 for(const record of records){
  if(record?.private!==true||!record.id)continue
  const id=fileKey(record)
  if(!id)continue
  if(!files.has(id))files.set(id,record)
  else if(files.get(id)?.id!==record.id)files.set(id,null)
 }
 // Distinct song URLs with identical tags may be different recordings.
 const keys=songs.map(song=>{
  const id=key(normalize(song?.artist),normalize(song?.name))
  if(id&&song.url){
   if(!urls.has(id))urls.set(id,song.url)
   else if(urls.get(id)!==song.url)urls.set(id,null)
  }
  return id
 })
 keys.forEach((id,i)=>{
  const file=files.get(id)
  if(file&&urls.get(id)!==null)matches.set(i,file)
 })
 return matches
}
