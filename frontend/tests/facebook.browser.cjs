// Edge + playwright-core externo, facebook_postgres_test.py con fixture sin Meta.
// Todas las escrituras pertenecen exclusivamente a una base nura_auth_test_*.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://localhost:5173'
const API = process.env.NURA_API_URL || 'http://localhost:8000'
const EMAIL = process.env.NURA_TEST_PATIENT_EMAIL || 'demo@nura.com'
const PASSWORD = process.env.NURA_TEST_PASSWORD || 'demo123'

async function run() {
  assert.ok(process.env.DB_NAME?.startsWith('nura_auth_test_'), 'Solo bases desechables')
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    assert.equal((await page.request.get(API + '/perfil')).status(), 401)
    assert.equal((await page.request.get(API + '/api/facebook/posts')).status(), 401)
    assert.equal((await page.request.post(API + '/api/facebook/pins/123456_1')).status(), 401)

    async function login(email, password) {
      await page.goto(WEB + '/iniciar-sesion')
      assert.equal(await page.getByRole('button', { name: 'Acceso de administrador', exact: true }).count(), 0)
      await page.getByLabel('Correo electrónico', { exact: true }).fill(email)
      await page.getByLabel('Contraseña', { exact: true }).fill(password)
      const reply = page.waitForResponse(response => response.url() === API + '/login' && response.request().method() === 'POST')
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
      const response = await reply
      if (response.status() === 200) await page.waitForURL('**/mi-espacio')
      return response.json()
    }
    async function logout() {
      await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
      await page.waitForURL('**/iniciar-sesion')
    }
    async function screenshot(name) {
      if (process.env.EVIDENCE_DIR) {
        await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0) })
        await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, name), fullPage: !name.includes('mobile'), animations: 'disabled' })
      }
    }

    await login(EMAIL, 'incorrecta')
    await page.getByRole('alert').waitFor()
    const patient = await login(EMAIL, PASSWORD)
    assert.equal((await page.request.post(API + '/api/facebook/pins/123456_1', {
      headers: { Authorization: 'Bearer ' + patient.access_token },
    })).status(), 401)
    const nav = page.getByRole('navigation', { name: 'Menú principal', exact: true })
    let mode = 'loading'
    let release
    const ready = new Promise(resolve => { release = resolve })
    let calls = 0
    const makePost = number => ({ id: '123456_' + number, message: number === 1 ? 'Hola comunidad\n<script>window.facebookInjected = true</script>' : number === 2 ? null : 'Contenido de prueba ' + number,
      created_time: '2026-11-11T12:00:00Z', permalink_url: 'https://www.facebook.com/123456/posts/' + number,
      full_picture: number === 1 ? 'https://images.example.fbcdn.net/test.png' : null, pinned: number <= 2 })
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await page.route('https://images.example.fbcdn.net/**', route => route.fulfill({ contentType: 'image/png', body: image }))
    const feedPattern = API + '/api/facebook/posts**'
    await page.route(feedPattern, async route => {
      if (route.request().method() === 'OPTIONS') return route.continue()
      calls++
      assert.match(route.request().headers().authorization, /^Bearer /)
      const more = new URL(route.request().url()).searchParams.has('cursor')
      if (mode === 'loading') await ready
      if (mode === 'network') return route.abort('failed')
      const failed = mode === 'error' || (more && mode === 'more-error')
      return route.fulfill({ status: failed ? 502 : 200, contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': WEB },
        body: JSON.stringify(failed ? { detail: 'No se pudieron obtener las publicaciones de Facebook.' } :
          { posts: mode === 'empty' ? [] : Array.from({ length: 9 }, (_, i) => makePost(i + (more ? 10 : 1))),
            next_cursor: more || mode === 'empty' ? null : 'cursor-sintetico' }) })
    })
    await nav.getByRole('button', { name: 'Comunidad', exact: true }).click()
    const tabs = page.getByRole('navigation', { name: 'Secciones de Comunidad', exact: true })
    assert.deepEqual(await tabs.getByRole('button').allTextContents(), ['Facebook', 'Foro'])
    assert.equal(await tabs.getByRole('button', { name: 'Facebook', exact: true }).getAttribute('aria-pressed'), 'true')
    await page.getByRole('status').filter({ hasText: 'Cargando publicaciones de Facebook' }).waitFor()
    mode = 'success'
    release()
    const feed = page.getByRole('region', { name: 'Publicaciones de Facebook', exact: true })
    await feed.getByRole('article').nth(8).waitFor()
    assert.equal(await feed.getByRole('article').count(), 9)
    assert.equal(await feed.getByRole('heading', { name: 'Publicaciones de Facebook', exact: true }).evaluate(node => getComputedStyle(node).position), 'absolute')
    assert.equal(await page.evaluate(() => window.facebookInjected), undefined)
    assert.equal(await feed.getByRole('button', { name: /^Fijar publicación/ }).count(), 0)
    assert.equal(await feed.getByRole('img').getAttribute('referrerpolicy'), 'no-referrer')
    const link = feed.getByRole('link', { name: /Ver en Facebook/ }).first()
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    const grid = feed.locator('[aria-label="Publicaciones de NURA"]')
    assert.equal(await grid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3)
    await screenshot('comunidad-desktop.png')
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    assert.equal(await grid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 1)
    await screenshot('comunidad-mobile.png')
    await page.setViewportSize({ width: 1440, height: 1000 })

    mode = 'more-error'
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    assert.equal(await feed.getByRole('article').count(), 9)
    await feed.getByRole('button', { name: 'Siguiente', exact: true }).click()
    await feed.getByRole('alert').waitFor()
    assert.equal(await feed.getByRole('article').count(), 9)
    mode = 'success'
    await feed.getByRole('button', { name: 'Siguiente', exact: true }).click()
    await feed.getByText('Página 2', { exact: true }).waitFor()
    assert.equal(await feed.getByRole('article').count(), 9)
    assert.equal(await feed.getByRole('button', { name: 'Siguiente', exact: true }).isDisabled(), true)
    const fetched = calls
    await feed.getByRole('button', { name: 'Anterior', exact: true }).click()
    await feed.getByText('Página 1', { exact: true }).waitFor()
    assert.equal(await feed.getByRole('button', { name: 'Anterior', exact: true }).isDisabled(), true)
    await feed.getByRole('button', { name: 'Siguiente', exact: true }).click()
    await feed.getByText('Página 2', { exact: true }).waitFor()
    assert.equal(calls, fetched, 'Volver a una página ya vista no repite la consulta')

    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    await page.getByRole('button', { name: 'Escribir en el Foro', exact: true }).click()
    await page.getByLabel('Etiqueta (opcional)', { exact: true }).selectOption('Reflexión')
    await page.getByLabel('Tu palabra', { exact: true }).fill('Mi publicación privada de prueba sigue en NURA.')
    await page.getByRole('button', { name: 'Compartir en el Foro', exact: true }).click()
    await page.getByRole('status').filter({ hasText: 'Tu publicación se envió a revisión.' }).waitFor()
    assert.equal(await tabs.getByRole('button', { name: 'Testimonios', exact: true }).count(), 0)
    await tabs.getByRole('button', { name: 'Facebook', exact: true }).click()
    await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    await page.getByText('Mi publicación privada de prueba sigue en NURA.', { exact: true }).waitFor()
    for (const state of ['empty', 'error', 'network']) {
      mode = state
      await tabs.getByRole('button', { name: 'Facebook', exact: true }).click()
      if (state === 'empty') await page.getByText('No hay publicaciones de Facebook disponibles.', { exact: true }).waitFor()
      else await feed.getByRole('alert').waitFor()
      if (state === 'error') {
        mode = 'success'
        await feed.getByRole('button', { name: 'Reintentar', exact: true }).click()
        await feed.getByRole('article').nth(8).waitFor()
      }
      await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
    }
    await page.unroute(feedPattern)
    if (!process.env.NURA_TEST_ADMIN_EMAIL) {
      await tabs.getByRole('button', { name: 'Facebook', exact: true }).click()
      await feed.getByRole('alert').filter({ hasText: 'no están configuradas' }).waitFor()
    }
    assert.ok(calls >= 6)
    for (const section of ['Agenda', 'Actividades próximas', 'Mis actividades', 'Inicio']) {
      await nav.getByRole('button', { name: section, exact: true }).click()
      assert.equal(await nav.getByRole('button', { name: section, exact: true }).getAttribute('aria-current'), 'page')
    }
    await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Mi perfil', exact: true }).click()
    await logout()

    if (process.env.NURA_TEST_ADMIN_EMAIL) {
      const admin = await login(process.env.NURA_TEST_ADMIN_EMAIL, PASSWORD)
      await nav.getByRole('button', { name: 'Reseñas', exact: true }).click()
      await page.getByRole('heading', { name: 'Reseñas pendientes', exact: true }).waitFor()
      await page.getByText('No hay reseñas pendientes.', { exact: true }).waitFor()
      await nav.getByRole('button', { name: 'Comunidad', exact: true }).click()
      for (let i = 1; i <= 3; i++) {
        await feed.getByRole('button', { name: 'Fijar publicación 123456_' + i, exact: true }).click()
        await page.getByRole('heading', { name: 'Publicaciones fijadas · ' + i + '/3', exact: true }).waitFor()
        await feed.getByRole('button', { name: 'Desfijar publicación 123456_' + i, exact: true }).waitFor()
      }
      assert.equal(await feed.getByRole('button', { name: 'Fijar publicación 123456_4', exact: true }).isDisabled(), true)
      assert.equal((await page.request.post(API + '/api/facebook/pins/123456_4', {
        headers: { Authorization: 'Bearer ' + admin.access_token },
      })).status(), 409)
      await screenshot('comunidad-admin.png')
      await logout()
      await login(process.env.NURA_TEST_ADMIN_EMAIL, PASSWORD)
      await nav.getByRole('button', { name: 'Comunidad', exact: true }).click()
      await page.getByRole('heading', { name: 'Publicaciones fijadas · 3/3', exact: true }).waitFor()
      await page.route(feedPattern, route => route.request().method() === 'OPTIONS' ? route.continue() : route.fulfill({
        status: 502, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': WEB },
        body: JSON.stringify({ detail: 'Facebook no está disponible durante esta prueba.' }),
      }))
      await nav.getByRole('button', { name: 'Inicio', exact: true }).click()
      await nav.getByRole('button', { name: 'Comunidad', exact: true }).click()
      await feed.getByRole('alert').filter({ hasText: 'Facebook no está disponible' }).waitFor()
      await feed.getByRole('button', { name: 'Reintentar', exact: true }).click()
      await feed.getByRole('alert').filter({ hasText: 'Facebook no está disponible' }).waitFor()
      await page.getByRole('button', { name: 'Quitar fijada 123456_2', exact: true }).click()
      await page.getByRole('heading', { name: 'Publicaciones fijadas · 2/3', exact: true }).waitFor()
      await page.unroute(feedPattern)
      assert.equal((await page.request.post(API + '/api/facebook/pins/123456_99', {
        headers: { Authorization: 'Bearer ' + admin.access_token },
      })).status(), 200)
      await logout()
      await login(EMAIL, PASSWORD)
      await nav.getByRole('button', { name: 'Comunidad', exact: true }).click()
      await feed.getByRole('article').nth(8).waitFor()
      const urls = await feed.getByRole('article').getByRole('link').all()
      assert.equal(await urls[1].getAttribute('href'), 'https://www.facebook.com/123456/posts/99')
      assert.equal(await feed.getByRole('button', { name: /^Fijar publicación/ }).count(), 0)
      assert.equal(await feed.getByRole('article').count(), 9)
      await screenshot('comunidad-fijada-antigua.png')
      await logout()
    }
    const storage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    assert.equal(JSON.stringify(storage).includes('access_token'), false)
    assert.deepEqual(errors, [])
    console.log('PASS: Comunidad sin banner, 9/3 columnas, páginas/flechas/caché/reintento, móvil, Foro sin Testimonios, Actividades, permisos, login unificado/perfil/logout' +
      (process.env.NURA_TEST_ADMIN_EMAIL ? ', fijado real, límite de tres, persistencia y fijada antigua compartida.' : '.'))
  } finally { await browser.close() }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
