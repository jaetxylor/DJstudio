// Read only bounded metadata blocks in the user's own file, with no remote lookups.
const clean = text => text.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,96)
const languageNames = {
 eng:'English',en:'English',cmn:'Mandarin',zh:'Chinese',zho:'Chinese',chi:'Chinese',yue:'Cantonese',
 ja:'Japanese',jpn:'Japanese',ko:'Korean',kor:'Korean',fr:'French',fra:'French',fre:'French',
 mal:'Malayalam',may:'Malay',msa:'Malay',ms:'Malay',ta:'Tamil',tam:'Tamil',hi:'Hindi',hin:'Hindi',
 es:'Spanish',spa:'Spanish',de:'German',deu:'German',ger:'German',tha:'Thai',th:'Thai',vi:'Vietnamese',
 vie:'Vietnamese',id:'Indonesian',ind:'Indonesian',pt:'Portuguese',por:'Portuguese',it:'Italian',ita:'Italian',
 fil:'Filipino',tgl:'Tagalog',ara:'Arabic',ar:'Arabic',zxx:'Instrumental'
}
const fallbacks = {pop:'Pop',dance:'Dance',rnb:'R&B',hiphop:'Hip hop',edm:'EDM',house:'House'}
export const genreChoices=['House','Afro House','Deep House','Melodic House','Progressive House','Tech House','Techno','Dance','EDM','Trance','Drum & Bass','Dubstep','Electro','Pop','K-pop','Mandopop','Hip hop','R&B','Afrobeats','Reggaeton','Rock','Disco','Ambient']
export const languageChoices=['Instrumental','English','Mandarin','Chinese','Malay','Tamil','Cantonese','Korean','Japanese','Thai','Vietnamese','Indonesian','Hindi','Tagalog','Spanish','Portuguese','French','German','Italian','Arabic','Multilingual']
export const keyChoices=Array.from({length:12},(_,i)=>[i+1+'A',i+1+'B']).flat()
const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
function camelot(root,minor){return ((root*7+(minor?4:7))%12+1)+(minor?'A':'B')}
export function parseKey(raw){
 const key=String(raw||'').trim().replaceAll('♭','b').replaceAll('♯','#')
 if(keyChoices.includes(key.toUpperCase()))return key.toUpperCase()
 const note=key.match(/^([a-gA-G])([b#]?)[ ]*(m|M|min|maj|minor|major)?$/i)
 if(!note)return ''
 const semitone=names.indexOf(note[1].toUpperCase())+(note[2]==='#'?1:note[2]==='b'?-1:0)
 return camelot((semitone+12)%12,note[3]==='m'||/^min/i.test(note[3]))
}
function addTag(tags,code,raw){
 const value=clean(raw)
 if(!value)return
 if(['TPE1','ARTIST','IART','©ART'].includes(code))tags.artist=value
 if(['TIT2','TITLE','INAM','©nam'].includes(code))tags.name=value
 if(['TKEY','INITIALKEY','KEY'].includes(code)&&parseKey(value))tags.key=parseKey(value)
 if(['TLAN','LANGUAGE','ILNG'].includes(code)){
  const text=value.toLowerCase()
  let lang=languageNames[text]||languageChoices.find(x=>x.toLowerCase()===text)
  if(!lang&&/^[a-z]{2,3}$/.test(text)&&text!=='und'){
   try{lang=new Intl.DisplayNames('en',{type:'language',fallback:'none'}).of(text)}catch{}
  }
  if(typeof lang==='string')tags.language=lang
 }
 if(['TCON','GENRE','IGNR','©gen'].includes(code)){
  const style=value.replace(/^(?:\(\d+\))+/, '').trim().slice(0,42)
  if(style&&!/^\d+$/.test(style)){
   const fallback=fallbacks[style.toLowerCase().replace(/[^a-z]+/g,'')]
   tags.genre=genreChoices.find(g=>g.toLowerCase()===style.toLowerCase())||(typeof fallback==='string'?fallback:style)
  }
 }
}
export function readTags(bytes,mp4=false){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const str=(pos,n)=>String.fromCharCode(...bytes.subarray(pos,pos+n))
 const sync=i=>bytes[i]*2097152+bytes[i+1]*16384+bytes[i+2]*128+bytes[i+3]
 const u32=pos=>view.getUint32(pos,true)
 const text=(pos,n)=>new TextDecoder().decode(bytes.subarray(pos,pos+Math.min(1024,n)))
 const tags={}
 if(bytes.length<10)return tags
 if(mp4||str(4,4)==='ftyp'){
  // Apple MP4 metadata can live in a moov atom at either end of the file.
  for(let i=bytes.indexOf(105,4);i!==-1;i=bytes.indexOf(105,i+1)){
   if(bytes[i+1]!==108||bytes[i+2]!==115||bytes[i+3]!==116)continue
   const end=i-4+view.getUint32(i-4)
   if(end>bytes.length||end<i+12)continue
   let p=i+4
   for(let n=0;n<240&&p+8<=end;n++){
    const next=p+view.getUint32(p)
    if(next<p+8||next>end)break
    let key=str(p+4,4)
    for(let q=p+8;q+8<=next;){
     const size=view.getUint32(q),atom=str(q+4,4)
     if(size<8||q+size>next)break
     if(atom==='name'&&size>12&&key==='----')key=text(q+12,size-12).toUpperCase()
     if(atom==='data'&&size>16)addTag(tags,key,text(q+16,size-16))
     q+=size
    }
    p=next
   }
   break
  }
  return tags
 }
 if(str(0,4)==='fLaC'){
  let p=4
  for(let i=0;i<128&&p+4<=bytes.length;i++){
   const kind=bytes[p],end=p+4+(bytes[p+1]<<16)+(bytes[p+2]<<8)+bytes[p+3]
   if(end>bytes.length)break
   if((kind&127)===4&&p+8<=end){
    let q=p+8+u32(p+4)
    if(q+4>end)break
    const count=u32(q);q+=4
    for(let j=0;j<Math.min(300,count)&&q+4<=end;j++){
     const len=u32(q);q+=4
     if(q+len>end)break
     const pair=text(q,len),at=pair.indexOf('=')
     if(at>0)addTag(tags,pair.slice(0,at).toUpperCase(),pair.slice(at+1))
     q+=len
    }
   }
   if(kind&128)break
   p=end
  }
  return tags
 }
 if(str(0,4)==='RIFF'&&str(8,4)==='WAVE'){
  let p=12
  for(let i=0;i<128&&p+8<=bytes.length;i++){
   const kind=str(p,4),size=u32(p+4),end=p+8+size
   if(end>bytes.length)break
   if(kind==='LIST'&&str(p+8,4)==='INFO'){
    for(let q=p+12;q+8<=end;){
     const len=u32(q+4)
     if(q+8+len>end)break
     addTag(tags,str(q,4),text(q+8,len));q+=8+len+(len%2)
    }
   }
   p=end+(size%2)
  }
  return tags
 }
 if(str(0,3)!=='ID3'||![3,4].includes(bytes[3])||bytes[5]&128)return tags
 const v4=bytes[3]===4,limit=Math.min(10+sync(6),bytes.length)
 let p=10
 if(bytes[5]&64&&limit>=14)p+=v4?sync(p):4+view.getUint32(p)
 for(let frame=0;p+10<=limit&&frame<300;frame++){
  const key=str(p,4),size=v4?sync(p+4):view.getUint32(p+4)
  if(!size||p+10+size>limit)break
  if(['TPE1','TIT2','TKEY','TLAN','TCON'].includes(key)&&bytes[p+9]===0){
   const charset=['windows-1252','utf-16le','utf-16be','utf-8'][bytes[p+10]]
   if(charset){
    const body=bytes.subarray(p+11,p+10+Math.min(1024,size))
    const encoding=bytes[p+10]===1&&body[0]===254&&body[1]===255?'utf-16be':charset
    addTag(tags,key,new TextDecoder(encoding).decode(body))
   }
  }
  p+=10+size
 }
 return tags
}

// Sparse semitone analysis of short Hann-windowed excerpts sampled throughout the file.
// The model uses the distribution across the scale rather than trusting a single bass note.
export function estimateTone(buffer,wantKey=true){
 const pcm=buffer.getChannelData(0),stride=Math.max(1,Math.floor(buffer.sampleRate/5000))
 const rate=buffer.sampleRate/stride,n=Math.min(1536,Math.floor(pcm.length/stride))
 if(n<512)return {key:'—'}
 const frame=new Float32Array(n),chroma=new Float64Array(12)
 const coefficients=Array.from({length:48},(_,i)=>2*Math.cos(2*Math.PI*110*Math.pow(2,i/12)/rate))
 let sum=0,diff=0,peak=0
 const slices=32
 for(let i=0;i<slices;i++){
  const start=Math.floor((pcm.length-n*stride)*(i+.5)/slices)
  for(let j=0;j<n;j++){
   const m=start+j*stride,v=pcm[m]
   sum+=v*v;diff+=(v-(pcm[m+stride]||0))**2;peak=Math.max(peak,Math.abs(v))
   frame[j]=v*(.5-.5*Math.cos(2*Math.PI*j/n))
  }
  if(wantKey){
   let total=0
   const pitches=new Float64Array(12)
   for(let k=0;k<coefficients.length;k++){
    const c=coefficients[k]
    let x=0,y=0
    for(let j=0;j<n;j++){const z=frame[j]+c*x-y;y=x;x=z}
    const mag=Math.sqrt(Math.max(0,x*x+y*y-c*x*y))
    pitches[(k+9)%12]+=mag;total+=mag
   }
   if(total>.03)for(let k=0;k<12;k++)chroma[k]+=pitches[k]/total
  }
 }
 if(peak<.002||!sum)return {key:'—'}
 const rms=Math.sqrt(sum/(slices*n)),brightness=Math.min(1,Math.sqrt(diff/sum))
 const energy=Math.max(1,Math.min(10,Math.round(1+12*rms/peak+4*brightness+5*rms)))
 let key='—',top=-Infinity,runner=-Infinity
 if(wantKey)for(const minor of [true,false])for(let root=0;root<12;root++){
  const weights=minor?[1,-.6,.25,.65,-.5,.33,-.5,.81,.2,-.5,.3,-.5]:[1,-.6,.25,-.5,.65,.33,-.5,.81,-.5,.2,-.5,.3]
  const score=weights.reduce((s,v,j)=>s+v*chroma[(root+j)%12],0)
  if(score>top){runner=top;top=score;key=camelot(root,minor)}
  else if(score>runner)runner=score
 }
 return {key:top-runner>.18?key:'—',energy}
}
export async function privateTags(file,buf){
 let headers={}
 try{
  const max=524288
  const prefix=new Uint8Array(await file.slice(0,max).arrayBuffer())
  headers=readTags(prefix)
  if(file.size>max&&!Object.keys(headers).length&&String.fromCharCode(...prefix.subarray(4,8))==='ftyp'){
   headers=readTags(new Uint8Array(await file.slice(-max).arrayBuffer()),true)
  }
 }catch{}
 return {...estimateTone(buf,!headers.key),...headers}
}
