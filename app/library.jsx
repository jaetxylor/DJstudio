import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Search,Upload,SlidersHorizontal,Link2,LibraryBig,Lock,ChevronDown,Sparkles,LoaderCircle,ThumbsUp,ThumbsDown,PencilLine,X,RefreshCcw,Check} from 'lucide-react'
import {Cover,fmt,side} from './desk'
import {catalog,analyze} from './audio'
import {Sources} from './sources.jsx'
import {train,transition,rate,restoreVotes,explain,playingKey,uniquePicks} from './selector.js'
import {genreChoices,keyChoices,languageChoices,privateTags} from './selectorTags.js'
import './selector.css'

const voteKey='phase-mix-feedback-v1'
const resetFilters={genre:'',language:'',tempo:'',key:'',energy:''}
const same=(a,b)=>a.id===b.id&&a.revision===b.revision
const identity=t=>t.id+'@'+(t.revision||0)
const genre=t=>t.genre==='Local'?'':t.genre
const voice=t=>t.private?t.language:'Instrumental'
const formatBpm=v=>Number(v.toFixed(2))
const styles=[['smooth','Smooth'],['build','Build up'],['ease','Ease off']]
function Select({field,value,onChange,choices,placeholder}){
 return <label className="select"><select aria-label={field} value={value} onChange={e=>onChange(e.target.value)}>
  {placeholder&&<option value="">{placeholder}</option>}
  {choices.map(item=>{
   const [key,label]=Array.isArray(item)?item:[item,item]
   return <option key={key} value={key}>{label}</option>
  })}
 </select><ChevronDown/></label>
}
function EditTags({track,save,close}){
 const dialog=useRef(),[saving,setSaving]=useState(false)
 useEffect(()=>{const node=dialog.current;node.showModal();return()=>node.close()},[])
 function submit(e){
  e.preventDefault()
  if(saving)return
  setSaving(true)
  const fields=new FormData(e.currentTarget)
  const tidy=(key,choices)=>{
   const s=fields.get(key).trim()
   return choices.find(c=>c.toLowerCase()===s.toLowerCase())||s
  }
  save({genre:tidy('genre',genreChoices)||'Local',language:tidy('language',languageChoices),
   bpm:Number(fields.get('bpm')),energy:Number(fields.get('energy'))||undefined,key:fields.get('key')||'—'})
 }
 return <dialog ref={dialog} aria-label="Track tags" className="editTags" onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
  <form className="modal" onSubmit={submit}>
   <div className="modalHead"><h2>Track tags</h2><button className="plain icon" aria-label="Close tags" type="button" onClick={close}><X/></button></div>
   <div className="libName"><Cover track={track}/><div><b>{track.name}</b><small>{track.artist}</small></div></div>
   <p>Check the BPM, energy and key. Add missing tags to improve your next mix.</p>
   <div className="tagFields">
    <label className="field">Genre<input name="genre" defaultValue={genre(track)} list="tagStyles" maxLength={42} placeholder="E.g. house"/></label>
    <datalist id="tagStyles">{genreChoices.map(g=><option key={g} value={g}/>)}</datalist>
    <label className="field">Vocal language<input name="language" defaultValue={voice(track)||''} list="tagLanguages" maxLength={42} placeholder="E.g. Mandarin"/></label>
    <datalist id="tagLanguages">{languageChoices.map(g=><option key={g} value={g}/>)}</datalist>
    <label className="field">BPM<input type="number" name="bpm" defaultValue={track.bpm} required min={40} max={260} step=".01" inputMode="decimal"/></label>
    <label className="field">Key<span className="select"><select name="key" defaultValue={track.key==='—'?'':track.key}>
     <option value="">Unknown</option>{keyChoices.map(k=><option key={k}>{k}</option>)}
    </select><ChevronDown/></span></label>
    <label className="field">Energy<input type="number" min="1" max="10" inputMode="numeric" defaultValue={track.energy||''} placeholder="1–10" name="energy"/></label>
   </div>
   <button type="submit" className="primary wide" disabled={saving}><Check/>{saving?'Saving…':'Save tags'}</button>
  </form>
 </dialog>
}
export function Library({bus,notify,refresh,cancelLesson}){
 const [services,viewSources]=useState(false),[paired,setPaired]=useState([])
 const [local,setLocal]=useState([]),[busy,setBusy]=useState(''),[q,search]=useState(''),[filter,toggle]=useState(false)
 const [recommend,setRec]=useState(false),[params,set]=useState(resetFilters),input=useRef(null),nextId=useRef(1)
 const [subset,limitTo]=useState(null),tagWriter=useRef(null),[limit,more]=useState(40)
 const [lead,leadBy]=useState('auto'),[mode,setMode]=useState('smooth'),[votes,remember]=useState([])
 const [editor,edit]=useState(null),[tags,revise]=useState({}),[loading,setLoading]=useState(null)
 const amended=useCallback(t=>tags[identity(t)]?{...t,...tags[identity(t)]}:t,[tags])
 const scorer=useMemo(()=>train(votes),[votes])
 useEffect(()=>{try{remember(restoreVotes(localStorage.getItem(voteKey)))}catch{}},[])
 const tracks=useMemo(()=>[...catalog,...local.map(amended),...paired.map(amended)],[local,paired,amended])
 const [a,b]=bus.decks
 const louder=a.playing===b.playing?bus.cross>.5:b.playing
 const curr=lead==='auto'?(louder?b:a):bus.decks[+lead]
 const reference={...curr.track,bpm:curr.bpm,key:playingKey(curr.track.key,curr.rate,curr.pitch),language:voice(curr.track)}
 const scoped=recommend&&!bus.live&&subset
 const active=Object.values(params).some(Boolean)||!!scoped
 const matches=t=>{
  if(scoped&&!scoped.has(t.id))return false
  if(recommend&&(same(curr.track,t)||(t.private&&bus.live)))return false
  if(q&&![t.name,t.genre,t.artist,voice(t)].join(' ').toLowerCase().includes(q.toLowerCase().trim()))return false
  return (!params.genre||params.genre===genre(t))&&(!params.language||params.language===voice(t))&&
    (!params.key||params.key===t.key)&&(!params.energy||+params.energy===t.energy)&&
    (!params.tempo||Math.abs(curr.bpm-t.bpm)<=+params.tempo)
 }
 let rows=services?[]:tracks.filter(matches).map(t=>{
  if(!recommend)return {t}
  const profile=transition(reference,{...t,language:voice(t)},mode)
  return {t,profile,...scorer(profile)}
 })
 if(recommend)rows=uniquePicks(rows.sort((a,b)=>b.score-a.score),reference)
 function rememberRatings(list){
  remember(list)
  try{localStorage.setItem(voteKey,JSON.stringify(list))}catch{notify('Learning for this session only. Browser storage is unavailable.')}
 }
 function clear(){search('');set(resetFilters);limitTo(null)}
 function libraryTab(upNext){viewSources(false);setRec(upNext);limitTo(null);more(40)}
 function onRecommend(ids){clear();libraryTab(true);if(ids?.length)limitTo(new Set(ids))}
 async function upload(e){
  const files=Array.from(e.target.files||[])
  e.target.value=''
  if(!files.length||bus.live||busy)return
  setBusy('Reading')
  const staged=[]
  try{
   await bus.unlock()
   for(const [i,file] of files.entries()){
    if(bus.live)break
    setBusy((i+1)+' / '+files.length)
    if(file.size>55e6)continue
    try{
     const fetchAudio=async()=>bus.c.decodeAudioData(await file.arrayBuffer())
     const buffer=await fetchAudio()
     if(buffer.duration<3||buffer.duration>900||bus.live)continue
     const meta=await privateTags(file,buffer)
     staged.push({private:true,id:'import-'+nextId.current++,name:file.name.replace(/\.[^.]+$/,''),artist:'Private practice',genre:'Local',
      ...meta,...analyze(buffer),fetchAudio})
    }catch{continue}
   }
   if(staged.length){
    setLocal(v=>[...staged,...v]);libraryTab(false);clear()
    notify(staged.length===1&&files.length===1?staged[0].name+' · '+staged[0].bpm+' BPM':
      staged.length+' of '+files.length+' tracks imported for private practice.')
   }else notify('Choose playable files under 55 MB and between 3 seconds and 15 minutes long.')
  }catch{notify('Cannot open audio on this device. Try importing again.')}
  finally{setBusy('')}
 }
 async function updateTags(patch){
  let stored=false
  if(paired.some(t=>same(t,editor))){
   try{stored=await tagWriter.current?.(editor.id,patch)}catch{}
  }
  revise(v=>({...v,[identity(editor)]:patch}))
  for(const d of bus.decks)if(same(d.track,editor)){
   if(d.track.bpm!==patch.bpm)d.synced=d.other.synced=false
   d.track={...d.track,...patch}
  }
  edit(null);set(resetFilters);refresh();notify(stored?'Track tags saved on this device':'Track tags updated for this session')
 }
 async function load(t,d){
  if(same(d.track,t))return notify(t.name+' is already on deck '+side(d.i))
  if(t.private&&bus.live)return notify('End your set to load private tracks.')
  try{
   if(t.private){
    setLoading([t,d]);await bus.unlock()
    const audio=await t.fetchAudio()
    d.load({...t,local:audio})
   }else d.load(t)
   cancelLesson();notify('Loaded '+t.name+' on '+side(d.i));refresh()
  }catch(e){notify(e.message||'Could not open that file. Please pair it again.')}
  finally{setLoading(null)}
 }
 const choices=(f,allowed=()=>true)=>Array.from(new Set(tracks.map(f).filter(v=>v&&allowed(v)))).sort((a,b)=>String(a).localeCompare(String(b),'en',{numeric:true}))
 const field=(key,label,placeholder,options)=><Select field={'Filter by '+label} value={params[key]} onChange={v=>set({...params,[key]:v})} choices={options} placeholder={placeholder}/>
 return <section className="library">
  <div className="libTop">
   <div className="tabs">
    <button className={'plain '+(!services&&!recommend?'selected':'')} onClick={()=>libraryTab(false)}><LibraryBig/>Track library</button>
    <button className={'plain '+(!services&&recommend?'selected':'')} onClick={()=>libraryTab(true)}><Sparkles/>Up next</button>
    <button className={'plain '+(services?'selected':'')} onClick={()=>{limitTo(null);viewSources(true)}}><Link2/>Music sources</button>
   </div>
   <div className="tools">
    {!services&&<><label className="search"><Search/><input placeholder="Search tracks" aria-label="Search tracks" value={q} onChange={e=>search(e.target.value)}/></label>
    <button className={filter||active?'lit':''} onClick={()=>toggle(!filter)} aria-label="Filter tracks" aria-expanded={filter} title={recommend?'Key and energy filters':'Track filters'}><SlidersHorizontal/></button></>}
    <button onClick={()=>input.current.click()} disabled={!!busy||bus.live} title={bus.live?"End your set to import a private track":"Local files stay on this device"}>{busy?<><LoaderCircle className="spin"/>{busy}</>:<><Upload/>Import<span> track</span></>}</button>
    <input type="file" ref={input} accept="audio/*" hidden multiple onChange={upload}/>
   </div>
  </div>
  <div hidden={!services}><Sources bus={bus} notify={notify} refresh={refresh} cancelLesson={cancelLesson} active={services} onFiles={setPaired} onRecommend={onRecommend} amended={amended} tagWriter={tagWriter}/></div>
  {!services&&<>
  {recommend&&<div className="pickHeader">
   <div className="pickMain">
    <div className="pickTrack"><Sparkles/><div><b>AI picks for {reference.name}</b>
      <small>Deck {side(curr.i)} · {formatBpm(curr.bpm)} BPM{reference.key&&reference.key!=='—'?' · '+reference.key:''}{genre(reference)?' · '+genre(reference):''}{voice(reference)?' · '+voice(reference):''}</small>
    </div></div>
    <div className="pickControls"><Select field="Match from" value={lead} onChange={leadBy} choices={[[ 'auto','Auto deck'],['0','Deck A'],['1','Deck B']]}/>
    <div className="pickMood" role="group" aria-label="Energy direction">{styles.map(([id,label])=><button className="plain" key={id} onClick={()=>setMode(id)} aria-pressed={mode===id}>{label}</button>)}</div></div>
   </div>
   <div className="pickHelp"><span>{votes.length?'Learning from '+votes.length+(votes.length===1?' rating':' ratings')+' on this device.':'Starts with mix compatibility and demo popularity. Rate the picks to teach it your taste.'}</span>
    {votes.length>0&&<button className="plain" onClick={()=>rememberRatings([])}><RefreshCcw/>Reset learning</button>}</div>
  </div>}
  {(recommend||filter||active)&&<div className="filters pickFilters">
   {scoped&&<button className="pickScope lit" onClick={()=>limitTo(null)} aria-label="Show all tracks">Paired files · {scoped.size}<X/></button>}
   {field('genre','genre','All genres',choices(genre))}
   {field('language','language','All languages',choices(voice))}
   {field('tempo','BPM','Any BPM',[2,4,8,12].map(v=>[String(v),'±'+v+' BPM']))}
   {(filter||params.key||params.energy)&&<>
    {field('key','key','All keys',choices(t=>t.key,k=>k!=='—'))}
    {field('energy','energy','All energy levels',choices(t=>t.energy).map(v=>[String(v),'Energy '+v]))}
   </>}
   {(active||q)&&<button className="plain" onClick={clear}>Clear</button>}
  </div>}
  <div className="trackTable">
   <div className="trackRow tableHead micro"><span>Track</span><span>Genre</span><span>BPM</span><span>Key</span><span>Energy</span><span>Time</span><span>Load to</span></div>
   {rows.slice(0,limit).map(({t,profile,rating,personal},index)=><div key={identity(t)} className={'rowWrap'+(recommend&&index===0?' leadPick':'')}>
    <div className="trackRow">
     <div className="libName"><Cover track={t}/><div><b>{t.name}</b><small>{t.private&&<Lock/>}{t.artist}</small></div>
      {t.private&&<button className="plain icon tagButton" disabled={!!loading||bus.live} aria-label={'Edit tags for '+t.name} title="Edit genre, language, BPM, key and energy" onClick={()=>edit(t)}><PencilLine/></button>}
     </div>
     <span className="pickGenre">{genre(t)||'Untagged'}<small>{voice(t)||'Add language'}</small></span><span>{formatBpm(t.bpm)}</span><span className="key">{t.key}</span>
     <div className="energy" title={t.energy?'Energy '+t.energy+'/10':'Unknown energy'} aria-label={'Energy '+(t.energy||'unknown')}>{!t.energy?'—':Array.from({length:5},(_,j)=><i key={j} className={j<Math.round(t.energy/2)?'filled':''}/>)}</div>
     <span>{fmt(Math.round(t.duration))}</span>
     <div className="loadBtns">{bus.decks.map(d=><button className={'deck'+side(d.i)+(same(d.track,t)?' loaded':'')} aria-label={'Load '+t.name+' to '+side(d.i)} key={d.i} onClick={()=>load(t,d)} disabled={!!loading||!!(bus.live&&t.private)}>
       {loading&&same(loading[0],t)&&loading[1]===d?<LoaderCircle className="spin"/>:side(d.i)}
     </button>)}</div>
    </div>
    {recommend&&<div className="pickFooter">
     <div className="pickReason">
      {!index&&<b>Top pick</b>}<span className="pickCompact">{[genre(t),voice(t)].filter(Boolean).join(' · ')}</span>
      <span>{explain(reference,t)}{t.rank?' · #'+t.rank+' in demo popularity':''}{personal>.44?' · Matches your ratings':''}</span>
     </div>
     <div className="pickRating">
      {[[1,ThumbsUp,'More'],[-1,ThumbsDown,'Less']].map(([y,Icon,text])=><button key={y} className="plain" aria-label={text+' mixes like '+t.name} title={text+' like this'} aria-pressed={rating===y} onClick={()=>rememberRatings(rate(votes,profile,y))}><Icon/></button>)}
     </div>
    </div>}
   </div>)}
   {rows.length>limit&&<button className="wide morePicks" onClick={()=>more(v=>v+40)}>Show more · {rows.length-limit} remaining</button>}
   {!rows.length&&<div className="empty">{scoped&&scoped.size===1&&scoped.has(curr.track.id)?'The only paired file is already on your reference deck.':'No matching tracks.'}{(active||q)&&<button className="plain" onClick={clear}>Clear filters</button>}</div>}
  </div>
  <small className="note"><Lock/>{bus.live?'Only studio tracks can go live.':recommend?'Picks use studio tracks and private audio files. Edit tags with the pencil to include vocal language and genre.':'Studio tracks are cleared for live rooms. Imports stay on this device for private practice.'}</small>
  {editor&&<EditTags track={editor} save={updateTags} close={()=>edit(null)}/>}
  </>}
 </section>
}
