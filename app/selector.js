// Small on-device regression model. The seed set below is authored musical
// guidance, not listening history. Inputs run from poor (0) to ideal (1)
// for tempo, key, style, vocals, energy direction and demo popularity.
// Last value is our suitability label for that combination.
const examples=[
 [1,1,1,1,1,1,1], [1,1,1,1,1,0,.95], [0,1,1,1,1,.5,.52],
 [1,0,1,1,1,.5,.79], [1,1,0,1,1,.5,.84], [1,1,1,0,1,.5,.86],
 [1,1,1,1,0,.5,.79], [.9,.8,.7,1,1,.8,.92], [.95,.8,1,.6,.7,.1,.82],
 [.2,.1,.2,.2,.2,1,.14], [0,0,0,0,0,0,0], [.55,.55,.55,.55,.55,.55,.56],
 [.7,.2,.6,.9,.9,.2,.63], [.4,.9,.2,.8,.9,.3,.56], [.7,.6,.2,.6,.2,1,.53],
 [1,.6,.8,.8,.1,.2,.69], [.3,.5,.3,.3,.95,.5,.44], [0,.8,.5,.6,.2,.4,.23]
]
const group=t=>/house$/.test(t)?'house':/pop$/.test(t)?'pop':t
const token=s=>String(s||'').toLowerCase().trim().slice(0,42)
const round=x=>Math.round(x*100)/100
const cmp=(a,b)=>a&&b?(a===b?1:0):.5
const unknown=t=>!t||t==='—'||t==='Local'||t==='Untagged'
const vecDot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const val=(arr,fn)=>Array.from({length:arr},(_,i)=>fn(i))

// Ridge regression on a small positive definite matrix, solved by Cholesky factorization.
function ridge(rows,similarity,target,penalty){
 const n=rows.length
 const L=val(n,()=>new Float64Array(n)), result=new Float64Array(n)
 for(let i=0;i<n;i++){
  for(let j=0;j<=i;j++){
   let d=similarity(rows[i],rows[j])+(i===j?penalty:0)
   for(let k=0;k<j;k++)d-=L[i][k]*L[j][k]
   L[i][j]=i===j?Math.sqrt(d):d/L[j][j]
  }
  let y=target(rows[i])
  for(let j=0;j<i;j++)y-=L[i][j]*result[j]
  result[i]=y/L[i][i]
 }
 for(let i=n-1;i>=0;i--){
  let y=result[i]
  for(let j=i+1;j<n;j++)y-=L[j][i]*result[j]
  result[i]=y/L[i][i]
 }
 return x=>rows.reduce((sum,row,i)=>sum+result[i]*similarity(x,row),0)
}
const seed=ridge(examples,(a,b)=>vecDot(a.slice(0,6),b),row=>row[6],.045)
export function playingKey(key,rate=1,pitch=0){
 if(!/^(?:[1-9]|1[012])[AB]$/.test(key))return '—'
 // Every 7 semitones moves one Camelot slot, so one semitone moves 7.
 const step=12*Math.log2(rate)+pitch
 const rounded=Math.round(step)
 if(!Number.isFinite(step)||Math.abs(step-rounded)>.32)return '—'
 return ((parseInt(key)-1+7*rounded)%12+12)%12+1+key.at(-1)
}
export function harmonic(a,b){
 if(!/^(?:[1-9]|1[012])[AB]$/.test(a)||!/^(?:[1-9]|1[012])[AB]$/.test(b))return .5
 if(a===b)return 1
 const delta=Math.abs(parseInt(a)-parseInt(b))
 if(!delta||a.at(-1)===b.at(-1)&&(delta===1||delta===11))return .91
 return delta===2||delta===10?.38:.14
}
export function descriptor(t){
 return {
  bpm:Math.max(1,+t.bpm||120),energy:+t.energy||0,
  key:unknown(t.key)?'':t.key,rank:t.private?0:+t.rank||0,
  genre:unknown(t.genre)?'':token(t.genre),
  language:unknown(t.language)?'':token(t.language)
 }
}
export function transition(from,to,mode='smooth'){
 const a=descriptor(from),b=descriptor(to)
 const speed=(b.bpm-a.bpm)/a.bpm
 const tempo=Math.exp(-Math.abs(speed)*8)
 const style=a.genre&&b.genre&&group(a.genre)===group(b.genre)&&a.genre!==b.genre?.76:cmp(a.genre,b.genre)
 const vocals=a.language&&b.language&&a.language!==b.language?
  [a.language,b.language].includes('instrumental')?.74:.25:cmp(a.language,b.language)
 const target=Math.max(1,Math.min(10,a.energy+(mode==='build'?2:mode==='ease'?-2:0)))
 const energy=a.energy&&b.energy?Math.exp(-Math.abs(target-b.energy)*.48):.5
 const popularity=b.rank?Math.max(0,(5-b.rank)/4):.5
 // Compact profile for learning. No track name, file, provider metadata or URL.
 return {x:[tempo,harmonic(a.key,b.key),style,vocals,energy,popularity].map(round),
  bpm:Math.round(b.bpm),energy:b.energy,genre:b.genre,language:b.language,mode}
}
function similarity(a,b){
 let distance=0
 for(let i=0;i<5;i++)distance+=(a.x[i]-b.x[i])**2
 // Gaussian similarity for the transition plus learned categorical preferences.
 return .47*Math.exp(-2.5*distance-((a.bpm-b.bpm)/13)**2-((a.energy-b.energy)/3)**2)
  +.26*Number(a.genre!==''&&a.genre===b.genre)+.2*Number(a.language!==''&&a.language===b.language)+.07*Number(a.mode===b.mode)
}
export function samePattern(a,b){
 return a.bpm===b.bpm&&a.energy===b.energy&&a.genre===b.genre&&a.language===b.language&&a.mode===b.mode&&a.x.every((v,i)=>b.x[i]===v)
}
export const voteLimit=48
export function restoreVotes(data){
 try{
  const items=JSON.parse(data)
  return items.slice(-voteLimit).filter(v=>Array.isArray(v?.x)&&v.x.length===6&&v.x.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&
   Number.isFinite(v.bpm)&&Number.isFinite(v.energy)&&[v.genre,v.language].every(s=>typeof s==='string'&&s.length<=42)&&
   ['build','ease','smooth'].includes(v.mode)&&[1,-1].includes(v.y))
 }catch{return []}
}
export function rate(votes,item,y){
 const old=votes.find(v=>samePattern(v,item)),newVotes=votes.filter(v=>v!==old)
 if(old?.y!==y)newVotes.push({...item,y})
 return newVotes.slice(-voteLimit)
}
export function train(votes=[]){
 const preference=ridge(votes,similarity,item=>item.y,.54)
 return item=>{
  const base=seed(item.x)
  const personal=preference(item)
  const rating=votes.find(v=>samePattern(v,item))?.y||0
  // An explicit vote outweighs the same preference inferred from a neighboring transition.
  return {score:base+.29*Math.tanh(personal)+.09*rating,personal,rating}
 }
}
export function explain(a,b){
 const speed=round(b.bpm-a.bpm),key=harmonic(a.key,b.key)
 const words=[Math.abs(speed)<.1?'Same tempo':Math.abs(speed)+' BPM '+(speed>0?'faster':'slower')]
 if(key===1)words.push('same key')
 else if(key>.85)words.push('compatible key')
 if(a.energy&&b.energy){
  const diff=b.energy-a.energy
  words.push(diff===0?'steady energy':diff>0?'lifts the energy':'eases the energy')
 }
 if(!unknown(a.language)&&!unknown(b.language)&&a.language===b.language&&a.language!=='Instrumental')words.push('both in '+b.language)
 if(Math.abs(speed)/a.bpm>.09)words.push('try a drop swap')
 else if(key<.4)words.push('blend the drums')
 return words.join(' · ')
}

// Consolidate equivalent copies across the studio, imported music and local
// audio paired to links. A differently named mix or radio edit stays distinct.
export function recording(t){
 const clean=s=>String(s||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
 const artist=clean(t.artist)
 const title=clean(t.name)
 return (artist==='private practice'?'':artist)+'\u0000'+title
}
export function uniquePicks(rows,reference){
 const observed=new Map()
 function remember(t){
  const id=recording(t),seconds=observed.get(id)||[]
  if(seconds.some(v=>Math.abs(v-t.duration)<1.5))return false
  seconds.push(t.duration)
  observed.set(id,seconds)
  return true
 }
 remember(reference)
 return rows.filter(row=>remember(row.t))
}
