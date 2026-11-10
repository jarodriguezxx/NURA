// Run with API in AUTH_MODE=demo, FACEBOOK_PAGE_ID=sin-configurar (no Meta calls),
// and the frontend pointing to it. The final scenario checks the real API's 503.
// Install playwright-core outside the repo; set PLAYWRIGHT_MODULE to its absolute path.
// Optional: NURA_WEB_URL, NURA_API_URL, EVIDENCE_DIR (existing external directory).
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')

const WEB = process.env.NURA_WEB_URL || 'http://localhost:5173'
const API = process.env.NURA_API_URL || 'http://localhost:8000'

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    assert.equal((await page.request.get(API + '/perfil')).status(), 401)
    assert.equal((await page.request.get(API + '/api/facebook/posts')).status(), 401)
    await page.goto(WEB + '/iniciar-sesion')
    await page.getByLabel('Correo electrónico', { exact: true }).fill('demo@nura.com')
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await page.getByRole('alert').waitFor()
    await page.getByLabel('Contraseña', { exact: true }).fill('demo123')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await page.waitForURL('**/mi-espacio')
    const nav = page.getByRole('navigation', { name: 'Menú principal', exact: true })
    await nav.getByRole('button', { name: 'Foros', exact: true }).click()
    await page.getByRole('button', { name: 'Escribir en el muro', exact: true }).click()
    await page.getByLabel('Etiqueta', { exact: true }).selectOption('Reflexión')
    await page.getByLabel('Tu palabra', { exact: true }).fill('Mi publicación privada de prueba sigue en NURA.')
    await page.getByRole('button', { name: 'Compartir en el muro', exact: true }).click()

    let mode = 'loading'
    let release
    const ready = new Promise(resolve => { release = resolve })
    let calls = 0
    const posts = [
      { id: '1', message: 'Hola comunidad\n<script>window.facebookInjected = true</script>', created_time: '2026-11-10T12:00:00Z', permalink_url: 'https://www.facebook.com/123/posts/1', full_picture: 'https://images.example.org/test.png' },
      { id: '2', message: null, created_time: null, permalink_url: null, full_picture: null },
    ]
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await page.route('https://images.example.org/**', route => route.fulfill({ contentType: 'image/png', body: image }))
    await page.route(API + '/api/facebook/posts', async route => {
      if (route.request().method() === 'OPTIONS') return route.continue()
      calls++
      assert.match(route.request().headers().authorization, /^Bearer /)
      assert.equal(route.request().method(), 'GET')
      if (mode === 'loading') await ready
      if (mode === 'network') return route.abort('failed')
      return route.fulfill({ status: mode === 'error' ? 502 : 200, contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': WEB },
        body: JSON.stringify(mode === 'error' ? { detail: 'No se pudieron obtener las publicaciones de Facebook.' } : mode === 'empty' ? [] : posts) })
    })
    const open = () => page.getByRole('button', { name: 'Publicaciones de Facebook', exact: true }).click()
    const back = () => page.getByRole('button', { name: 'Volver al muro', exact: true }).click()
    await open()
    await page.getByRole('status').filter({ hasText: 'Cargando publicaciones de Facebook' }).waitFor()
    release()
    await page.getByText('Nueva publicación de NURA.', { exact: true }).waitFor()
    const feed = page.getByRole('region', { name: 'Publicaciones de Facebook', exact: true })
    assert.equal(await feed.getByRole('article').count(), 2)
    assert.equal(await page.evaluate(() => window.facebookInjected), undefined)
    assert.equal(await feed.getByRole('img').getAttribute('referrerpolicy'), 'no-referrer')
    const link = feed.getByRole('link', { name: /Ver en Facebook/ })
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    if (process.env.EVIDENCE_DIR) await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, 'facebook-desktop.png'), fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    if (process.env.EVIDENCE_DIR) await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, 'facebook-mobile.png'), fullPage: true })
    await page.setViewportSize({ width: 1440, height: 1000 })
    await back()
    await page.getByText('Mi publicación privada de prueba sigue en NURA.', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Testimonios', exact: true }).click()
    await page.getByRole('heading', { name: 'Testimonios de la comunidad', exact: true }).waitFor()
    await back()
    mode = 'empty'
    await open()
    await page.getByText('No hay publicaciones de Facebook disponibles.', { exact: true }).waitFor()
    await back()
    mode = 'error'
    await open()
    await page.getByRole('alert').filter({ hasText: 'No se pudieron obtener' }).waitFor()
    mode = 'success'
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click()
    await page.getByText('Nueva publicación de NURA.', { exact: true }).waitFor()
    await back()
    mode = 'network'
    await open()
    await page.getByRole('alert').filter({ hasText: 'No se pudo conectar' }).waitFor()
    await back()
    await page.unroute(API + '/api/facebook/posts')
    await open()
    await page.getByRole('alert').filter({ hasText: 'no están configuradas' }).waitFor()
    assert.ok(calls >= 5)
    for (const section of ['Agenda', 'Mis actividades', 'Inicio']) {
      await nav.getByRole('button', { name: section, exact: true }).click()
      assert.equal(await nav.getByRole('button', { name: section, exact: true }).getAttribute('aria-current'), 'page')
    }
    await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Mi perfil', exact: true }).click()
    await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
    await page.waitForURL('**/iniciar-sesion')
    const storage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    assert.equal(JSON.stringify(storage).includes('access_token'), false)
    assert.deepEqual(errors, [])
    console.log('PASS: login/perfil/logout, Facebook carga/éxito/vacío/error/reintento/red/configuración, texto seguro, móvil y conservación del muro/testimonios/navegación.')
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
