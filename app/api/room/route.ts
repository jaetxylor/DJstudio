import {env} from 'cloudflare:workers'
export const dynamic="force-dynamic"
const reply=(value:object,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private,no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const codeOf=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%32]).join('')
const coordinate=(n:unknown)=>typeof n==='number'?Math.max(-1,Math.min(1,n)):0
// Vibe Cam: ask in private, then show the pair, or the DJ when it is not a match.
const ASK=10000,PAIR=26000,DJ=8000,AFTER=8000,REST=60000
// A guest only ever learns their own answer. "No" and no answer look the same to everyone.
function camera(rows:Record<string,unknown>[],now:number,slot:number){
 const r=rows[0] as {cam:number|null,shown:number|null,five:number|null}|undefined
 if(!r?.cam)return null
 const rest=Math.max(0,r.cam+REST-now),yes=rows.filter(f=>f.answer==='yes').map(f=>f.slot),mine=rows.find(f=>f.slot===slot)?.answer
 const view=(phase:string,end:number,more={})=>({id:r.cam,phase,left:end-now,rest,...more})
 if(r.shown){
  const end=r.five?r.five+AFTER:r.shown+PAIR
  if(yes.length===2&&now<end)return view('pair',end,{slots:yes,five:!!r.five})
 }else if(now<r.cam+ASK)return view('ask',r.cam+ASK,mine==='ask'||mine==='yes'?{mine}:{})
 else if(now<r.cam+ASK+DJ)return view('dj',r.cam+ASK+DJ)
 return rest?{rest}:null
}
export async function POST(req:Request){
 if(!req.headers.get('content-type')?.includes('application/json')||req.headers.get('sec-fetch-site')==='cross-site')return fail('Use the studio to open a room.',403)
 const db=env.DB
 if(!db)return fail('Live rooms are unavailable.',503)
 // A mobile OS can freeze both timers and audio while the DJ shares a link.
 // End set still invalidates the room immediately. Listeners cannot extend it.
 const now=Date.now(), stale=now-600000, away=now-30000
 const sql=(s:string,...args:unknown[])=>db.prepare(s).bind(...args)
 const raw=await req.text()
 if(raw.length>34000)return fail('Frame too large')
 let b
 try{b=JSON.parse(raw)}catch{return fail('Invalid request')}
 if(!b||typeof b!=='object')return fail('Invalid request')
 const {op,code,secret,slot}=b
 // Person, outfit and dance in one number: see app/avatar.js.
 const look=Number.isInteger(b.look)&&b.look>=0&&b.look<144?b.look:null
 if(op==='create'){
  const code=codeOf(),secret=crypto.randomUUID()
  await db.batch<Record<string,unknown>>([sql("DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE updated < ? LIMIT 8)",stale),sql("INSERT INTO rooms(code,secret,updated) VALUES(?,?,?)",code,secret,now)])
  return reply({code,secret,slot:0})
 }
 if(!/^[A-Z2-9]{6}$/.test(code))return fail('Check the six-character room code.')
 const people=sql("SELECT slot,name,coalesce(look,slot) AS look,x,z,action,until,muted FROM fans WHERE code=? AND last>? ORDER BY slot",code,away)
 const cam=sql("SELECT r.cam,r.shown,r.five,f.slot,f.cam AS answer FROM rooms r LEFT JOIN fans f ON f.code=r.code AND f.last>? AND f.muted=0 WHERE r.code=? ORDER BY f.slot",away,code)
 if(op==='join'){
  const name=String(b.name||'Guest').replace(/[\x00-\x1F]/g,'').trim().slice(0,20)||'Guest'
  const secret=crypto.randomUUID()
  const [,ins,room]=await db.batch<Record<string,unknown>>([
   sql("DELETE FROM fans WHERE code=? AND last<=?",code,away),
   sql(`INSERT INTO fans(code,slot,secret,name,x,z,last,look)
     SELECT r.code,s.n,?, ?, (s.n-1.5)*0.82,0,?,? FROM rooms r CROSS JOIN (SELECT 1 n UNION ALL SELECT 2) s
     WHERE r.code=? AND r.locked=0 AND r.updated>? AND NOT EXISTS(SELECT 1 FROM fans f WHERE f.code=r.code AND f.slot=s.n) ORDER BY s.n LIMIT 1 RETURNING slot`,secret,name,now,look,code,stale),
   sql("SELECT locked FROM rooms WHERE code=? AND updated>?",code,stale)
  ])
  if(!room.results.length)return fail('This invite is inactive. Check the code or ask the DJ for a fresh link.',404)
  if(!ins.results.length)return fail(room.results[0].locked?'The room is locked. Ask the DJ to tap Unlock room, then try again.':'Both guest spots are taken. Try again when someone leaves.',409)
  return reply({code,secret,slot:ins.results[0].slot})
 }
 if(typeof secret!=='string'||![0,1,2].includes(slot))return fail('Room closed.',403)
 if(slot===0){
  if(op==='end'){await sql('DELETE FROM rooms WHERE code=? AND secret=?',code,secret).run();return reply({closed:true})}
  const auth="EXISTS (SELECT 1 FROM rooms WHERE code=? AND secret=? AND updated>?)"
  const jobs=[sql("UPDATE rooms SET updated=max(?,updated) WHERE code=? AND secret=? AND updated>?",now,code,secret,stale)]
  if(op==='push'){
   const {data,seq,meta}=b
   if(!Number.isSafeInteger(seq)||seq<1||typeof data!=='string'||data.length>27000||!meta||typeof meta.track!=='string'||(meta.call&&typeof meta.call.text!=='string')||typeof meta.beat!=='number'||typeof meta.bpm!=='number'||typeof meta.level!=='number'||JSON.stringify(meta).length>1500)return fail('Invalid frame')
   jobs.push(sql(`INSERT INTO frames(code,slot,seq,data,meta)
    SELECT ?,?,?,?,? WHERE ${auth} AND EXISTS(SELECT 1 FROM fans WHERE code=? AND last>?)
    ON CONFLICT(code,slot) DO UPDATE SET seq=excluded.seq,data=excluded.data,meta=excluded.meta WHERE excluded.seq>frames.seq`,
    code,seq%8,seq,data,JSON.stringify({...meta,storedAt:now}),code,secret,stale,code,away))
  }else if(op==='lock')jobs.push(sql("UPDATE rooms SET locked=? WHERE code=? AND secret=?",b.value?1:0,code,secret))
  else if(op==='mute')jobs.push(sql(`UPDATE fans SET muted=?,action=NULL,until=0 WHERE code=? AND slot=? AND ${auth}`,b.value?1:0,code,b.target,code,secret,stale))
  else if(op==='kick')jobs.push(sql(`DELETE FROM fans WHERE code=? AND slot=? AND ${auth}`,code,b.target,code,secret,stale))
  else if(op==='cam')jobs.push(
   sql(`UPDATE rooms SET cam=?,shown=NULL,five=NULL WHERE code=? AND secret=? AND updated>? AND coalesce(cam,0)<=?
    AND (SELECT count(*) FROM fans WHERE code=? AND last>? AND muted=0)=2`,now,code,secret,stale,now-REST,code,away),
   sql("UPDATE fans SET tap=NULL,cam=CASE WHEN muted=0 AND last>? THEN 'ask' END WHERE code=? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND secret=? AND cam=?)",away,code,code,secret,now))
  else if(op!=='ping')return fail('Unknown control')
  jobs.push(people,cam)
  const batch=await db.batch<Record<string,unknown>>(jobs)
  if(!batch[0].meta.changes)return fail('This set ended.',410)
  if(op==='cam'&&!batch[1].meta.changes)return fail('Vibe Cam needs two guests, and a minute between goes.',409)
  return reply({people:batch[batch.length-2].results,cam:camera(batch[batch.length-1].results,now,0),now})
 }
 if(op==='leave'){
  await sql("DELETE FROM fans WHERE code=? AND slot=? AND secret=?",code,slot,secret).run()
  return reply({closed:true})
 }
 if(op!=='listen')return fail('Only the DJ can control this set.',403)
 const act=['cheer','wave','jump','hands','dance'].includes(b.action)?b.action:null
 const after=Number.isSafeInteger(b.after)?b.after:0
 const me=[code,slot,secret],choice=[]
 if(b.cam==='yes')choice.push(
  sql("UPDATE fans SET cam='yes' WHERE code=? AND slot=? AND secret=? AND cam='ask' AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND shown IS NULL AND cam>?)",...me,code,now-ASK),
  sql("UPDATE rooms SET shown=? WHERE code=? AND shown IS NULL AND cam>? AND (SELECT count(*) FROM fans WHERE code=? AND cam='yes' AND muted=0 AND last>?)=2",now,code,now-ASK,code,away))
 else if(b.cam==='no')choice.push(
  // Stepping off mid-show hands the screen to the DJ.
  sql(`UPDATE rooms SET cam=?,shown=NULL,five=NULL WHERE code=? AND coalesce(five+${AFTER},shown+${PAIR})>?
   AND EXISTS(SELECT 1 FROM fans WHERE code=? AND slot=? AND secret=? AND cam='yes')`,now-ASK,code,now,...me),
  sql("UPDATE fans SET cam='no' WHERE code=? AND slot=? AND secret=? AND cam IS NOT NULL",...me))
 // Everyone hears the song at a different delay, so taps are compared by song beat, not by clock.
 if(typeof b.five==='number')choice.push(
  sql("UPDATE fans SET tap=? WHERE code=? AND slot=? AND secret=? AND cam='yes' AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND five IS NULL AND shown>?)",b.five,...me,code,now-PAIR),
  sql("UPDATE rooms SET five=? WHERE code=? AND five IS NULL AND shown>? AND (SELECT count(tap)=2 AND max(tap)-min(tap)<=.6 FROM fans WHERE code=? AND cam='yes')",now,code,now-PAIR,code))
 const [member,fans,frames,...rest]=await db.batch<Record<string,unknown>>([
  sql(`UPDATE fans SET last=?,look=coalesce(?,look),x=coalesce(?,x),z=coalesce(?,z),
    action=CASE WHEN muted=0 AND ? IS NOT NULL THEN ? ELSE action END,
    until=CASE WHEN muted=0 AND ? IS NOT NULL THEN ? ELSE until END
    WHERE code=? AND slot=? AND secret=? AND last>? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND updated>?)`,
    now,look,b.move?coordinate(b.move.x):null,b.move?coordinate(b.move.z):null,act,act,act,now+(act==='dance'?12000:3600),code,slot,secret,away,code,stale),
  people,
  sql("SELECT seq,data,meta FROM frames WHERE code=? AND seq>? AND EXISTS(SELECT 1 FROM fans WHERE code=? AND slot=? AND secret=?) ORDER BY seq DESC LIMIT 5",code,after,code,slot,secret),
  ...choice,cam
 ])
 if(!member.meta.changes)return fail('The set ended or the DJ removed you.',410)
 // A room may outlive its audio. A late guest must never hear the few
 // seconds of old audio remaining in the ring after the DJ goes offline.
 const packets=frames.results.reverse().map(f=>({...f,meta:JSON.parse(f.meta as string)}))
  .filter(f=>f.meta.storedAt>now-4000)
 return reply({now,people:fans.results,packets,cam:camera(rest[rest.length-1].results,now,slot)})
}
