// Recorrido opcional: solo fixture nura_auth_test_*, nunca la instalación local.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL
const API = process.env.NURA_API_URL
const PASSWORD = process.env.NURA_TEST_PASSWORD

async function run() {
  assert.ok(process.env.DB_NAME?.startsWith('nura_auth_test_'))
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const tabs = page.getByRole('navigation', { name: 'Secciones de Comunidad', exact: true })
    const forum = page.getByRole('region', { name: 'Foro', exact: true })
    const panel = page.getByRole('region', { name: 'Moderación del Foro', exact: true })
    const manager = page.getByRole('group', { name: 'Administrar etiquetas del Foro', exact: true })
    const form = manager.getByRole('form', { name: 'Guardar etiqueta', exact: true })
    const stamp = Date.now()
    const name = 'Etiqueta UI ' + stamp
    const renamed = 'Renombrada UI ' + stamp
    const text = 'Publicación con etiqueta dinámica ' + stamp

    async function login(email) {
      await page.goto(WEB + '/iniciar-sesion')
      await page.getByLabel('Correo electrónico', { exact: true }).fill(email)
      await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
      const reply = page.waitForResponse(r => r.url() === API + '/login' && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
      const session = await (await reply).json()
      await page.waitForURL('**/mi-espacio')
      await page.getByRole('navigation', { name: 'Menú principal', exact: true }).getByRole('button', { name: 'Comunidad', exact: true }).click()
      return { Authorization: 'Bearer ' + session.access_token }
    }
    async function logout() {
      await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
      await page.waitForURL('**/iniciar-sesion')
    }
    async function selectTag(value) {
      const reply = page.waitForResponse(r => r.url().startsWith(API + '/api/foro/publicaciones?') && r.request().method() === 'GET')
      await forum.getByLabel('Buscar publicaciones por etiqueta', { exact: true }).selectOption(value)
      const data = await (await reply).json()
      await forum.getByRole('article').filter({ hasText: text }).waitFor()
      return data
    }

    const nutri = await login(process.env.NURA_TEST_NUTRI_EMAIL)
    await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
    const states = panel.getByRole('navigation', { name: 'Estados de moderación', exact: true })
    assert.deepEqual((await states.getByRole('button').allTextContents()).slice(0, 2), ['Pendientes por aprobar', 'Otros'])
    await manager.locator('summary').click()
    await form.getByLabel('Nueva etiqueta', { exact: true }).fill(name)
    await form.getByRole('button', { name: 'Agregar etiqueta', exact: true }).click()
    await manager.getByRole('status').filter({ hasText: 'Etiqueta agregada.' }).waitFor()
    await logout()

    await login(process.env.NURA_TEST_PATIENT_EMAIL)
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    await forum.getByRole('button', { name: 'Escribir en el Foro', exact: true }).click()
    await forum.getByLabel('Etiqueta (opcional)', { exact: true }).selectOption(name)
    await forum.getByLabel('Tu palabra', { exact: true }).fill(text)
    const created = page.waitForResponse(r => r.url() === API + '/api/foro/publicaciones' && r.request().method() === 'POST')
    await forum.getByRole('button', { name: 'Compartir en el Foro', exact: true }).click()
    const post = await (await created).json()
    const url = `${API}/api/foro/moderacion/publicacion/${post.id}`
    assert.equal((await page.request.post(url, { headers: nutri, data: { accion: 'aprobar', version: 0 } })).status(), 200)
    await forum.getByRole('button', { name: 'Actualizar Foro', exact: true }).click()
    const filtered = await selectTag(name)
    assert.equal(filtered.publicaciones.length, 1)
    assert.equal(filtered.publicaciones[0].id, post.id)
    await logout()

    await login(process.env.NURA_TEST_NUTRI_EMAIL)
    await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
    await manager.locator('summary').click()
    await manager.getByRole('button', { name: `Renombrar etiqueta ${name}`, exact: true }).click()
    await form.getByLabel('Nuevo nombre de la etiqueta', { exact: true }).fill(renamed)
    await form.getByRole('button', { name: 'Guardar etiqueta', exact: true }).click()
    await manager.getByRole('status').filter({ hasText: 'Etiqueta actualizada.' }).waitFor()
    await manager.getByRole('button', { name: `Eliminar etiqueta ${renamed}`, exact: true }).click()
    await manager.getByRole('button', { name: 'Confirmar eliminación', exact: true }).click()
    await manager.getByRole('status').filter({ hasText: 'Etiqueta eliminada del selector' }).waitFor()
    await logout()

    await login(process.env.NURA_TEST_PATIENT_EMAIL)
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    const previous = await selectTag(renamed)
    assert.equal(previous.publicaciones[0].id, post.id)
    await forum.getByRole('button', { name: 'Escribir en el Foro', exact: true }).click()
    assert.equal(await forum.getByLabel('Etiqueta (opcional)', { exact: true }).locator('option').filter({ hasText: renamed }).count(), 0)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    assert.deepEqual(errors, [])
    console.log('PASS: dos bandejas, alta/renombre/eliminación de etiquetas por UI, selector dinámico, filtro exacto y conservación de publicaciones anteriores; móvil sin desbordamiento.')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
