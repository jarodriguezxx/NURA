const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')

const WEB = process.env.NURA_WEB_URL
const API = process.env.NURA_API_URL
const EMAIL = process.env.NURA_TEST_EMAIL
const PASSWORD = process.env.NURA_TEST_PASSWORD

async function run() {
  assert.ok(WEB && API && EMAIL && PASSWORD, 'Configura WEB, API y cuenta sintética')
  assert.ok(process.env.DB_NAME?.startsWith('nura_auth_test_'), 'La prueba solo usa una base aislada')

  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))

    await page.goto(WEB + '/iniciar-sesion')
    await page.getByLabel('Correo electrónico', { exact: true }).fill(EMAIL)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    const loginResponse = await Promise.all([
      page.waitForResponse(response => response.url() === API + '/login' && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click(),
    ]).then(([response]) => response)
    assert.equal(loginResponse.status(), 200, await loginResponse.text())
    await page.waitForURL('**/mi-espacio')

    const cookie = (await context.cookies()).find(item => item.name === 'nura_session')
    assert.ok(cookie, 'El servidor debe emitir la cookie de sesión')
    assert.equal(cookie.httpOnly, true)
    assert.equal(cookie.sameSite, 'Lax')
    const cookieSecondsLeft = cookie.expires - Math.floor(Date.now() / 1000)
    assert.ok(cookieSecondsLeft >= 295 && cookieSecondsLeft <= 301)

    await page.reload()
    await page.waitForURL('**/mi-espacio')
    await page.getByRole('navigation', { name: 'Menú principal', exact: true }).waitFor()
    assert.ok((await context.cookies()).some(item => item.name === 'nura_session'))

    const navigation = page.getByRole('navigation', { name: 'Menú principal', exact: true })
    await navigation.getByRole('button', { name: 'Diario', exact: true }).click()
    await page.waitForFunction(() => new URLSearchParams(location.search).get('seccion') === 'Diario')
    await page.reload()
    await navigation.getByRole('button', { name: 'Diario', exact: true }).waitFor()
    assert.equal(await navigation.getByRole('button', { name: 'Diario', exact: true }).getAttribute('aria-current'), 'page')
    await page.goBack()
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('seccion'))
    assert.equal(await navigation.getByRole('button', { name: 'Inicio', exact: true }).getAttribute('aria-current'), 'page')
    await page.goForward()
    await page.waitForFunction(() => new URLSearchParams(location.search).get('seccion') === 'Diario')
    assert.equal(await navigation.getByRole('button', { name: 'Diario', exact: true }).getAttribute('aria-current'), 'page')

    const activity = page.waitForResponse(response =>
      response.url() === API + '/session/activity' && response.request().method() === 'POST',
    )
    await page.mouse.move(400, 300)
    await activity

    await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
    await page.waitForURL('**/iniciar-sesion')
    assert.equal((await context.cookies()).some(item => item.name === 'nura_session'), false)
    await page.reload()
    await page.waitForURL('**/iniciar-sesion')
    assert.deepEqual(errors, [])
    await context.close()
    console.log('OK: sesión y sección del dashboard restauradas, navegación atrás/adelante, actividad y logout')
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
