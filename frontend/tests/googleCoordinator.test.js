import test from 'node:test'
import assert from 'node:assert/strict'
import { createGoogleCoordinator } from '../src/modules/autenticacion/googleCoordinator.js'

function setup() {
  let clock = 0
  let initializations = 0
  let requests = 0
  let config
  let button
  const manager = createGoogleCoordinator(async () => {
    requests++
    return { config: { enabled: true, client_id: 'test' }, challenge: { nonce: 'single-use', expires_in: 300 },
      google: { initialize(value) { initializations++; config = value }, renderButton(node, options) { button = options } } }
  }, () => clock)
  return { manager, container: { replaceChildren() {} },
    counts: () => ({ initializations, requests }), advance: value => { clock = value },
    click: () => button.click_listener(), credential: () => config.callback({ credential: 'signed-token' }) }
}

test('concurrent mounts, retries and navigation initialize GIS only once', async () => {
  const s = setup()
  const [old, current] = await Promise.all([s.manager.attach(s.container, () => {}, {}), s.manager.attach(s.container, () => {}, {})])
  old.detach()
  current.detach()
  await s.manager.attach(s.container, () => {}, {})
  assert.deepEqual(s.counts(), { initializations: 1, requests: 1 })
})

test('late popup response after navigation is ignored; current button dispatches once', async () => {
  const s = setup()
  let previous = 0
  let latest = 0
  const binding = await s.manager.attach(s.container, () => previous++, {})
  s.click()
  binding.detach()
  await s.manager.attach(s.container, () => latest++, {})
  s.credential()
  assert.equal(previous + latest, 0)
  s.click()
  s.credential()
  s.credential()
  assert.equal(latest, 1)
})

test('consumed challenge cannot be reused or silently initialized again', async () => {
  const s = setup()
  await s.manager.attach(s.container, () => {}, {})
  s.manager.consume()
  assert.equal((await s.manager.attach(s.container, () => {}, {})).refresh, true)
  assert.equal(s.counts().initializations, 1)
})

test('expired challenge requires refresh and ignores late credentials', async () => {
  const s = setup()
  let calls = 0
  await s.manager.attach(s.container, () => calls++, {})
  s.click()
  s.advance(300000)
  s.credential()
  assert.equal(calls, 0)
  assert.equal((await s.manager.attach(s.container, () => {}, {})).refresh, true)
  assert.equal(s.counts().initializations, 1)
})

test('network preparation failure can retry without a duplicate initialization', async () => {
  let attempts = 0
  const manager = createGoogleCoordinator(async () => { if (++attempts === 1) throw Error('offline'); return { config: { enabled: false } } })
  await assert.rejects(manager.attach({}, () => {}, {}), /offline/)
  assert.equal((await manager.attach({}, () => {}, {})).unavailable, true)
})
