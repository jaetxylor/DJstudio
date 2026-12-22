import {useRef,useState} from 'react'
import {ChevronDown,ChevronUp,ExternalLink,FileMusic,FileText,LoaderCircle,PencilLine,Search,Sparkles,X} from 'lucide-react'
import {readLists,matchSlots} from './playlists.js'
import {fmt,side} from './desk'

export function Playlist({item,mark,open,toggle,busy,bus,onPick,onLoad,onDrop,onRemove,onSave,onRecommend,records}){
 const listInput=useRef()
 const [choices,choose]=useState(null),[index,setIndex]=useState(0),[error,fail]=useState(''),[editing,rename]=useState(false)
 const [draft,write]=useState(item.title),[q,search]=useState(''),[limit,more]=useState(20)
 const {files,songs}=item
 const count=files.length
 const blocked=!!busy||!!bus.live
 async function read(e){
  const file=e.target.files?.[0];e.target.value=''
  if(!file||blocked)return
  fail('');choose(null)
  if(file.size>30e6)return fail('Choose a playlist export under 30 MB.')
  try{
   const lists=readLists(await file.text(),file.name)
   if(!lists.length)return fail('Choose Playlist1.json from your Spotify account data, or a CSV with Track Name and Artist columns.')
   const best=lists.findIndex(a=>a.name.toLowerCase()===item.title.toLowerCase())
   setIndex(Math.max(0,best));choose(lists)
  }catch{fail('Could not read this file. Choose a Spotify playlist JSON or a track list CSV.')}
 }
 async function apply(){
  const input=choices[index]
  const next={...item,title:item.title===item.slug?input.name:item.title,songs:input.songs,files:matchSlots(input.songs,files.map(({slot,...rest})=>rest))}
  if(await onSave(next)){choose(null);search('');more(20);fail('')}
 }
 const slots=new Map(files.filter(f=>Number.isInteger(f.slot)).map(f=>[f.slot,f]))
 const rows=open?[...songs.map((song,i)=>({song,file:slots.get(i),i})),...files.filter(f=>!Number.isInteger(f.slot)).map(file=>({file}))]:[]
 const query=q.trim().toLowerCase()
 const visible=query?rows.filter(r=>[r.song?.name,r.song?.artist,r.file?.fileName,r.file?.meta.name,r.file?.meta.artist].some(v=>v?.toLowerCase().includes(query))):rows
 return <section className="linkedPlaylist">
  <div className="playlistTitle">
   <button className="plain playlistToggle" disabled={!!busy} aria-expanded={open} onClick={toggle}>
    {mark}<span><b>{item.title}</b><small>{songs.length?songs.length+' songs · ':''}{count} local {count===1?'file':'files'}</small></span>{open?<ChevronUp/>:<ChevronDown/>}
   </button>
   <a href={item.url} target="_blank" rel="noreferrer" className="openSpotify" aria-label={'Open '+item.title+' in Spotify'}>Open in Spotify<ExternalLink/></a>
   <button className="icon plain" disabled={!!busy} aria-label={'Remove '+item.title} title="Remove playlist" onClick={()=>onDrop(item)}><X/></button>
  </div>
  {open&&<div className="playlistBody">
   {editing?<form className="playlistActions" onSubmit={async e=>{e.preventDefault();if(draft.trim()&&await onSave({...item,title:draft.trim()}))rename(false)}}>
    <label className="search"><PencilLine/><input autoFocus aria-label="Rename playlist" value={draft} onChange={e=>write(e.target.value)} maxLength={100}/></label>
    <button disabled={!draft.trim()||!!busy}>Save</button><button type="button" onClick={()=>rename(false)}>Cancel</button>
   </form>:<div className="playlistActions">
    <button className="lit" disabled={blocked} onClick={()=>onPick(item)}><FileMusic/>Add audio files</button>
    <button disabled={blocked} onClick={()=>listInput.current.click()}><FileText/>{songs.length?'Update track list':'Import track list'}</button>
    <button className="plain" disabled={!!busy} onClick={()=>{write(item.title);rename(true)}}><PencilLine/>Rename</button>
    {!!count&&onRecommend&&<button className="plain listSuggest" disabled={blocked} onClick={()=>onRecommend(files.map(f=>f.id))}><Sparkles/>AI picks</button>}
   </div>}
   <input ref={listInput} type="file" accept=".json,.csv,.tsv,application/json,text/csv" hidden onChange={read}/>
   {!songs.length&&!choices&&<p>Open the playlist in Spotify or import a song list from <a href="https://support.spotify.com/article/understanding-your-data/" target="_blank" rel="noreferrer">Spotify account data <ExternalLink/></a> (Playlist1.json) or CSV. Add your own audio files to mix and get recommendations.</p>}
   {choices&&<div className="listChoices">
    <label className="select"><select aria-label="Exported playlist" value={index} onChange={e=>setIndex(Number(e.target.value))}>{choices.map((c,i)=><option value={i} key={i}>{c.name} · {c.songs.length} songs</option>)}</select><ChevronDown/></label>
    <button disabled={blocked} onClick={apply}>{songs.length?'Replace list':'Save track list'}</button>
    <button className="plain icon" aria-label="Cancel import" onClick={()=>choose(null)}><X/></button>
    {!!songs.length&&<small>Updating the song order keeps your files and matches them by title again.</small>}
   </div>}
   {error&&<div role="alert" className="sourceError">{error}</div>}
   {busy?.owner===item.url&&<div role="status" className="listProgress"><LoaderCircle className="spin"/>{busy.progress}</div>}
   {rows.length>8&&<label className="search listSearch"><Search/><input placeholder="Find a song or local file" aria-label="Search playlist" value={q} onChange={e=>{search(e.target.value);more(20)}}/></label>}
   {visible.slice(0,limit).map(({song,file,i})=>{
    const record=records.get(file?.id)
    return <div className="listSong" key={song?'s'+i:file.id}>
     <div className="listIdentity">
      {song&&<span>{i+1}</span>}
      <div>
       {song?.url?<a href={song.url} target="_blank" rel="noreferrer"><b>{song.name}</b><ExternalLink/></a>:<b>{song?.name||record?.name}</b>}
       <small>{song?[song.artist,file?.fileName].filter(Boolean).join(' · '):record?.artist}</small>
      </div>
     </div>
     {record?<div className="listPlay">
      <small>{record.bpm} BPM · {fmt(record.duration)}</small>
      <div className="loadBtns">{bus.decks.map(d=><button key={d.i} disabled={blocked} aria-label={'Load '+record.name+' to '+side(d.i)} className={'deck'+side(d.i)+(d.track.id===record.id?' loaded':'')} onClick={()=>onLoad(record,d)}>{side(d.i)}</button>)}</div>
      <button aria-label={'Remove audio '+record.name} title="Remove local file" className="icon plain" disabled={!!busy} onClick={()=>onRemove(item,file)}><X/></button>
     </div>:<button disabled={blocked} onClick={()=>onPick(item,i)}><FileMusic/>Pair file</button>}
    </div>
   })}
   {query&&!visible.length&&<p>No songs match that search.</p>}
   {visible.length>limit&&<button className="wide" onClick={()=>more(limit+30)}>Show more · {visible.length-limit} remaining</button>}
  </div>}
 </section>
}
