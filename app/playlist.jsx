import {useMemo,useRef,useState} from 'react'
import {ChevronDown,ChevronUp,ExternalLink,FileMusic,FileText,LoaderCircle,PencilLine,Search,Sparkles,X,ClipboardList,Disc3} from 'lucide-react'
import {readLists,matchSlots} from './playlists.js'
import {playlistRows,playableTracks,pastedTracks} from './playlistPlayer.js'
import {fmt,side} from './desk'

function SpotifyHelp({item,empty}){
 return <details className="streamHelp" open={empty}>
  <summary>Mix Spotify streams with Premium <ChevronDown/></summary>
  <div>
   <p><b>Two decks</b> · Sign in to Spotify in <a href="https://www.algoriddim.com/spotify" target="_blank" rel="noreferrer">djay <ExternalLink/></a> and choose this playlist in your library. <a href="https://apps.apple.com/sg/app/djay-dj-app-ai-mixer/id450527929" target="_blank" rel="noreferrer">Get djay for iPad <ExternalLink/></a></p>
   <p><b>Quick transitions</b> · <a href={item.url} target="_blank" rel="noreferrer">Open playlist <ExternalLink/></a> in Spotify and tap <b>Mix</b> on a playlist you created. Tap between songs to adjust the blend.</p>
  </div>
  <small>Spotify streams play outside Phase for personal use. <a href="https://support.spotify.com/sg-en/article/dj-integration/" target="_blank" rel="noreferrer">Supported DJ apps <ExternalLink/></a></small>
 </details>
}

export function Playlist({item,mark,open,toggle,busy,bus,onPick,onLoad,onLoadPair,onDrop,onRemove,onSave,onRecommend,records}){
 const listInput=useRef()
 const [choices,choose]=useState(null),[index,setIndex]=useState(0),[error,fail]=useState(''),[editing,rename]=useState(false)
 const [draft,write]=useState(item.title),[q,search]=useState(''),[limit,more]=useState(20)
 const [pasting,paste]=useState(false),[raw,typeList]=useState(''),[readyOnly,filter]=useState(false)
 const {files,songs}=item
 const blocked=!!busy||!!bus.live
 const rows=useMemo(()=>playlistRows(item,records),[item,records])
 const playable=useMemo(()=>playableTracks(rows),[rows])
 const count=playable.length
 const empty=!songs.length&&!files.length
 const cuePair=count>=2
 const playing=bus.decks.some(deck=>deck.playing||deck.pending)
 function preview(lists){
  const best=lists.findIndex(a=>a.name.toLowerCase()===item.title.toLowerCase())
  setIndex(Math.max(0,best));choose(lists);paste(false);fail('')
 }
 async function read(e){
  const file=e.target.files?.[0];e.target.value=''
  if(!file||blocked)return
  fail('');choose(null)
  if(file.size>30e6)return fail('Choose a playlist export under 30 MB.')
  try{
   const lists=readLists(await file.text(),file.name)
   if(!lists.length)return fail('Choose Playlist1.json from your Spotify account data, or a CSV with Track Name and Artist columns.')
   preview(lists)
  }catch{fail('Could not read this file. Choose a Spotify playlist JSON or a track list CSV.')}
 }
 async function apply(){
  const input=choices[index]
  const next={...item,title:item.title===item.slug?input.name:item.title,songs:input.songs,files:matchSlots(input.songs,files.map(f=>({...f,slot:undefined})))}
  if(await onSave(next)){choose(null);search('');more(20);filter(false);fail('');typeList('')}
 }
 const query=q.trim().toLowerCase()
 const visible=open?rows.filter(({song,file,record})=>
  (!(readyOnly&&count)||record)&&(!query||[song?.name,song?.artist,file?.fileName,record?.name,record?.artist].some(v=>v?.toLowerCase().includes(query)))
 ):[]
 return <section className="linkedPlaylist">
  <div className="playlistTitle">
   <button className="plain playlistToggle" disabled={!!busy} aria-expanded={open} onClick={toggle}>
    {mark}<span><b>{item.title}</b><small>{songs.length?songs.length+' songs · ':''}{empty?'Link saved':count+' ready to mix'}</small></span>{open?<ChevronUp/>:<ChevronDown/>}
   </button>
   <a href={item.url} target="_blank" rel="noreferrer" className="openSpotify" aria-label={'Open '+item.title+' in Spotify'}>Open in Spotify<ExternalLink/></a>
   <button className="icon plain" disabled={!!busy} aria-label={'Remove '+item.title} title="Remove playlist" onClick={()=>onDrop(item)}><X/></button>
  </div>
  {open&&<div className="playlistBody">
   <SpotifyHelp item={item} empty={empty}/>
   <div className="phaseQueue">
    <div><b>Mix in Phase</b>
     <small>{bus.live?'End your live set to use private tracks.':cuePair?(playing?'Choose a song for the paused deck, or pause both to reload the pair.':'Load the first two ready tracks or choose A or B by song.'):songs.length?'Phase matches songs to your library by title and artist. Tap A or B to choose a missing file.':'Choose your own audio files to play here. Paste or import the track list to match songs in order.'}</small>
    </div>
    {cuePair&&<button className="primary" disabled={blocked||playing} onClick={()=>onLoadPair(playable,item.url)}><Disc3/>Load A + B</button>}
   </div>
   {editing?<form className="playlistActions" onSubmit={async e=>{e.preventDefault();if(draft.trim()&&await onSave({...item,title:draft.trim()}))rename(false)}}>
    <label className="search"><PencilLine/><input autoFocus aria-label="Rename playlist" value={draft} onChange={e=>write(e.target.value)} maxLength={100}/></label>
    <button disabled={!draft.trim()||!!busy}>Save</button><button type="button" onClick={()=>rename(false)}>Cancel</button>
   </form>:<div className="playlistActions">
    <button className={cuePair?'':'lit'} disabled={blocked} onClick={()=>onPick(item)}><FileMusic/>Add audio files</button>
    <button disabled={blocked} aria-expanded={pasting} onClick={()=>{paste(!pasting);choose(null);fail('')}}><ClipboardList/>Paste tracks</button>
    <button disabled={blocked} onClick={()=>listInput.current.click()}><FileText/>{songs.length?'Update track list':'Import track list'}</button>
    <button className="plain" disabled={!!busy} onClick={()=>{write(item.title);rename(true)}}><PencilLine/>Rename</button>
    {!!count&&onRecommend&&<button className="plain listSuggest" disabled={blocked} onClick={()=>onRecommend(playable.map(t=>t.id))}><Sparkles/>AI picks</button>}
   </div>}
   <input ref={listInput} type="file" accept=".json,.csv,.tsv,application/json,text/csv" hidden onChange={read}/>
   {pasting?<div className="listChoices pasteTracks">
    <label>One song per line, in playlist order. Use Artist – Title or paste a CSV with column headers.
     <textarea aria-label="Playlist tracks" value={raw} maxLength={500000} onChange={e=>typeList(e.target.value)} rows="4" placeholder={'Kairo - Solar Drift\nNami - Afterglow'}/>
    </label>
    <button className="lit" disabled={blocked||!raw.trim()} onClick={()=>{
     const lists=pastedTracks(raw)
     if(lists.length)preview(lists)
     else fail('Check each line for an artist and title separated by a spaced dash. A playlist link alone contains no song list.')
    }}>Review list</button>
    <button className="plain" onClick={()=>{paste(false);fail('')}}>Cancel</button>
   </div>:!songs.length&&!choices&&<p className="listHint">Track lists can be a CSV or Playlist1.json from <a href="https://support.spotify.com/article/understanding-your-data/" target="_blank" rel="noreferrer">Spotify account data <ExternalLink/></a>.</p>}
   {choices&&<div className="listChoices">
    <label className="select"><select aria-label="Exported playlist" value={index} onChange={e=>setIndex(Number(e.target.value))}>{choices.map((c,i)=><option value={i} key={i}>{c.name} · {c.songs.length} songs</option>)}</select><ChevronDown/></label>
    <button disabled={blocked} onClick={apply}>{songs.length?'Replace list':'Save track list'}</button>
    <button className="plain icon" aria-label="Cancel import" onClick={()=>choose(null)}><X/></button>
    <small>{choices[index].songs.slice(0,3).map(s=>s.name).join(' · ')}{choices[index].songs.length>3?' …':''}</small>
    {!!songs.length&&<small>Updating the song order keeps your files and matches them by title again.</small>}
   </div>}
   {error&&<div role="alert" className="sourceError">{error}</div>}
   {busy?.owner===item.url&&<div role="status" className="listProgress"><LoaderCircle className="spin"/>{busy.progress}</div>}
   {(rows.length>8||q)&&<div className="playlistSearch">
    <label className="search listSearch"><Search/><input placeholder="Find a song or local file" aria-label="Search playlist" value={q} onChange={e=>{search(e.target.value);more(20)}}/></label>
    {!!count&&<button className={readyOnly?'lit':''} aria-pressed={readyOnly} onClick={()=>{filter(!readyOnly);more(20)}}>Ready only</button>}
   </div>}
   {visible.slice(0,limit).map(({song,file,i,record,extra})=>{
    const label=song?.name||record?.name
    return <div className="listSong" key={song?'s'+i:file.id}>
     <div className="listIdentity">
      {song&&<span>{i+1}</span>}
      <div>
       {song?.url?<a href={song.url} target="_blank" rel="noreferrer"><b>{song.name}</b><ExternalLink/></a>:<b>{label}</b>}
       <small>{song?[song.artist,file?.fileName||(record?(record.id.startsWith('import-')?'Session import':'From library'):'')].filter(Boolean).join(' · '):[record?.artist,extra?'Unmatched file':''].filter(Boolean).join(' · ')}</small>
      </div>
     </div>
     <div className="listPlay">
      {record?<small>{record.bpm} BPM · {fmt(record.duration)}</small>:<small>Needs audio</small>}
      <div className="loadBtns">{bus.decks.map(d=><button key={d.i} disabled={blocked||d.playing||!!d.pending}
       title={d.playing?'Pause deck '+side(d.i):record?'Load on '+side(d.i):'Choose audio for '+side(d.i)}
       aria-label={(record?'Load ':'Choose audio and load ')+label+' to '+side(d.i)}
       className={'deck'+side(d.i)+(d.track.id===record?.id?' loaded':'')}
       onClick={()=>record?onLoad(record,d,null,item.url):onPick(item,i,d)}>{side(d.i)}</button>)}</div>
      {file?<button aria-label={'Remove audio '+record.name} title="Remove local file" className="icon plain" disabled={!!busy} onClick={()=>onRemove(item,file)}><X/></button>
       :<button aria-label={'Pair file for '+label} title="Pair a file without loading a deck" className="icon plain" disabled={blocked} onClick={()=>onPick(item,i)}><FileMusic/></button>}
     </div>
    </div>
   })}
   {query&&!visible.length&&<p>No songs match that search.</p>}
   {visible.length>limit&&<button className="wide" onClick={()=>more(limit+30)}>Show more · {visible.length-limit} remaining</button>}
  </div>}
 </section>
}
