import {env} from 'cloudflare:workers'
export const dynamic="force-dynamic"
const reply=(value:object,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private,no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const codeOf=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%32]).join('')
const coordinate=(n:unknown)=>typeof n==='number'?Math.max(-1,Math.min(1,n)):0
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
 const look=Number.isInteger(b.look)&&b.look>=0&&b.look<6?b.look:null
 if(op==='create'){
  const code=codeOf(),secret=crypto.randomUUID()
  await db.batch<Record<string,unknown>>([sql("DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE updated < ? LIMIT 8)",stale),sql("INSERT INTO rooms(code,secret,updated) VALUES(?,?,?)",code,secret,now)])
  return reply({code,secret,slot:0})
 }
 if(!/^[A-Z2-9]{6}$/.test(code))return fail('Check the six-character room code.')
 const people=sql("SELECT slot,name,coalesce(look,slot) AS look,x,z,action,until,muted FROM fans WHERE code=? AND last>? ORDER BY slot",code,away)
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
  else if(op!=='ping')return fail('Unknown control')
  jobs.push(people)
  const batch=await db.batch(jobs)
  if(!batch[0].meta.changes)return fail('This set ended.',410)
  return reply({people:batch[batch.length-1].results,now})
 }
 if(op==='leave'){
  await sql("DELETE FROM fans WHERE code=? AND slot=? AND secret=?",code,slot,secret).run()
  return reply({closed:true})
 }
 if(op!=='listen')return fail('Only the DJ can control this set.',403)
 const act=['cheer','wave','jump','hands','dance'].includes(b.action)?b.action:null
 const after=Number.isSafeInteger(b.after)?b.after:0
 const [member,fans,frames]=await db.batch<Record<string,unknown>>([
  sql(`UPDATE fans SET last=?,look=coalesce(?,look),x=coalesce(?,x),z=coalesce(?,z),
    action=CASE WHEN muted=0 AND ? IS NOT NULL THEN ? ELSE action END,
    until=CASE WHEN muted=0 AND ? IS NOT NULL THEN ? ELSE until END
    WHERE code=? AND slot=? AND secret=? AND last>? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND updated>?)`,
    now,look,b.move?coordinate(b.move.x):null,b.move?coordinate(b.move.z):null,act,act,act,now+(act==='dance'?12000:3600),code,slot,secret,away,code,stale),
  people,
  sql("SELECT seq,data,meta FROM frames WHERE code=? AND seq>? AND EXISTS(SELECT 1 FROM fans WHERE code=? AND slot=? AND secret=?) ORDER BY seq DESC LIMIT 5",code,after,code,slot,secret)
 ])
 if(!member.meta.changes)return fail('The set ended or the DJ removed you.',410)
 // A room may outlive its audio. A late guest must never hear the few
 // seconds of old audio remaining in the ring after the DJ goes offline.
 const packets=frames.results.reverse().map(f=>({...f,meta:JSON.parse(f.meta as string)}))
  .filter(f=>f.meta.storedAt>now-4000)
 return reply({now,people:fans.results,packets})
}
