// Solo fixture PostgreSQL desechable. No modifica cuentas/datos del proyecto local.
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
    const account = page.getByRole('button', { name: 'Menú de cuenta', exact: true })
    const dark = () => page.evaluate(() => document.documentElement.classList.contains('dark'))
    async function opaque(locator, isDark) {
      await locator.waitFor()
      const styles = await locator.evaluate(node => {
        const style = getComputedStyle(node)
        return { background: style.backgroundColor, backdrop: style.backdropFilter }
      })
      assert.equal(styles.background, isDark ? 'rgb(42, 35, 48)' : 'rgb(255, 255, 255)')
      assert.equal(styles.backdrop, 'none')
    }
    async function login(email, expectedDark) {
      await page.goto(WEB + '/iniciar-sesion')
      assert.equal(await dark(), false, 'El acceso siempre debe ser claro')
      await page.getByLabel('Correo electrónico', { exact: true }).fill(email)
      await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
      await page.waitForURL('**/mi-espacio')
      await page.waitForFunction(expected => document.documentElement.classList.contains('dark') === expected, expectedDark)
      assert.equal(await account.getAttribute('aria-expanded'), 'false')
      assert.equal(await dark(), expectedDark, 'El tema se aplica antes de abrir el menú')
    }
    async function logout() {
      await account.click()
      await page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true }).click()
      await page.waitForURL('**/iniciar-sesion')
      assert.equal(await dark(), false)
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light')
    }
    async function menu(expectedDark) {
      await account.click()
      await opaque(page.getByRole('menu', { exact: true }), expectedDark)
      assert.equal(await dark(), expectedDark, 'Abrir el menú no cambia el tema')
      assert.equal(await page.getByRole('button', { name: 'Modo oscuro', exact: true }).getAttribute('aria-pressed'), String(expectedDark))
      await page.keyboard.press('Escape')
      assert.equal(await dark(), expectedDark)
    }
    async function notices(expectedDark) {
      await page.getByRole('button', { name: 'Notificaciones', exact: true }).click()
      await opaque(page.getByRole('region', { name: 'Notificaciones del Foro', exact: true }), expectedDark)
      await page.keyboard.press('Escape')
      assert.equal(await dark(), expectedDark)
    }

    await page.goto(WEB + '/iniciar-sesion')
    await page.evaluate(() => localStorage.setItem('theme', 'dark'))
    for (const route of ['/', '/registro', '/iniciar-sesion']) {
      await page.goto(WEB + route)
      assert.equal(await dark(), false)
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light')
      assert.equal(await page.evaluate(() => localStorage.getItem('theme')), 'dark', 'No borrar la preferencia al mostrar una ruta pública')
    }
    await login(process.env.NURA_TEST_PATIENT_EMAIL, true)
    await menu(true)
    await notices(true)
    await page.getByRole('navigation', { name: 'Menú principal', exact: true }).getByRole('button', { name: 'Comunidad', exact: true }).click()
    await page.getByRole('navigation', { name: 'Secciones de Comunidad', exact: true }).getByRole('button', { name: 'Foro', exact: true }).click()
    const heading = page.getByRole('region', { name: 'Foro', exact: true }).locator('header')
    assert.equal((await heading.textContent()).trim(), 'Foro')
    assert.ok((await heading.boundingBox()).height < 90, 'Encabezado compacto, sin banner explicativo')
    await logout()

    await login(process.env.NURA_TEST_NUTRI_EMAIL, true)
    await menu(true)
    await notices(true)
    await account.click()
    await page.getByRole('button', { name: 'Modo oscuro', exact: true }).click()
    assert.equal(await dark(), false)
    await page.keyboard.press('Escape')
    await menu(false)
    await notices(false)
    await logout()

    await login('psico@nura-demo.com', false)
    await menu(false)
    await account.click()
    await page.getByRole('button', { name: 'Modo oscuro', exact: true }).click()
    assert.equal(await dark(), true)
    await page.keyboard.press('Escape')
    await logout()
    await login(process.env.NURA_TEST_ADMIN_EMAIL, true)
    await menu(true)
    await logout()

    await page.setViewportSize({ width: 390, height: 844 })
    await login(process.env.NURA_TEST_PATIENT_EMAIL, true)
    await menu(true)
    await notices(true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await logout()
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
    assert.equal(storage.includes('access_token'), false)
    assert.equal((await page.request.get(API + '/perfil')).status(), 401)
    assert.deepEqual(errors, [])

    const isolated = await browser.newContext()
    const blocked = await isolated.newPage()
    const blockedErrors = []
    blocked.on('pageerror', error => blockedErrors.push(error.message))
    await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage blocked', 'SecurityError') } }))
    await blocked.goto(WEB + '/iniciar-sesion')
    await blocked.getByLabel('Correo electrónico', { exact: true }).fill(process.env.NURA_TEST_PATIENT_EMAIL)
    await blocked.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await blocked.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await blocked.waitForURL('**/mi-espacio')
    await blocked.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
    await blocked.getByRole('button', { name: 'Modo oscuro', exact: true }).click()
    assert.equal(await blocked.evaluate(() => document.documentElement.classList.contains('dark')), true)
    assert.deepEqual(blockedErrors, [])
    await isolated.close()
    console.log('PASS: Foro compacto, popovers opacos claro/oscuro/móvil, tema inmediato en cuatro roles, cambio de cuentas sin salto, público claro, logout/perfil protegido y almacenamiento bloqueado.')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
