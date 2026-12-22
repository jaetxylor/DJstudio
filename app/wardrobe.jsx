import {useEffect,useRef} from 'react'
import {avatar,dances,names,originals,outfits,pack} from './avatar.js'
export const lookImage=n=>'/models/look-'+(avatar(n)?.who??0)+'.webp'
/** Person, outfit and signature dance, tried on live. `live` off shows the portrait and downloads no 3D. */
export function Wardrobe({value,change,live=true,disabled}){
 const chosen=avatar(value),{who,outfit,dance}=chosen||{outfit:0,dance:0},stage=useRef(null),look=useRef(value)
 look.current=value
 const on=live&&!!chosen
 useEffect(()=>{
  if(!on)return
  const root=stage.current
  let stop,left=false
  // If 3D cannot start, the portrait stays.
  import('./preview.js').then(({createPreview})=>{if(!left)stop=createPreview(root,()=>look.current)}).catch(()=>{})
  return ()=>{left=true;stop?.();root.classList.remove('ready')}
 },[on])
 const pick=(name,label,list,current,set,off)=><fieldset className={'field '+name} disabled={disabled||off}><legend>{label}</legend>
  <div>{list.map(([text,face],i)=><label key={text} title={text}><input type="radio" name={name} aria-label={text} required autoFocus={name==='who'&&i===(who??0)} checked={current===i} onChange={()=>change(set(i))}/>{face}</label>)}</div>
 </fieldset>
 return <div className="wardrobe">
  <div className="tryOn" ref={stage} aria-hidden="true">{chosen?<><img src={lookImage(value)} alt=""/><b>{names[who]}</b></>:<p>Pick someone to see them dance.</p>}</div>
  {pick('who','Choose your avatar',names.map((n,i)=>[n,<img key={n} src={lookImage(i)} alt=""/>]),who,i=>pack(i,outfit,dance))}
  {pick('outfit','Outfit colour',outfits.map(([n,rgb])=>[n,<i key={n} style={{background:`rgb(${rgb||originals[who??0]})`}}/>]),chosen?outfit:-1,i=>pack(who,i,dance),!chosen)}
  {pick('dance','Signature dance',dances.map(n=>[n,<span key={n}>{n}</span>]),chosen?dance:-1,i=>pack(who,outfit,i),!chosen)}
 </div>
}
