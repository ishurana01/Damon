import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../src/api.js'

test('chat sends repository and session identity to backend', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:8000/chat')
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), {
      question: 'How does it work?', repository_id: 'repo1', session_id: 'session1', follow_up: true,
    })
    return new Response(JSON.stringify({ answer: 'Example', session_id: 'session1' }))
  })
  const answer = await api.chat({question:'How does it work?',repositoryId:'repo1',sessionId:'session1',followUp:true})
  assert.equal(answer.session_id,'session1')
})

test('file paths are encoded in a query parameter', async t => {
  t.mock.method(globalThis,'fetch', async url => {
    const parsed = new URL(url)
    assert.equal(parsed.pathname,'/repositories/repo1/file')
    assert.equal(parsed.searchParams.get('path'),'app/my file.py')
    return new Response(JSON.stringify({content:'print(1)'}))
  })
  assert.equal((await api.file('repo1','app/my file.py')).content,'print(1)')
})

test('index submits the GitHub URL as JSON', async t => {
  t.mock.method(globalThis,'fetch', async (url,options) => {
    assert.ok(url.endsWith('/repositories/index'))
    assert.deepEqual(JSON.parse(options.body),{repository_url:'https://github.com/user/repo'})
    return new Response(JSON.stringify({repository_id:'repo1'}))
  })
  assert.equal((await api.index('https://github.com/user/repo')).repository_id,'repo1')
})

test('backend error details are visible to users', async t => {
  t.mock.method(globalThis,'fetch', async () => new Response(JSON.stringify({detail:'Repository not found.'}),{status:404}))
  await assert.rejects(api.stats('missing'), /Repository not found/)
})

test('network failures receive a useful message', async t => {
  t.mock.method(globalThis,'fetch',async () => { throw new TypeError('Failed to fetch') })
  await assert.rejects(api.health(), /Cannot reach Damon API/)
})
