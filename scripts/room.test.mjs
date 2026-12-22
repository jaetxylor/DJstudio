import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync, readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {DatabaseSync} from 'node:sqlite'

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
