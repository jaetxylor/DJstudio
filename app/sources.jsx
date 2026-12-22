import {useCallback,useState,useRef,useEffect,useMemo} from 'react'
import {ExternalLink, Search, Plus, Link2, X, AudioLines, Lock, LoaderCircle, PencilLine, FileMusic} from 'lucide-react'
import {sources,parseLink,getSources,getFile,putSource,removeSource,sourceKey} from './sources.js'
import {analyze} from './audio'
import {fmt,side} from './desk'
import {Playlist} from './playlist.jsx'
import {cuePrivate} from './playlistPlayer.js'
import {spotifyPlaylist,localRecord,restoreSource,matchSlots} from './playlists.js'
import {privateTags} from './selectorTags.js'
import './playlist.css'

function Mark({id}){
 return <span className="srcMark" style={{color:sources[id].color}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
 {id==='spotify'?<><circle cx="12" cy="12" r="10.5" fill="currentColor" stroke="none"/><path d="M5.5 9Q12 6 19 10M6.5 12Q12 9.5 18 13M7 15Q12 13.2 16.5 16" stroke="#16181c"/></>:id==='youtube'?<><circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="12" r="7.25" stroke="#18171b" strokeWidth="1.2"/><path d="m10 8 6 4-6 4z" stroke="none" fill="#18171b"/></>:<><path d="M2 14v2m3-5v6m3-8v9m3-11v11"/><path d="M13 6C16 5 19 7 19 11C24 10 25 18 20 18H13Z" stroke="none" fill="currentColor"/></>}
 </svg></span>
}
async function decode(bus,file){
 if(bus.live)throw Error('End your live set to use private files.')
 if(!file)throw Error('Pair this audio file again to load it.')
 if(file.size>55e6)throw Error('Choose a file under 55 MB.')
 await bus.unlock()
 const buffer=await bus.c.decodeAudioData(await file.arrayBuffer())
 if(buffer.duration<3||buffer.duration>900)throw Error('Choose audio between 3 seconds and 15 minutes.')
 return buffer
}

export function Sources({bus,notify,refresh,cancelLesson,onFiles,onRecommend,amended,active=true,tagWriterRef,local}){
 const [values,set]=useState([]),[entry,edit]=useState(''),[title,name]=useState(''),[busy,setBusy]=useState(null),[error,fail]=useState('')
 const [form,compose]=useState(false),[expanded,expand]=useState(''),[temporary,only]=useState(false)
 const input=useRef(),chosen=useRef(),[temp,setTemp]=useState(()=>new Map()),link=parseLink(entry)
 const isUrl=/^(?:https?:|spotify:)/i.test(entry.trim())||!!link
 const lists=values.filter(x=>x.playlist),links=values.filter(x=>!x.playlist)
 useEffect(()=>{
  let closed=false
  getSources().then(items=>{
   if(closed)return
   const all=items.map(restoreSource).filter(Boolean).sort((a,b)=>b.when-a.when)
   set(all);expand(all.find(x=>x.playlist)?.url||'')
  }).catch(()=>only(true))
  return()=>{closed=true}
 },[])
 const records=useMemo(()=>values.flatMap(item=>item.files.map(row=>{
  const key=sourceKey(item,row)
  return localRecord(row,async()=>decode(bus,temp.get(key)||await getFile(key)))
 })),[values,bus,temp])
 useEffect(()=>{onFiles?.(records)},[records,onFiles])
 const save=useCallback(async(item,addition=null,remove=[])=>{
  if(temporary){
   if(addition||remove.length)setTemp(current=>{
    const next=new Map(current)
    if(addition)next.set(addition.id,addition.file)
    for(const key of remove)next.delete(key)
    return next
   })
  }else{
   try{await putSource(item,addition,remove)}
   catch{fail('Could not save this change. Check this browser’s storage space and try again.');return false}
  }
  set(v=>v.some(x=>x.url===item.url)?v.map(x=>x.url===item.url?item:x):[item,...v])
  return true
 },[temporary])
 useEffect(()=>{
  if(!tagWriterRef)return
  tagWriterRef.current=async(id,patch)=>{
   if(busy||bus.live)return false
   const item=values.find(x=>x.files.some(row=>row.id===id))
   if(!item)return false
   const files=item.files.map(row=>row.id===id?{...row,meta:{...row.meta,...patch}}:row)
   return await save({...item,files})&&!temporary
  }
  return()=>{tagWriterRef.current=null}
 },[tagWriterRef,values,busy,temporary,bus,save])
 const lookup=useMemo(()=>new Map([...records,...local].map(t=>[t.id,amended(t)])),[records,local,amended])
 if(!active)return null
 function reset(next){
  edit('');name('');compose(next);fail('')
 }
 async function add(e){
  e.preventDefault()
  const playlist=!!spotifyPlaylist(entry,form)
  if(form&&!playlist)return fail('Open a playlist and copy its Spotify link or URI.')
  if(!link)return fail('Paste a track or playlist link from one of the three services.')
  const found=values.find(x=>x.url===link.url)
  if(found){
   if(playlist&&!found.playlist){
    if(await save({...found,playlist:true,title:title.trim()||found.title})){reset(false);expand(link.url)}
    return
   }
   if(found.playlist)expand(link.url)
   return fail('This link is already saved below.')
  }
  const item={...link,playlist,title:title.trim()||link.slug,files:[],songs:[],when:Date.now()}
  if(await save(item)){
   reset(false)
   if(playlist){expand(link.url);notify('Playlist link saved · Add audio to play in Phase')}
  }
 }
 function pick(item,slot,deck){
  if(busy||bus.live)return
  chosen.current={item,slot,deck}
  input.current.multiple=!!item.playlist&&slot===undefined
  input.current.click()
 }
 async function pairFile(item,file,slot){
  const existing=item.playlist&&item.files.find(f=>f.fileName===file.name&&f.size===file.size&&f.modified===file.lastModified)
  if(existing){
   if(!Number.isInteger(slot)||Number.isInteger(existing.slot))throw Error('This file is already paired.')
   // Reuse a previously unmatched file when the user identifies it by hand.
   const record={...existing,slot}
   const buf=await lookup.get(record.id).fetchAudio()
   const next={...item,files:item.files.map(row=>row===existing?record:row)}
   return await save(next)?{next,buf,record}:null
  }
  const buf=await decode(bus,file)
  const result={...analyze(buf),...await privateTags(file,buf)}
  const record={id:'file-'+(crypto.randomUUID?.()||crypto.getRandomValues(new Uint32Array(4)).join('-')),slot,revision:Date.now(),fileName:file.name,size:file.size,modified:file.lastModified,meta:result}
  const next={...item,files:item.playlist?matchSlots(item.songs,[...item.files,record]):[record]}
  const remove=item.playlist?[]:item.files.map(f=>sourceKey(item,f))
  if(bus.live)throw Error('End your live set to pair more files.')
  if(!await save(next,{file,id:record.id},remove))return null
  return {next,buf,record}
 }
 async function attach(e){
  const files=Array.from(e.target.files||[]);e.target.value=''
  if(!chosen.current||!files.length||busy||bus.live)return
  let {item,slot,deck}=chosen.current
  chosen.current=null
  let added=0,skipped=0,msg=''
  fail('')
  try{
   for(let i=0;i<files.length;i++){
    if(bus.live){fail('Pairing stopped when the live set started.');break}
    setBusy({owner:item.url,progress:'Analyzing file '+(i+1)+' of '+files.length})
    try{
     const saved=await pairFile(item,files[i],slot)
     if(!saved)break
     item=saved.next;added++
     if(deck){
      await load(lookup.get(saved.record.id)||localRecord(saved.record),deck,saved.buf,item.url)
      return
     }
    }catch(e){
     skipped++;msg=e instanceof DOMException?'Choose a playable MP3, AAC or WAV file.':e.message
    }
   }
   if(skipped)fail(skipped+' skipped. '+msg)
   if(added)notify(added===1?'Audio paired':added+' audio files added')
  }finally{setBusy(null)}
 }
 async function cue(targets,owner){
  setBusy({owner,progress:'Loading audio'});fail('')
  try{
   await cuePrivate(bus,targets)
   cancelLesson();refresh()
   const [{record,deck}]=targets
   notify(targets.length===2?'Both decks ready · Play A, then sync B':record.name+' loaded on '+side(deck.i))
   document.querySelector('.toolbar')?.scrollIntoView({block:'start'})
  }catch(e){
   const message=e.message||'Unable to open this file. Pair it again.'
   fail(message);notify(message)
  }finally{setBusy(null)}
 }
 function load(record,deck,buffer,owner){
  return cue([{record,deck,buffer}],owner)
 }
 function loadPair(records,owner){
  return cue(records.slice(0,2).map((record,i)=>({record,deck:bus.decks[i]})),owner)
 }
 async function drop(item){
  const count=item.files.length
  if(!window.confirm('Remove this '+(item.playlist?'playlist':'link')+(count?' and '+count+' local audio '+(count===1?'copy':'copies'):'')+' from this browser?'))return
  if(!temporary){
   try{await removeSource(item)}catch{return fail('Could not remove this link. Try again.')}
  }
  if(temporary)setTemp(current=>{
   const next=new Map(current)
   item.files.forEach(row=>next.delete(sourceKey(item,row)))
   return next
  })
  set(v=>v.filter(a=>a.url!==item.url));fail('')
 }
 async function removeFile(item,file){
  if(!window.confirm('Remove the local copy of '+file.fileName+' from this playlist?'))return
  await save({...item,files:item.files.filter(f=>f.id!==file.id)},null,[sourceKey(item,file)])
 }
 return <div className="sources panel">
  <div className="sourceHead"><h2>Music sources</h2><small><Lock/>Private practice</small></div>
  <div className="playlistLead">
   <div className="spotifyLead"><Mark id="spotify"/><div><b>Spotify playlists</b><small>{form?'In Spotify, open a playlist and choose Share, then Copy link.':'A link opens Spotify. The Phase decks play audio files from your device.'}</small></div></div>
   <button className={form?'plain':'connectPlaylist'} aria-expanded={form} onClick={()=>reset(!form)}>{form?<><X/>Cancel</>:<><Link2/>Link Spotify playlist</>}</button>
  </div>
  <form className="sourceForm" onSubmit={add}>
   <label className="search">{form?<Link2/>:link?<Mark id={link.provider}/>:<Search/>}<input aria-label={form?'Spotify playlist link':'Track search or link'} key={form?'playlist':'search'} autoFocus={form} value={entry} spellCheck={false} autoComplete="off" placeholder={form?'Playlist link or Spotify URI':'Track name or share link'} maxLength={1700} onChange={e=>{edit(e.target.value);fail('')}}/>{entry&&<button type="button" className="plain" aria-label="Clear link" onClick={()=>{edit('');fail('')}}><X/></button>}</label>
   {(form||isUrl)&&<><label className="search"><PencilLine/><input maxLength={100} aria-label={form?'Playlist name':'Track label'} placeholder={form?'Playlist name (optional)':'Track label (optional)'} value={title} onChange={e=>name(e.target.value)}/></label>
   <button className="primary" type="submit" disabled={!!busy||!entry.trim()}><Plus/>{form?'Link playlist':'Save link'}</button></>}
  </form>
  {!form&&!isUrl&&<div className="services">{Object.entries(sources).map(([id,item])=><a key={id} rel="noreferrer" target="_blank" href={entry.trim()?item.find(entry.trim()):item.home}><Mark id={id}/>{entry.trim()?'Search ':''}{item.name}<ExternalLink/></a>)}</div>}
  {error&&<div className="sourceError" role="alert">{error}</div>}
  <input hidden ref={input} type="file" accept="audio/*" onChange={attach} aria-label="Pair local audio file"/>
  {lists.map(item=><Playlist key={item.url} item={item} mark={<Mark id="spotify"/>} open={expanded===item.url} toggle={()=>expand(expanded===item.url?'':item.url)} bus={bus} busy={busy} onPick={pick} onLoad={load} onLoadPair={loadPair} onDrop={drop} onRemove={removeFile} onSave={save} onRecommend={onRecommend} records={lookup}/>)}
  {links.map(item=>{
   const record=lookup.get(item.files[0]?.id)
   return <div key={item.url} className="sourceRow">
    <a className="srcName" href={item.url} rel="noreferrer" target="_blank" title={item.url}><Mark id={item.provider}/><span><b>{item.title===item.slug&&record?record.name:item.title}</b><small>{sources[item.provider].name} <ExternalLink/></small></span></a>
    <div className="filePaired">{record?<><AudioLines/>{record.bpm} BPM · {fmt(record.duration)}</>:<><Link2/>Link only</>}</div>
    <button disabled={!!busy||bus.live} onClick={()=>pick(item)}>{busy?.owner===item.url?<LoaderCircle className="spin"/>:<FileMusic/>}{record?'Replace file':'Pair file'}</button>
    {record&&<div className="loadBtns">{bus.decks.map(d=><button disabled={!!busy||bus.live} className={'deck'+side(d.i)+(d.track.id===record.id?' loaded':'')} aria-label={'Load '+record.name+' to '+side(d.i)} key={d.i} onClick={()=>load(record,d)}>{side(d.i)}</button>)}</div>}
    <button className="plain icon" aria-label={'Remove '+item.title} disabled={!!busy} onClick={()=>drop(item)}><X/></button>
   </div>
  })}
  <small className="note"><Lock/>{temporary?'Browser storage is unavailable. New links and files last only this session.':bus.live?'End the set to pair or load private files.':'Saved in this browser. Streaming links open in their own apps. Only studio tracks can go live.'}</small>
 </div>
}
