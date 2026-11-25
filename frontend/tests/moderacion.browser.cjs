// API real sobre base nura_auth_test_* creada por facebook_postgres_test.py.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL
const API = process.env.NURA_API_URL
const PASSWORD = process.env.NURA_TEST_PASSWORD

async function run() {
  assert.ok(process.env.DB_NAME?.startsWith('nura_auth_test_'), 'Solo bases desechables')
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('same key')) errors.push(message.text())
    })
    const tabs = page.getByRole('navigation', { name: 'Secciones de Comunidad', exact: true })
    const forum = page.getByRole('region', { name: 'Foro', exact: true })
    const panel = page.getByRole('region', { name: 'Moderación del Foro', exact: true })
    const text = 'Publicación sintética para probar moderación.'
    const comment = 'Comentario sintético para reportar.'
    async function login(email) {
      await page.goto(WEB + '/iniciar-sesion')
      await page.getByLabel('Correo electrónico', { exact: true }).fill(email)
      await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
      const reply = page.waitForResponse(response => response.url() === API + '/login' && response.request().method() === 'POST')
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
      const session = await (await reply).json()
      await page.waitForURL('**/mi-espacio')
      await page.getByRole('navigation', { name: 'Menú principal', exact: true }).getByRole('button', { name: 'Comunidad', exact: true }).click()
      return session.access_token
    }
    async function logout() {
      await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
      await page.waitForURL('**/iniciar-sesion')
    }
    async function report(container, type) {
      await container.getByText('Opciones de ' + type, { exact: true }).click()
      await container.getByRole('button', { name: 'Reportar ' + type, exact: true }).click()
      const form = container.getByRole('form', { name: 'Reportar contenido', exact: true })
      await form.getByLabel('Motivo del reporte', { exact: true }).selectOption('Datos personales')
      await form.getByRole('button', { name: 'Enviar reporte', exact: true }).click()
      await container.getByRole('status').filter({ hasText: 'Reporte enviado para revisión.' }).waitFor()
    }
    async function decide(container, action) {
      const form = container.getByRole('form', { name: 'Decidir moderación', exact: true })
      await form.locator('select').selectOption(action)
      if (action === 'aprobar' || action === 'restaurar') {
        assert.equal(await form.getByLabel('Motivo de la decisión', { exact: true }).count(), 0)
      } else await form.getByLabel('Motivo de la decisión', { exact: true }).fill('Motivo sintético de revisión.')
      await form.getByRole('button', { name: 'Guardar decisión', exact: true }).click()
    }
    const session = await (await page.request.post(API + '/login', { data: { correo: process.env.NURA_TEST_NUTRI_EMAIL, password: PASSWORD } })).json()
    const nutriHeaders = { Authorization: 'Bearer ' + session.access_token }
    async function approve(kind, id) {
      const url = `${API}/api/foro/moderacion/${kind}/${id}`
      const content = await (await page.request.get(url, { headers: nutriHeaders })).json()
      assert.equal((await page.request.post(url, { headers: nutriHeaders, data: { accion: 'aprobar', motivo: 'Aprobación de prueba.', version: content.version } })).status(), 200)
    }
    const patient = await login(process.env.NURA_TEST_PATIENT_EMAIL)
    assert.deepEqual(await tabs.getByRole('button').allTextContents(), ['Facebook', 'Foro'])
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    await forum.getByRole('button', { name: 'Escribir en el Foro', exact: true }).click()
    await page.getByLabel('Etiqueta (opcional)', { exact: true }).selectOption('Reflexión')
    await page.getByLabel('Tu palabra', { exact: true }).fill(text)
    const created = page.waitForResponse(response => response.url() === API + '/api/foro/publicaciones' && response.request().method() === 'POST')
    await forum.getByRole('button', { name: 'Compartir en el Foro', exact: true }).click()
    const postId = (await (await created).json()).id
    await approve('publicacion', postId)
    await forum.getByRole('button', { name: 'Actualizar Foro', exact: true }).click()
    let article = forum.getByRole('article').filter({ hasText: text })
    await article.getByRole('button', { name: '0 comentarios', exact: true }).click()
    await page.getByLabel('Escribe tu comentario', { exact: true }).fill(comment)
    const commented = page.waitForResponse(response => response.url() === `${API}/api/foro/publicaciones/${postId}/comentarios` && response.request().method() === 'POST')
    await forum.getByRole('button', { name: 'Enviar comentario', exact: true }).click()
    const commentId = (await (await commented).json()).id
    await approve('comentario', commentId)
    await forum.getByRole('button', { name: 'Volver al Foro', exact: true }).click()
    await forum.getByRole('button', { name: 'Actualizar Foro', exact: true }).click()
    await forum.getByRole('article').filter({ hasText: text }).getByRole('button', { name: '1 comentarios', exact: true }).click()
    const commentItem = forum.getByRole('listitem').filter({ hasText: comment })
    await commentItem.waitFor()
    await report(commentItem, 'comentario')
    assert.equal(await forum.getByRole('button', { name: 'Moderar comentario', exact: true }).count(), 0)
    assert.equal((await page.request.get(API + '/api/foro/moderacion/reportes', { headers: { Authorization: 'Bearer ' + patient } })).status(), 403)
    await logout()
    await login(process.env.NURA_TEST_NUTRI_EMAIL)
    assert.deepEqual(await tabs.getByRole('button').allTextContents(), ['Facebook', 'Foro', 'Moderación'])
    await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
    await panel.getByRole('button', { name: 'Pendientes por aprobar', exact: true }).click()
    article = panel.getByRole('article').filter({ hasText: comment })
    await article.waitFor()
    await article.getByText(text, { exact: true }).waitFor()
    const form = article.getByRole('form', { name: 'Decidir moderación', exact: true })
    await form.locator('select').selectOption('quitar')
    await form.getByLabel('Motivo de la decisión', { exact: true }).fill('Motivo que se conserva ante fallo de red.')
    const decisionPattern = API + '/api/foro/moderacion/comentario/*'
    await page.route(decisionPattern, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue())
    await form.getByRole('button', { name: 'Guardar decisión', exact: true }).click()
    await form.getByRole('alert').waitFor()
    assert.equal(await form.getByLabel('Motivo de la decisión', { exact: true }).inputValue(), 'Motivo que se conserva ante fallo de red.')
    await page.unroute(decisionPattern)
    await form.getByRole('button', { name: 'Guardar decisión', exact: true }).click()
    await article.waitFor({ state: 'detached' })
    const resolvedComment = await page.request.get(`${API}/api/foro/moderacion/reportes?tipo=comentario&contenido_id=${commentId}`, { headers: nutriHeaders })
    assert.deepEqual((await resolvedComment.json()).reportes, [])
    await panel.getByRole('button', { name: 'Otros', exact: true }).click()
    await panel.getByRole('article').filter({ hasText: comment }).waitFor()
    await logout()
    await login(process.env.NURA_TEST_PATIENT_EMAIL)
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    article = forum.getByRole('article').filter({ hasText: text })
    await article.getByRole('button', { name: '0 comentarios', exact: true }).click()
    await forum.getByText('Aún no hay comentarios.', { exact: true }).waitFor()
    assert.equal(await forum.getByText(comment, { exact: true }).count(), 0)
    await report(forum.getByRole('article'), 'publicación')
    await logout()
    await login(process.env.NURA_TEST_NUTRI_EMAIL)
    await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
    await panel.getByRole('button', { name: 'Pendientes por aprobar', exact: true }).click()
    await decide(panel.getByRole('article').filter({ hasText: text }), 'quitar')
    await panel.getByRole('article').filter({ has: page.getByRole('heading', { name: new RegExp('^Publicación #' + postId) }) }).waitFor({ state: 'detached' })
    const resolvedPost = await page.request.get(`${API}/api/foro/moderacion/reportes?tipo=publicacion&contenido_id=${postId}`, { headers: nutriHeaders })
    assert.deepEqual((await resolvedPost.json()).reportes, [])
    const privateRead = await page.request.get(`${API}/api/foro/publicaciones/${postId}/comentarios`, { headers: { Authorization: 'Bearer ' + patient } })
    assert.equal(privateRead.status(), 404)
    await panel.getByRole('button', { name: 'Otros', exact: true }).click()
    const parent = panel.getByRole('article').filter({ has: page.getByRole('heading', { name: new RegExp('^Publicación #' + postId) }) })
    await decide(parent, 'aprobar')
    await parent.waitFor({ state: 'detached' })
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    article = forum.getByRole('article').filter({ hasText: text })
    await article.getByRole('button', { name: '0 comentarios', exact: true }).waitFor()
    // Acción directa sin reportes; no hay edición de texto ajeno.
    await article.getByRole('button', { name: 'Moderar publicación', exact: true }).click()
    await decide(article, 'quitar')
    await article.waitFor({ state: 'detached' })
    await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
    await panel.getByRole('button', { name: 'Otros', exact: true }).click()
    await panel.getByRole('article').filter({ has: page.getByRole('heading', { name: new RegExp('^Publicación #' + postId) }) }).waitFor()
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await logout()
    assert.deepEqual(errors, [])
    console.log('PASS: sin Testimonios, reportar comentario/publicacion, error sin falso guardado, dos bandejas, aprobar/quitar, contexto real, acceso indirecto bloqueado y movil.')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
