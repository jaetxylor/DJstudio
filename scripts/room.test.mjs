import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync, readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {DatabaseSync} from 'node:sqlite'
import {avatar, dances, names, outfits, pack} from '../app/avatar.js'

// Exercise the real handler and migrations, replacing the Workers binding only.
const route = readFileSync(new URL('../app/api/room/route.ts', import.meta.url), 'utf8')
const source = stripTypeScriptTypes(route.replace(
  /import\s*\{\s*env\s*\}\s*from\s*['"]cloudflare:workers['"]/,
  'export const env = {}'
))
const {env, POST} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
const migrations = new URL('../drizzle/', import.meta.url)
function database(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('PRAGMA foreign_keys = ON')
  for (const name of readdirSync(migrations).filter(n => n.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL(name, migrations), 'utf8'))
  }
  return {
    prepare(sql) {
      const statement = db.prepare(sql)
      return {bind: (...values) => ({run() {
        const results = statement.all(...values)
        const meta = db.prepare('SELECT changes() AS changes').get()
        return {results, meta}
      }})}
    },
    batch(jobs) {
      db.exec('BEGIN')
      try {
        const rows = jobs.map(job => job.run())
        db.exec('COMMIT')
        return rows
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}

async function request(op, payload = {}, status = 200) {
  const result = await POST(new Request('https://local.test/api/room', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...payload, op})
  }))
  const body = await result.json()
  assert.equal(result.status, status, op + ' returned ' + result.status + ' ' + (body.error || ''))
  return body
}
async function start(t) {
  env.DB = database(t)
  let now = 1_800_000_000_000
  t.mock.method(Date, 'now', () => now)
  const host = await request('create')
  const join = (name, status) => request('join', {code: host.code, name}, status)
  const push = status => request('push', {...host, seq: 1, data: 'packet', meta: {track:'Test', beat:0, bpm:124, level:0.4}}, status)
  return {host, join, push, advance: ms => {now += ms}}
}

test('an invite survives 54 seconds away, admits two guests and delivers the host packet to both', async t => {
  const {advance, join, push} = await start(t)
  advance(54_000)
  const a = await join('Lily'), b = await join('Alex')
  assert.deepEqual([a.slot, b.slot], [1, 2])
  await join('Third', 409)
  await push()
  for (const guest of [a, b]) {
    const {packets} = await request('listen', guest)
    assert.equal(packets[0].data, 'packet')
  }
})
test('locking blocks new arrivals and unlocking restores the same invite', async t => {
  const {host, join} = await start(t)
  await request('lock', {...host, value: true})
  await join('Lily', 409)
  await request('lock', {...host, value: false})
  assert.equal((await join('Lily')).slot, 1)
})
test('a host ping renews the lease without a deck playing', async t => {
  const {advance, host, join} = await start(t)
  advance(540_000)
  await request('ping', host)
  advance(120_000)
  await join('Lily')
})
test('ten minutes of host inactivity expires the invite and rejects a late push', async t => {
  const {advance, join, push} = await start(t)
  advance(600_001)
  await join('Lily', 404)
  await push(410)
})
test('the 30-second guest timeout releases a seat without extending the old credentials', async t => {
  const {advance, join} = await start(t)
  const guest = await join('Lily')
  advance(30_001)
  const replacement = await join('Alex')
  assert.equal(replacement.slot, guest.slot)
  await request('listen', guest, 410)
  await request('listen', replacement)
})
test('ending the room invalidates the link, guest session and host immediately', async t => {
  const {host, join, push} = await start(t)
  const guest = await join('Lily')
  await push()
  await request('end', host)
  await join('Alex', 404)
  await request('listen', guest, 410)
  await push(410)
})
test('no old audio is replayed while a new guest waits for the DJ to return', async t => {
  const {host, advance, join, push} = await start(t)
  await join('First')
  await push()
  advance(54_000)
  const guest = await join('Second')
  assert.deepEqual((await request('listen', guest)).packets, [])
  await request('push', {...host, seq:2, data:'back', meta:{track:'Test', beat:1, bpm:124, level:0.6}})
  assert.deepEqual((await request('listen', guest)).packets.map(p=>p.data), ['back'])
})

async function onCam(t) {
  const room = await start(t)
  const a = await room.join('Lily'), b = await room.join('Alex')
  const listen = (guest, payload) => request('listen', {...guest, ...payload}).then(r => r.cam)
  return {...room, a, b, listen, begin: status => request('cam', room.host, status)}
}
test('vibe cam asks both guests in private and shows them only after two yeses', async t => {
  const {a, b, listen, begin, host} = await onCam(t)
  assert.equal((await begin()).cam.phase, 'ask')
  assert.equal((await listen(a)).mine, 'ask')
  assert.equal((await listen(a, {cam:'yes'})).mine, 'yes')
  const other = await listen(b), seen = (await request('ping', host)).cam
  assert.equal(other.mine, 'ask')
  assert.equal('mine' in seen, false)
  const pair = await listen(b, {cam:'yes'})
  assert.equal(pair.phase, 'pair')
  assert.deepEqual(pair.slots, [1, 2])
})
test('a no and no answer look identical to everyone else', async t => {
  const views = []
  for (const answer of [{cam:'no'}, {}]) {
    const {a, b, listen, begin, host, advance} = await onCam(t)
    await begin()
    await listen(a, {cam:'yes'})
    await listen(b, answer)
    const during = [(await request('ping', host)), await listen(a)]
    advance(10_001)
    // Too late to change anything.
    await listen(b, {cam:'yes'})
    views.push(JSON.stringify([...during, await request('ping', host), await listen(a)]).replace(/\d{12,}/g, 't'))
    assert.equal((await listen(a)).phase, 'dj')
    t.mock.restoreAll()
  }
  assert.equal(views[0], views[1])
})
test('a high five needs two taps on the same song beat', async t => {
  const {a, b, listen, begin, advance} = await onCam(t)
  await begin()
  await listen(a, {five:1}); await listen(b, {five:1})
  await listen(a, {cam:'yes'}); await listen(b, {cam:'yes'})
  assert.equal((await listen(a, {five:32})).five, false)
  assert.equal((await listen(b, {five:36})).five, false)
  advance(900)
  assert.equal((await listen(a, {five:36.4})).five, true)
  advance(8_001)
  assert.equal((await listen(a)).phase, undefined)
})
test('stepping off hands the screen to the DJ, and a muted or lone guest cannot be asked', async t => {
  const {a, b, listen, begin, advance, host} = await onCam(t)
  await begin()
  await listen(a, {cam:'yes'}); await listen(b, {cam:'yes'})
  assert.equal((await listen(a, {cam:'no'})).phase, 'dj')
  await begin(409)
  advance(25_000)
  await listen(a); await listen(b)
  advance(26_000)
  await request('mute', {...host, target:1, value:true})
  await listen(a); await listen(b)
  await begin(409)
  await request('mute', {...host, target:1, value:false})
  await begin()
  await request('leave', b)
  assert.equal((await listen(a, {cam:'yes'})).phase, 'ask')
})
test('the DJ sees the avatar a guest chose on the way in', async t => {
  const {host} = await start(t)
  await request('join', {code: host.code, name: 'Ana', look: 4})
  await request('join', {code: host.code, name: 'Ben', look: 4})
  const {people} = await request('ping', host)
  assert.deepEqual(people.map(p => p.look), [4, 4])
})
test('outfit and dance travel with the avatar', async t => {
  const {host, join} = await start(t)
  const a = await join('Ana')
  const last = pack(names.length - 1, outfits.length - 1, dances.length - 1)
  assert.deepEqual(avatar(last), {who: 5, outfit: 5, dance: 3})
  for (let n = 0; n <= last; n++) {
    const {who, outfit, dance} = avatar(n)
    assert.equal(pack(who, outfit, dance), n)
  }
  const seen = async () => (await request('ping', host)).people.find(p => p.slot === a.slot).look
  await request('listen', {...a, look: last})
  assert.equal(await seen(), last)
  // An avatar that does not exist is ignored.
  assert.equal(avatar(last + 1), null)
  await request('listen', {...a, look: last + 1})
  assert.equal(await seen(), last)
})
