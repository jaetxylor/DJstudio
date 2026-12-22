import assert from 'node:assert/strict'
import test from 'node:test'
import {inviteLink, parseInvite} from '../app/invite.js'

const app = 'https://phase-dj-studio.jaetxylor.chatgpt.site'
const code = 'AB2C9D'
test('typed and pasted room codes survive phone spacing and punctuation', () => {
  for (const value of [' ab2c9D ', 'a b 2 C 9 d', 'ab2-c9d', 'AB2 – C9D', 'ab2\u00a0c9d', 'ab2\u200bc9d']) {
    assert.equal(parseInvite(value), code)
  }
})
test('full URLs, search strings and fragment links open the same room', () => {
  for (const value of [
    app + '/?join=AB2C9D', app + '/?source=share&JOIN=ab2c9d#top',
    '?join=ab2%20c9d', '/?Join=ab2-c9d', '#JOIN=ab2c9d',
    app + '/#join=AB2C9D', app + '/?utm_source=chat#join=ab2c9d&other=true',
    app + '/?join=#join=AB2C9D', 'http://localhost:4173/?join=ab2+c9d'
  ]) assert.equal(parseInvite(value), code)
})
test('an invalid invite never silently truncates into another valid room', () => {
  for (const value of [null, undefined, 123456, {}, '', 'AB2C9', 'ABC123', 'AB2C9D00', 'A#2C9D',
    'AB2C!D', 'AB2Cß', app, app + '/?join=AB2C9Dextra', '?rejoin=AB2C9D', '#join=ABC',
    '?join=ab%3F2c9d', 'javascript:void(0)?join=AB2C9D', 'https://%/?join=AB2C9D']) {
    assert.equal(parseInvite(value), '')
  }
  assert.equal(inviteLink(app, 'AB2'), '')
})
test('published and preview links target the public site with no credentials or extra parameters', () => {
  for (const origin of [app, app + '/?token=secret', 'https://preview.example/path', 'https://localhost.example',
    'https://localhost@preview.example', undefined, 'null', '']) {
    const link = inviteLink(origin, 'ab2-c9d')
    assert.equal(link, app + '/?join=' + code)
    assert.equal(parseInvite(link), code)
  }
})
test('local testing keeps the current relay host and port', () => {
  for (const origin of ['http://127.0.0.1:4173', 'http://localhost:3000', 'https://localhost', 'http://[::1]:5173']) {
    assert.equal(inviteLink(origin, code), origin + '/?join=' + code)
  }
})
