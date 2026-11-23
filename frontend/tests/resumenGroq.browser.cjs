// Synthetic API fixtures only: never reads or modifies real patient records.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://127.0.0.1:4177'
async function run() {
  const browser = await chromium.launch({channel: 'msedge', headless: true})
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({viewport: {width, height: 900}})
      const page = await context.newPage()
      const errors = [], saved = [], requests = []
      page.on('pageerror', e => errors.push(e.message))
      let fail = false
      await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (!['8000','8001'].includes(url.port) && !url.pathname.startsWith('/backend/') && !url.pathname.startsWith('/agenda-api/')) return route.continue()
        const path = url.pathname.replace(/^\/backend|^\/agenda-api/, '')
        let data = {}, status = 200
        if (path === '/auth/google/config') data = {enabled: false}
        else if (path === '/login') data = {access_token: 'fake-token', expires_in: 3600}
        else if (path === '/perfil') data = {nombre: 'Profesional ficticia', correo: 'fixture@example.com', rol: 'Nutrióloga'}
        else if (path === '/pacientes') data = {pacientes: [{id: 999, id_expediente: 999, nombre: 'Paciente ficticia', correo: 'fixture@example.com'}], total: 1}
        else if (path === '/pacientes/999') data = {paciente: {nombre: 'Paciente ficticia', id_paciente: 999}, expediente: {id_expediente: 999, fecha_valoracion: '2026-11-22'}, mediciones: [], resumen_ia_activo: true, resumen_ia_proveedor: 'groq'}
        else if (path === '/pacientes/999/resumen-ia') {
          requests.push(route.request().postDataJSON())
          if (fail) {status = 429; data = {detail: 'Se alcanzo el limite de uso de la IA. Intenta mas tarde.'}}
          else data = {borrador: 'Resumen ficticio editable.', fuentes: {seguimientos: ['2026-11-22']}, limitado: false}
        } else if (path === '/pacientes/999/notas' && route.request().method() === 'POST') {
          saved.push(route.request().postDataJSON()); data = {id_nota: 999}
        } else if (path === '/api/v1/workshops') data = []
        else if (path === '/api/v1/actividades/calendario') data = {sesiones: []}
        else if (path.startsWith('/api/agenda/')) data = {citas: [], pagos: [], reagendas: [], contrapropuestas: [], franjas: [], especialistas: []}
        else data = {notas: [], consultas: [], pacientes: [], total: 0}
        await route.fulfill({status, contentType: 'application/json', body: JSON.stringify(data)})
      })
      await page.goto(WEB + '/iniciar-sesion')
      await page.locator('#login-correo').fill('fixture@example.com')
      await page.locator('#login-password').fill('fake-password')
      await page.locator('button[type=submit]').click()
      await page.getByRole('button', {name: 'Pacientes', exact: true}).first().click()
      await page.getByRole('button', {name: 'Ver expediente', exact: true}).click()
      await page.getByRole('button', {name: 'Resumen con IA', exact: true}).click()
      await page.getByLabel('Desde', {exact: true}).waitFor()
      assert.equal(await page.getByText(/los textos seleccionados se enviar/).count(), 0)
      await page.getByRole('button', {name: 'Generar resumen', exact: true}).click()
      const draft = page.getByLabel('Borrador editable', {exact: true})
      await draft.waitFor()
      assert.equal(saved.length, 0)
      assert.equal(requests.length, 1)
      assert.deepEqual(requests[0].fuentes, ['seguimientos'])
      await draft.fill('Resumen revisado por la profesional.')
      await page.getByRole('button', {name: 'Aprobar y guardar', exact: true}).click()
      await page.getByText('Resumen guardado en Notas.', {exact: true}).waitFor()
      assert.equal(saved.length, 1)
      assert.match(saved[0].texto, /Resumen revisado por la profesional/)
      assert.ok(saved[0].solicitud)
      fail = true
      await page.getByRole('button', {name: 'Generar resumen', exact: true}).click()
      await page.getByRole('alert').filter({hasText: 'limite de uso'}).waitFor()
      assert.equal(await page.getByRole('button', {name: 'Generar resumen', exact: true}).isEnabled(), true)
      assert.equal(saved.length, 1)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.deepEqual(errors, [])
      console.log('Resumen Groq '+width+'px: borrador, revision, guardado explicito y cuota OK.')
      await context.close()
    }
  } finally {await browser.close()}
}
run().catch(e => {console.error(e); process.exitCode = 1})
