import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const calls = []
let failure = null
globalThis.window = new EventTarget()
globalThis.__forumTestRequest = async (path, options) => {
  calls.push({ path, ...options })
  if (failure) throw failure
  return { id: 1, nombre: 'Etiqueta', activa: true }
}
const source = file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')
const moduleUrl = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64')
const forumUrl = moduleUrl((await source('services/foro.js')).replace("import { request } from './api.js'", 'const request = globalThis.__forumTestRequest'))
const forum = await import(forumUrl)
const moderation = await import(moduleUrl((await source('services/moderacion.js'))
  .replace("import { request } from './api.js'", 'const request = globalThis.__forumTestRequest')
  .replace("'./foro.js'", JSON.stringify(forumUrl))))

test('selector conserva la etiqueta y el cursor en peticiones autenticadas', async () => {
  calls.length = 0
  await forum.listForumPosts('token-ficticio', 25, 'Alimentación & bienestar')
  const url = new URL(calls[0].path, 'http://fixture.invalid')
  assert.equal(url.searchParams.get('etiqueta'), 'Alimentación & bienestar')
  assert.equal(url.searchParams.get('antes'), '25')
  assert.equal(calls[0].token, 'token-ficticio')
  await forum.listForumPosts('token-ficticio', null, '')
  assert.equal(calls[1].path, '/api/foro/publicaciones')
  await forum.listForumTags('token-ficticio')
  assert.equal(calls[2].path, '/api/foro/etiquetas')
})

test('bandejas y reportes agrupados usan filtros y paginación del servidor', async () => {
  calls.length = 0
  await moderation.listModerationQueue('token-ficticio', 'otros', 15)
  assert.equal(calls[0].path, '/api/foro/moderacion/bandeja?grupo=otros&antes=15')
  await moderation.listReports('token-ficticio', 12, 'comentario', 7)
  const url = new URL(calls[1].path, 'http://fixture.invalid')
  assert.equal(url.searchParams.get('tipo'), 'comentario')
  assert.equal(url.searchParams.get('contenido_id'), '7')
  assert.equal(url.searchParams.get('antes'), '12')
  assert.deepEqual(['Rechazado', 'Oculto', 'Retirado'].map(moderation.moderationStateLabel), ['No aprobado', 'No aprobado', 'No aprobado'])
})

test('administrar etiquetas manda únicamente nombre y nunca un rol del cliente', async () => {
  calls.length = 0
  await moderation.saveForumTag('token-ficticio', 'Bienestar')
  await moderation.saveForumTag('token-ficticio', 'Vida diaria', 3)
  await moderation.deleteForumTag('token-ficticio', 3)
  assert.deepEqual(calls.map(item => item.method), ['POST', 'PATCH', 'DELETE'])
  assert.deepEqual(JSON.parse(calls[0].body), { nombre: 'Bienestar' })
  assert.deepEqual(JSON.parse(calls[1].body), { nombre: 'Vida diaria' })
  assert.equal(calls[2].path, '/api/foro/moderacion/etiquetas/3')
  assert.equal(calls[2].token, 'token-ficticio')
})

test('decisiones notifican cambios solo tras guardarse, sin falsos éxitos', async () => {
  let events = 0
  const listener = () => events++
  window.addEventListener('nura:foro-changed', listener)
  try {
    await moderation.moderationDecision('token-ficticio', 'publicacion', 2, { accion: 'quitar', motivo: 'Motivo privado.', version: 0 })
    assert.equal(events, 1)
    failure = new Error('Fallo sintético')
    await assert.rejects(moderation.moderationDecision('token-ficticio', 'publicacion', 2, { accion: 'aprobar', version: 1 }), /Fallo sintético/)
    assert.equal(events, 1)
  } finally {
    failure = null
    window.removeEventListener('nura:foro-changed', listener)
  }
})

test('contrato de interfaz: dos listas, dos acciones y catálogo dinámico', async () => {
  const panel = await source('modules/profesional/gestion/Moderacion.jsx')
  const actions = await source('components/comunidad/ModerationActions.jsx')
  const ui = await source('components/comunidad/Foro.jsx')
  const manager = await source('components/comunidad/ForumTagsManager.jsx')
  assert.ok(panel.includes("['Pendientes por aprobar', 'Otros']"))
  assert.ok(panel.includes('key={`reports:${content.tipo}:${content.id}:${content.version}`}'))
  assert.ok(panel.includes('key={`decision:${content.tipo}:${content.id}:${content.version}`}'))
  assert.ok(!panel.includes("'Rechazados'"))
  assert.ok(!panel.includes("'Ocultos'"))
  assert.ok(actions.includes("[['aprobar', 'Aprobar'], ['quitar', 'Quitar']]"))
  assert.ok(!actions.includes("['ocultar',"))
  assert.ok(ui.includes('listForumTags(token)'))
  assert.ok(ui.includes('listForumPosts(token, cursor, filterTag)'))
  assert.ok(ui.includes('setCursor(null)'))
  assert.ok(ui.includes('[token, attempt, filterTag]'))
  assert.ok(ui.includes('Todas las etiquetas'))
  assert.ok(!ui.includes("const etiquetas = ["))
  assert.ok(manager.includes('Confirmar eliminación'))
  assert.ok(manager.includes('Renombrar'))
})
