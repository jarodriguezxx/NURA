// Todas las APIs se interceptan. No se guardan citas, archivos ni cuentas reales.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://127.0.0.1:4179'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(WEB).hostname))
const zone = 'America/Mazatlan'
const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(Date.now() + 86400000))
const longDate = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(day + 'T12:00:00'))

async function fixture(browser, width, dark, professional, { empty = false, agendaError = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: zone })
  await context.addInitScript(d => localStorage.setItem('theme', d ? 'dark' : 'light'), dark)
  const page = await context.newPage(), errors = [], mutations = []
  page.on('pageerror', error => { errors.push(error.message); console.error('Error de interfaz:', error.stack) })
  const cita = (id, estado, hour) => ({ id_cita: id, id_especialista: 1, nombre_paciente: 'Paciente Sintética',
    estado, modalidad: 'presencial', inicio_utc: day + `T${hour}:00:00Z`, fin_utc: day + `T${hour + 1}:00:00Z`,
    inicio_local: day + `T${hour - 7}:00:00-07:00`, fin_local: day + `T${hour - 6}:00:00-07:00`,
    precio_centavos: 10000, estado_pago: estado === 'confirmada' ? 'confirmado' : 'pendiente',
    pago_vence: day + 'T16:00:00Z', solicitud_vence: day + 'T16:00:00Z', zona_horaria: zone })
  const citas = [cita(901, 'confirmada', 17), cita(902, 'pendiente_pago', 19)]
  if (professional) citas.push(cita(903, 'pendiente', 21))
  const sesiones = [{ id_actividad: 41, id_taller: 41, nombre: 'Taller sintético', tipo_programa: 'Taller', fecha: day, hora: '17:00:00', modalidad: 'En línea', enlace: 'https://meet.google.com/aaa-bbbb-ccc' }]
  const fichas = Array.from({ length: 9 }, (_, i) => ({ id_ficha: 51 + i, id_actividad: 41, id_taller: 41, nombre: 'Taller sintético', titulo: 'Práctica sintética ' + i, tipo: 'Actividad', fecha: day }))
  if (empty) { citas.length = 0; sesiones.length = 0; fichas.length = 0 }
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname.replace(/^\/(backend|agenda-api)(?=\/)/, '')
    if (url.origin === new URL(WEB).origin && !url.pathname.startsWith('/backend/') && !url.pathname.startsWith('/agenda-api/')) return route.continue()
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort()
    const headers = { 'Access-Control-Allow-Origin': WEB, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
    const reply = (json, status = 200) => route.fulfill({ status, json, headers })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (p.startsWith('/session/')) return reply({ access_token: 'fixture-panel', expires_in: 300 })
    if (req.method() !== 'GET') { mutations.push(req.method() + ' ' + p); return reply({ detail: 'Escritura no permitida en prueba' }, 500) }
    if (p === '/perfil') return reply({ nombre: 'Cuenta Sintética', correo: 'fixture@example.invalid', rol: professional ? 'Nutrióloga' : 'Paciente', metas: [], tiene_avatar: false })
    if (p === '/health') return reply({ status: 'ok' })
    if (p === '/auth/google/config') return reply({ enabled: false })
    if (p === '/api/agenda/especialistas') return reply({ especialistas: [{ id_especialista: 1, nombre: 'Especialista Sintética', especialidad: 'Nutrición', precio_centavos: 10000 }] })
    if (p === '/api/agenda/citas') return agendaError ? reply({ detail: 'Error sintético de agenda' }, 503) : reply({ citas })
    if (/^\/api\/agenda\/citas\/\d+\/pago$/.test(p)) return reply({ precio_centavos: 10000, estado_pago: 'pendiente', pago_vence: day + 'T16:00:00Z', transferencia: { banco: 'Banco sintético', titular: 'Titular sintético', clabe: '012345678901234567', referencia: 'PRUEBA' } })
    if (/^\/api\/agenda\/citas\/\d+$/.test(p)) return reply(citas.find(c => c.id_cita === Number(p.split('/').at(-1))))
    if (p === '/api/agenda/contrapropuestas') return reply({ contrapropuestas: [] })
    if (p === '/api/agenda/reagendas') return reply({ reagendas: empty ? [] : [{ id_reagenda: 19, id_cita_original: 901, id_especialista: 1, solicitante: professional ? 'paciente' : 'especialista', estado: 'pendiente', modalidad: 'presencial', inicio_utc: day + 'T21:00:00Z', fin_utc: day + 'T22:00:00Z', solicitud_vence: day + 'T16:00:00Z' }] })
    if (p === '/api/agenda/pagos') return reply({ pagos: [] })
    if (p.startsWith('/api/agenda/horarios')) return reply({ horarios: [] })
    if (p === '/api/agenda/franjas') return reply([])
    if (p === '/api/agenda/tarifa') return reply({ precio_centavos: 10000 })
    if (p === '/api/agenda/consultorio') return reply({ direccion: 'Consultorio sintético' })
    if (p === '/api/v1/actividades/calendario') return reply({ sesiones, fichas })
    if (p === '/api/v1/workshops') return reply([])
    if (p === '/diario' || p === '/especialista/diario') return reply({ entradas: [], total: 0 })
    if (p.includes('notificaciones')) return reply({ no_leidas: 0, notificaciones: [] })
    if (p.includes('moderacion/resumen')) return reply({ pendientes: 0 })
    return reply({})
  })
  return { context, page, errors, mutations }
}

async function select(page, calendar) {
  const cell = calendar.locator(`button[aria-label^="${longDate}"]`)
  await cell.waitFor()
  await cell.evaluate(e => e.scrollIntoView({ block: 'center' }))
  await page.evaluate(() => new Promise(requestAnimationFrame))
  // Playwright puede desplazar el botón antes de pulsarlo: medir al comenzar el gesto real.
  await cell.evaluate(element => element.addEventListener('pointerdown', () => { window.__panelScrollBefore = window.scrollY }, { once: true }))
  await cell.click()
  const before = await page.evaluate(() => window.__panelScrollBefore)
  return { cell, before }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const width of [320, 390, 767, 1440]) for (const dark of [false, true]) for (const professional of [false, true]) {
      const { context, page, errors, mutations } = await fixture(browser, width, dark, professional)
      for (const section of ['Inicio', professional ? 'Agenda y Citas' : 'Agenda']) {
        await page.goto(WEB + '/mi-espacio?seccion=' + encodeURIComponent(section))
        const calendar = page.getByRole('region', { name: section === 'Inicio' ? 'Tu calendario' : 'Calendario de citas y actividades', exact: true })
        await calendar.waitFor({ timeout: 10000 }).catch(async error => { console.error('Escenario',width,dark,professional,section,await page.locator('body').innerText()); throw error })
        const { cell, before } = await select(page, calendar)
        const sheet = page.locator('dialog.day-sheet[open]')
        if (width > 767) {
          assert.equal(await sheet.count(), 0)
          await page.getByRole('complementary', { name: section === 'Inicio' || professional ? 'Detalle del día seleccionado' : 'Agenda de la fecha seleccionada' }).waitFor()
          continue
        }
        await sheet.waitFor()
        assert.ok((await sheet.innerText()).includes('Taller sintético'))
        assert.equal(await page.evaluate(() => document.body.style.position), 'fixed')
        assert.equal(await page.evaluate(() => document.activeElement.closest('dialog')?.classList.contains('day-sheet')), true)
        const bounds = await sheet.boundingBox()
        assert.ok(bounds.y >= -1 && bounds.height <= 811 && Math.abs(bounds.y + bounds.height - 900) < 2)
        for (let i = 0; i < 15; i++) {
          await page.keyboard.press('Tab')
          assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('dialog.day-sheet'))), true)
        }
        if (section === 'Inicio') {
          const content = sheet.locator('.day-sheet-content')
          if (!professional) assert.ok(await content.evaluate(e => e.scrollHeight > e.clientHeight))
          await content.evaluate(e => { e.scrollTop = e.scrollHeight })
          await sheet.getByRole('button', { name: 'Volver al calendario', exact: true }).click()
        } else await sheet.getByRole('button', { name: 'Cerrar detalle del día', exact: true }).click()
        await sheet.waitFor({ state: 'detached' })
        // Cambiar el día puede acortar el contenido: el navegador limita el scroll al nuevo máximo.
        const maxScroll = await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - innerHeight))
        const after = await page.evaluate(() => window.scrollY)
        assert.ok(Math.abs(after - Math.min(before, maxScroll)) < 2, JSON.stringify({ width, dark, professional, section, before, after, maxScroll }))
        assert.equal(await cell.getAttribute('aria-pressed'), 'true')
        assert.equal(await cell.evaluate(e => e === document.activeElement), true)
        assert.notEqual(await page.evaluate(() => document.body.style.position), 'fixed')
        await cell.click(); await sheet.waitFor(); await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' })
        await cell.click(); await sheet.waitFor(); await page.mouse.click(4, 4); await sheet.waitFor({ state: 'detached' })
        if (section !== 'Inicio') {
          await cell.click(); await sheet.waitFor()
          if (!professional) await sheet.getByRole('button', { name: 'Ver pago', exact: true }).click()
          else await sheet.getByRole('button', { name: 'Ver detalles', exact: true }).first().click()
          await sheet.waitFor({ state: 'detached' })
          await page.locator('dialog.agenda-dialog[open]').waitFor()
          assert.equal(await page.locator('dialog[open]').count(), 1, 'el detalle de cita no queda apilado sobre el panel')
          await page.getByRole('button', { name: professional ? 'Cerrar detalles' : 'Cerrar ventana', exact: true }).click()
          await cell.click(); await sheet.waitFor()
          await sheet.getByRole('button', { name: professional ? /Solicitudes por responder/ : 'Revisar cambio' }).click()
          await sheet.waitFor({ state: 'detached' })
          const target = professional ? '#pending-tasks-title' : '#agenda-workflows-title'
          await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), target)

        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      }
      if (width === 390) {
        await page.goto(WEB + '/mi-espacio?seccion=Inicio')
        const calendar = page.getByRole('region', { name: 'Tu calendario', exact: true })
        await calendar.waitFor()
        const { cell } = await select(page, calendar)
        await page.locator('dialog.day-sheet[open]').waitFor()
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.locator('dialog.day-sheet').waitFor({ state: 'detached' })
        assert.notEqual(await page.evaluate(() => document.body.style.position), 'fixed')
        assert.equal(await cell.getAttribute('aria-pressed'), 'true')
        await page.getByRole('complementary', { name: 'Detalle del día seleccionado' }).waitFor()
      }
      assert.deepEqual(errors, [])
      assert.deepEqual(mutations, [])
      console.log('PASS panel', width, dark ? 'oscuro' : 'claro', professional ? 'profesional' : 'paciente', 'Inicio/Agenda')
      await context.close()
    }
    for (const agendaError of [false, true]) {
      const { context, page, errors, mutations } = await fixture(browser, 390, true, false, { empty: true, agendaError })
      await page.goto(WEB + '/mi-espacio?seccion=Inicio')
      const calendar = page.getByRole('region', { name: 'Tu calendario', exact: true })
      await calendar.waitFor()
      await select(page, calendar)
      const sheet = page.locator('dialog.day-sheet[open]')
      await sheet.waitFor()
      assert.match(await sheet.innerText(), agendaError ? /No pudimos actualizar tus citas/ : /No tienes citas, sesiones ni fechas/)
      await sheet.getByRole('button', { name: 'Cerrar detalle del día' }).click()
      await sheet.waitFor({ state: 'detached' })
      assert.deepEqual(errors, []); assert.deepEqual(mutations, [])
      await context.close()
      console.log('PASS panel día vacío', agendaError ? 'con error de carga' : 'sin eventos')
    }
  } finally { await browser.close() }
}
module.exports = { fixture, select, day }
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1 })
