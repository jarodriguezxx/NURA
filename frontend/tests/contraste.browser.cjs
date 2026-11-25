// Solo la API de prueba/PostgreSQL desechable; nunca escribir en la instalación local.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL
const API = process.env.NURA_API_URL
const PASSWORD = process.env.NURA_TEST_PASSWORD

async function checkContrast(locator) {
  const failures = await locator.evaluate(root => {
    const rgba = text => (text.match(/[\d.]+/g) || []).map(Number)
    const mix = (top, bottom) => {
      const alpha = top[3] ?? 1
      return top.slice(0, 3).map((value, i) => value * alpha + bottom[i] * (1 - alpha))
    }
    const luminance = color => color.slice(0, 3).map(value => value / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((total, value, i) => total + value * [0.2126, 0.7152, 0.0722][i], 0)
    const ratio = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
    const background = element => {
      const layers = []
      for (let current = element; current; current = current.parentElement) layers.push(rgba(getComputedStyle(current).backgroundColor))
      return layers.reverse().reduce((base, layer) => mix(layer, base), [255, 255, 255])
    }
    const failures = []
    for (const node of root.querySelectorAll('h2,h3,p,label,summary,button,a,select,input,textarea,time,strong,span')) {
      const box = node.getBoundingClientRect()
      const style = getComputedStyle(node)
      if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden' || node.disabled || node.closest('[aria-hidden="true"]')) continue
      if (!node.textContent.trim() && !node.value && node.tagName !== 'INPUT' && node.tagName !== 'TEXTAREA') continue
      const bg = background(node)
      const value = ratio(mix(rgba(style.color), bg), bg)
      if (value < 4.5) failures.push({ element: node.tagName, text: (node.value || node.textContent).trim().slice(0, 65), ratio: value.toFixed(2), color: style.color })
      if (node.matches('input,select,textarea') && ratio(rgba(style.borderTopColor), bg) < 3) failures.push({ element: node.tagName, border: style.borderTopColor })
    }
    return failures
  })
  assert.deepEqual(failures, [], 'Contraste de texto >=4.5:1 y borde de campo >=3:1')
}

async function run() {
  assert.ok(process.env.DB_NAME?.startsWith('nura_auth_test_'), 'Solo fixture desechable')
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error' && message.text().includes('same key')) errors.push(message.text()) })
    async function api(url, headers, data) {
      const reply = await page.request.post(API + url, { headers, data })
      assert.ok(reply.ok(), `${url}: ${reply.status()}`)
      return reply.json()
    }
    async function headers(email) {
      const session = await api('/login', {}, { correo: email, password: PASSWORD })
      return { Authorization: 'Bearer ' + session.access_token }
    }
    const patient = await headers(process.env.NURA_TEST_PATIENT_EMAIL)
    const nutri = await headers(process.env.NURA_TEST_NUTRI_EMAIL)
    async function decide(kind, id, action) {
      const url = `/api/foro/moderacion/${kind}/${id}`
      const content = await (await page.request.get(API + url, { headers: nutri })).json()
      return api(url, nutri, { accion: action, version: content.version, ...(action === 'quitar' ? { motivo: 'Motivo privado sintético de contraste.' } : {}) })
    }
    const visibleText = 'Publicación sintética visible para comprobar el contraste.'
    const rejectedText = 'Publicación sintética no aprobada para comprobar Otros.'
    const visible = await api('/api/foro/publicaciones', patient, { texto: visibleText })
    await decide('publicacion', visible.id, 'aprobar')
    await api('/api/foro/reportes/publicacion/' + visible.id, patient, { motivo: 'Otro', detalle: 'Detalle sintético del reporte para comprobar legibilidad.' })
    const rejected = await api('/api/foro/publicaciones', patient, { texto: rejectedText })
    await decide('publicacion', rejected.id, 'quitar')
    const commentText = 'Comentario sintético legible en el modo oscuro.'
    const comment = await api(`/api/foro/publicaciones/${visible.id}/comentarios`, patient, { texto: commentText })
    await decide('comentario', comment.id, 'aprobar')
    const removed = await api(`/api/foro/publicaciones/${visible.id}/comentarios`, patient, { texto: 'Comentario sintético no aprobado con contexto.' })
    await decide('comentario', removed.id, 'quitar')
    const tabs = page.getByRole('navigation', { name: 'Secciones de Comunidad', exact: true })
    const forum = page.getByRole('region', { name: 'Foro', exact: true })
    const panel = page.getByRole('region', { name: 'Moderación del Foro', exact: true })

    async function login(email, dark) {
      await page.goto(WEB + '/iniciar-sesion')
      await page.evaluate(value => localStorage.setItem('theme', value ? 'dark' : 'light'), dark)
      await page.reload() // ThemeProvider lee la preferencia al montar la aplicación.
      await page.getByLabel('Correo electrónico', { exact: true }).fill(email)
      await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
      await page.waitForURL('**/mi-espacio')
      await page.getByRole('navigation', { name: 'Menú principal', exact: true }).getByRole('button', { name: 'Comunidad', exact: true }).click()
    }
    async function screenshot(name, locator) {
      if (process.env.EVIDENCE_DIR) await locator.screenshot({ path: path.join(process.env.EVIDENCE_DIR, name + '.png'), animations: 'disabled' })
    }
    async function noBanner(region, title) {
      const heading = region.getByRole('heading', { name: title, exact: true })
      await heading.waitFor({ state: 'attached' })
      assert.ok((await heading.boundingBox()).height <= 1, 'Título accesible sin ocupar espacio')
      assert.equal(await region.locator('header').count(), 0)
    }

    for (const dark of [false, true]) {
      for (const role of ['nutri', 'patient']) {
        await page.setViewportSize({ width: 1440, height: 1000 })
        await login(process.env[role === 'nutri' ? 'NURA_TEST_NUTRI_EMAIL' : 'NURA_TEST_PATIENT_EMAIL'], dark)
        const facebook = page.getByRole('region', { name: 'Publicaciones de Facebook', exact: true })
        await facebook.getByRole('article').first().waitFor()
        await noBanner(facebook, 'Publicaciones de Facebook')
        await checkContrast(facebook)
        await checkContrast(tabs)
        if (dark) assert.equal(await tabs.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(41, 38, 46)')

        if (role === 'nutri') {
          await tabs.getByRole('button', { name: 'Moderación', exact: true }).click()
          await noBanner(panel, 'Moderación del Foro')
          const article = panel.getByRole('article').filter({ has: page.getByRole('heading', { name: new RegExp('^Publicación #' + visible.id + ' ·') }) })
          await article.waitFor()
          await article.getByRole('button', { name: 'Ver reportes (1)', exact: true }).click()
          await article.getByText('Detalle sintético del reporte para comprobar legibilidad.', { exact: true }).waitFor()
          await article.getByRole('combobox').selectOption('quitar')
          await article.getByLabel('Motivo de la decisión', { exact: true }).fill('Borrador sintético, sin guardar.')
          const manager = panel.getByRole('group', { name: 'Administrar etiquetas del Foro', exact: true })
          await manager.locator('summary').click()
          await manager.getByLabel('Nueva etiqueta', { exact: true }).fill('Borrador de contraste')
          await checkContrast(panel)
          await manager.locator('summary').click()
          await panel.getByRole('button', { name: 'Otros', exact: true }).click()
          const other = panel.getByRole('article').filter({ hasText: rejectedText })
          await other.getByText('No aprobado', { exact: true }).waitFor()
          for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
            await checkContrast(panel)
            await checkContrast(tabs)
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
            await other.getByRole('combobox').focus()
            assert.notEqual(await other.getByRole('combobox').evaluate(node => getComputedStyle(node).outlineStyle), 'none')
            await screenshot(`otros-${dark ? 'oscuro' : 'claro'}-${width}`, other)
          }
        }

        await tabs.getByRole('button', { name: 'Foro', exact: true }).click()
        const post = forum.getByRole('article').filter({ hasText: visibleText })
        await post.getByRole('button', { name: '1 comentarios', exact: true }).click()
        await forum.getByRole('listitem').filter({ hasText: commentText }).waitFor()
        const detail = forum.getByRole('article')
        await detail.getByText('Opciones de publicación', { exact: true }).click()
        await detail.getByRole('button', { name: 'Reportar publicación', exact: true }).click()
        const report = detail.getByRole('form', { name: 'Reportar contenido', exact: true })
        await report.getByLabel('Explicación (opcional)', { exact: true }).fill('Borrador de reporte sin guardar.')
        await page.route(`${API}/api/foro/reportes/publicacion/${visible.id}`, route => route.abort('failed'))
        await report.getByRole('button', { name: 'Enviar reporte', exact: true }).click()
        await report.getByRole('alert').waitFor()
        await page.unroute(`${API}/api/foro/reportes/publicacion/${visible.id}`)
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
          await checkContrast(forum)
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        }
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS: Comunidad claro/oscuro 1440/390px, Facebook sin banner en ambos roles, moderación sin banner, Pendientes/Otros/reportes/etiquetas/comentarios/formularios legibles, contraste medido, teclado y sin desbordamiento.')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
