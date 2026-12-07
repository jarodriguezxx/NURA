// Datos sinteticos y autenticacion simulada. No modifica APIs ni cuentas reales.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://127.0.0.1:5173'

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  let rejected = true
  const decisions = []
  const original = { id_cita: 71, id_paciente: 83, id_especialista: 2, estado: 'confirmada', modalidad: 'presencial', estado_pago: 'confirmado', precio_centavos: 29000, comprobante_version: 1, nombre_paciente: 'Paciente de prueba', inicio_utc: '2099-01-10T17:00:00Z', fin_utc: '2099-01-10T18:00:00Z', inicio_local: '2099-01-10T10:00:00-07:00', fin_local: '2099-01-10T11:00:00-07:00', zona_horaria: 'America/Mazatlan', ubicacion: 'Consultorio de prueba', direccion: 'Direccion de prueba' }
  const change = { id_reagenda: 91, id_cita_original: 71, id_cita_propuesta: 72, id_especialista: 2, solicitante: 'especialista', estado: 'pendiente', modalidad: 'presencial', inicio_utc: '2099-01-11T17:00:00Z', fin_utc: '2099-01-11T18:00:00Z', solicitud_vence: '2099-01-09T17:00:00Z', creada_en: '2099-01-01T17:00:00Z', estado_cita_original: 'confirmada', pago_cita_original: 'confirmado', inicio_cita_original: original.inicio_utc, fin_cita_original: original.fin_utc }
  try {
    for (const width of [390, 1440]) {
      const role = 'Nutrióloga'
      const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'America/Mazatlan' })
      const page = await context.newPage()
      await page.clock.install({ time: new Date('2099-01-09T18:00:00Z') })
      page.setDefaultTimeout(15000)
      const errors = []
      page.on('pageerror', e => errors.push(e.name))
      await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        const api = ['8000','8001'].includes(url.port) || url.pathname.startsWith('/backend/') || url.pathname.startsWith('/agenda-api/')
        if (!api) return route.continue()
        const path = url.pathname.replace(/^\/backend|^\/agenda-api/, '')
        let data = {}
        if (path === '/login') data = { access_token: 'fixture-sin-token-real', expires_in: 3600 }
        else if (path === '/perfil') data = { nombre: 'Cuenta de prueba', correo: 'prueba@example.com', rol: role }
        else if (path === '/health') data = { status: 'ok' }
        else if (path === '/auth/google/config') data = { enabled: false }
        else if (path === '/api/agenda/citas') data = { citas: [original] }
        else if (path === '/api/agenda/citas/71') data = original
        else if (path === '/api/agenda/citas/71/pago') data = { ...original, importe_centavos: 29000 }
        else if (path === '/api/agenda/reagendas') data = { reagendas: [{ ...change, estado: rejected ? 'rechazada' : 'pendiente' }] }
        else if (path === '/api/agenda/reagendas/91/rechazar' && route.request().method() === 'POST') {
          rejected = true
          decisions.push(path)
          data = { id_reagenda: 91, id_cita_original: 71, id_cita_propuesta: 72, estado: 'rechazada' }
        } else if (path === '/api/agenda/contrapropuestas') data = { contrapropuestas: [] }
        else if (path === '/api/agenda/especialistas') data = { especialistas: [{ id_especialista: 2, nombre: 'Especialista de prueba', especialidad: 'Nutrición', precio_centavos: 29000 }] }
        else if (path === '/api/agenda/pagos') data = { pagos: [] }
        else if (path === '/api/agenda/franjas') data = []
        else if (path === '/api/agenda/tarifa') data = { precio_centavos: 29000 }
        else if (path === '/api/agenda/consultorio') data = { direccion: 'Direccion de prueba', ubicacion: 'Consultorio de prueba' }
        else if (path === '/api/v1/workshops') data = []
        else if (path === '/api/v1/actividades/calendario') data = { sesiones: [] }
        else if (path === '/diario') data = { entradas: [], entries: [], total: 0 }
        else data = { horarios: [], franjas: [] }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
      })
      await page.goto(WEB + '/iniciar-sesion')
      await page.locator('#login-correo').fill('prueba@example.com')
      await page.locator('#login-password').fill('clave-solo-fixture')
      await page.locator('button[type=submit]').click()
      await page.getByRole('button', { name: role === 'Paciente' ? 'Agenda' : 'Agenda y Citas', exact: true }).first().click()
      await page.getByRole('button', { name: /10 de enero/ }).first().click()
      await page.getByRole('button', { name: 'Ver detalles', exact: true }).first().click()
      const dialog = page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: 'Detalles de la cita', exact: true }) })
      await dialog.waitFor()
      assert.match(await dialog.innerText(), /10 de enero/)
      assert.match(await dialog.innerText(), /10:00/)
      await dialog.getByRole('button', { name: 'Proponer nuevo horario', exact: true }).click()
      await dialog.getByRole('heading', { name: 'Proponer otro horario', exact: true }).waitFor()
      await dialog.locator('input[type=date]').waitFor()
      await dialog.getByRole('button', { name: 'Cerrar detalles', exact: true }).click()
      assert.equal(await page.getByRole('heading', { name: 'Agenda y Citas', exact: true }).count(), 1)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.deepEqual(errors, [])
      console.log('PASS ' + width + 'px: Ver detalles, fecha/hora, proponer horario y cerrar sin pantalla blanca.')
      await context.close()
    }
    assert.deepEqual(decisions, [])
  } finally { await browser.close() }
}
run().catch(error => { console.error(error.name + ': ' + error.message.slice(0, 500)); process.exitCode = 1 })
