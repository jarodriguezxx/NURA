// Verificación del calendario del Inicio en navegador real (Edge/Playwright).
// Ejecutar con los servicios locales arriba: Vite 5173, API 8000 y agenda 8001.
//   node tests/calendarioInicio.browser.cjs
// NURA_MOCK_AUTH=1 permite login sintetico; de otro modo usa la cuenta configurada.
// Agenda, sesiones y diario simulados; agenda, sesiones y diario simulados en
// red para no depender de datos clínicos ni escribir nada en las APIs.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

const WEB = process.env.NURA_WEB_URL || 'http://localhost:5173'
const API = process.env.NURA_API_URL || 'http://localhost:8000'
const AGENDA = process.env.NURA_AGENDA_URL || 'http://localhost:8001'
const EMAIL = process.env.NURA_TEST_EMAIL || 'demo@nura.com'
const PASSWORD = process.env.NURA_TEST_PASSWORD || 'demo123'

const json = data => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const keyOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const localStamp = (date, time) => `${keyOf(date)}T${time}`

function syntheticData() {
  const hoy = new Date()
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  const pasado = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 2)
  return {
    hoy: keyOf(hoy),
    manana: keyOf(manana),
    pasado: keyOf(pasado),
    especialistas: {
      especialistas: [
        { id_especialista: 3, nombre: 'Andrea Ruiz', especialidad: 'Nutrición', precio_centavos: 50000 },
        { id_especialista: 4, nombre: 'Valeria Ortiz', especialidad: 'Psicología', precio_centavos: 60000 },
      ],
    },
    citas: {
      citas: [
        {
          id_cita: 901, id_especialista: 3, estado: 'confirmada', estado_pago: 'confirmado',
          modalidad: 'presencial', precio_centavavos: 0, precio_centavos: 50000,
          zona_horaria: 'America/Mazatlan', ubicacion: 'Consultorio', direccion: 'Calle 1',
          inicio_utc: `${keyOf(manana)}T17:00:00Z`, fin_utc: `${keyOf(manana)}T18:00:00Z`,
          inicio_local: localStamp(manana, '10:00'), fin_local: localStamp(manana, '11:00'),
        },
        {
          id_cita: 902, id_especialista: 4, estado: 'pendiente_pago', estado_pago: 'pendiente',
          modalidad: 'virtual', precio_centavos: 60000,
          zona_horaria: 'America/Mazatlan', ubicacion: '', direccion: '',
          pago_vence: `${keyOf(manana)}T19:00:00Z`,
          inicio_utc: `${keyOf(pasado)}T22:00:00Z`, fin_utc: `${keyOf(pasado)}T23:00:00Z`,
          inicio_local: localStamp(pasado, '15:00'), fin_local: localStamp(pasado, '16:00'),
        },
      ],
    },
    contrapropuestas: {
      contrapropuestas: [{
        id_cita_propuesta: 501, id_especialista: 3, estado: 'pendiente', modalidad: 'virtual',
        motivo: 'Horario alternativo', inicio_utc: `${keyOf(pasado)}T17:00:00Z`,
        solicitud_vence: `${keyOf(manana)}T20:00:00Z`,
      }],
    },
    reagendas: { reagendas: [] },
    sesiones: {
      sesiones: [{
        id_actividad: 7, nombre: 'Respiración y calma ante la ansiedad', tipo_programa: 'Taller',
        fecha: keyOf(pasado), hora: '09:00:00', modalidad: 'En línea', sede: null,
        enlace: 'https://meet.nura-demo.mx/sesion-prueba',
      }],
    },
    diario: { entradas: [], total: 0 },
    talleres: [{
      id: 77, nombre: 'Respiración y calma ante la ansiedad', descripcion: 'Curso de prueba.',
      palabras_clave: ['calma'], fecha_inicio: '2026-11-01', fecha_fin: '2026-12-20',
      modalidad: 'Mixta', cupo_maximo: 12, estado: 'Publicado', creada_en: '2026-11-01T10:00:00',
      tipo_programa: 'Taller', numero_sesiones: 2, hora_inicio: '09:00:00', ponente: null,
      precio_centavos: 0, sede: 'Sede central', inscrito: true, solicitud: null, actividades: 3,
      calendario: [
        { fecha: keyOf(pasado), hora: '09:00:00', modalidad: 'En línea', sede: null },
        { fecha: keyOf(new Date(pasado.getFullYear(), pasado.getMonth(), pasado.getDate() + 7)), hora: '09:00:00', modalidad: 'Presencial', sede: 'Sede central' },
      ],
    }],
  }
}

async function longDate(page, key) {
  return page.evaluate(value => new Intl.DateTimeFormat('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date(`${value}T12:00:00`)), key)
}

async function run() {
  const data = syntheticData()
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const errores = []
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    page.on('pageerror', error => errores.push(error.message))
    // Modo aislado: autenticar la interfaz sin depender de cuentas demo locales.
    // No se emite un JWT valido ni se consulta informacion de personas.
    if (process.env.NURA_MOCK_AUTH === '1') {
      await page.route(API + '/login', r => r.fulfill(json({ access_token: 'fixture-calendario-no-real', expires_in: 3600 })))
      await page.route(API + '/perfil', r => r.fulfill(json({ nombre: 'Cuenta de prueba', correo: 'prueba@example.com', rol: 'Paciente' })))
      await page.route(API + '/health', r => r.fulfill(json({ status: 'ok', backend: 'FastAPI' })))
      await page.route(API + '/auth/google/config', r => r.fulfill(json({ enabled: false })))
    }


    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/especialistas'), r => r.fulfill(json(data.especialistas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/citas'), r => r.fulfill(json(data.citas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/contrapropuestas'), r => r.fulfill(json(data.contrapropuestas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/reagendas'), r => r.fulfill(json(data.reagendas)))
    await page.route(u => u.href.startsWith(API + '/api/v1/actividades/calendario'), r => r.fulfill(json(data.sesiones)))
    await page.route(u => u.href.startsWith(API + '/diario'), r => r.fulfill(json(data.diario)))
    await page.route(u => u.href.startsWith(API + '/api/v1/workshops'), r => r.fulfill(json(data.talleres)))

    // Acceso real con la cuenta demo local.
    await page.goto(WEB + '/iniciar-sesion')
    await page.getByLabel('Correo electrónico', { exact: true }).fill(EMAIL)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await page.waitForURL('**/mi-espacio')

    const menu = page.getByRole('navigation', { name: 'Menú principal', exact: true })
    const calendario = page.getByRole('region', { name: 'Tu calendario' })

    // 1. El calendario aparece en Inicio con rejilla y leyenda.
    await calendario.waitFor()
    assert.equal(await calendario.getByRole('list', { name: 'Leyenda', exact: true }).count(), 1, 'leyenda visible')
    const celdas = calendario.locator('button[aria-pressed]')
    assert.ok(await celdas.count() >= 35, 'la rejilla tiene semanas completas')
    assert.ok(await calendario.getByRole('button', { name: 'Hoy', exact: true }).count() === 1, 'botón Hoy')

    // 2. Hoy muestra el pendiente del diario.
    const hoyLabel = await longDate(page, data.hoy)
    const celdaHoy = calendario.locator(`button[aria-label^="${hoyLabel}"]`)
    assert.equal(await celdaHoy.count(), 1, 'una sola celda para hoy')
    assert.match(await celdaHoy.getAttribute('aria-label'), /1 pendiente/, 'hoy marca el diario')
    await celdaHoy.click()
    await calendario.getByText('Falta registrar tu diario de hoy').waitFor()
    await calendario.getByRole('button', { name: /Registrar un momento/ }).click()
    await page.getByText('Elige qué quieres hacer.').waitFor()
    assert.ok(errores.length === 0, `errores de página: ${errores.join(' | ')}`)

    // 3. La cita y sus pendientes se listan en su día.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    const mananaLabel = await longDate(page, data.manana)
    await calendario.locator(`button[aria-label^="${mananaLabel}"]`).click()
    await calendario.getByText('Consulta de nutrición').waitFor()
    await calendario.getByText(/Andrea Ruiz · \d{1,2}:\d{2} \(hora local\)/).waitFor()
    await calendario.getByText('Confirmada', { exact: true }).waitFor()
    await calendario.getByText('Comprobante por enviar').waitFor()
    await calendario.getByText('Cambio propuesto por tu especialista').waitFor()

    // 4. La sesión de actividad aparece con su enlace validado.
    const pasadoLabel = await longDate(page, data.pasado)
    await calendario.locator(`button[aria-label^="${pasadoLabel}"]`).click()
    await calendario.getByText('Respiración y calma ante la ansiedad').first().waitFor()
    await calendario.getByRole('link', { name: 'Abrir sesión' }).waitFor()

    // 5. «Ver en Agenda» cambia de sección sin acciones duplicadas.
    await calendario.getByRole('button', { name: /Ver en Agenda/ }).click()
    await page.getByRole('button', { name: 'Agendar cita', exact: true }).waitFor()

    // 6. La navegación de meses funciona y conserva la rejilla.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    const titulo = calendario.locator('h3')
    const mesActual = await titulo.innerText()
    await calendario.getByRole('button', { name: 'Mes siguiente' }).click()
    assert.notEqual(await titulo.innerText(), mesActual, 'el mes cambia')
    assert.ok(await calendario.locator('button[aria-pressed]').count() >= 35, 'rejilla tras navegar')
    await calendario.getByRole('button', { name: 'Mes anterior' }).click()
    assert.equal(await titulo.innerText(), mesActual, 'vuelve al mes actual')

    // 7. Actividades es una sección única con pestañas; ?vista= sobrevive la recarga.
    await menu.getByRole('button', { name: 'Actividades', exact: true }).click()
    const vistas = page.getByRole('navigation', { name: 'Vistas de actividades' })
    await vistas.getByRole('button', { name: 'Mis actividades', exact: true }).click()
    assert.match(page.url(), /seccion=Actividades/, 'la URL apunta a Actividades')
    assert.match(page.url(), /vista=Mis/, 'la URL conserva la pestaña activa')
    const tarjeta = page.getByRole('article').filter({ hasText: 'Respiración y calma ante la ansiedad' })
    await tarjeta.waitFor()
    assert.match(await tarjeta.innerText(), /\d{1,2} (nov|dic|ene) \d{4}/, 'muestra fecha de inicio y fin')
    assert.match(await tarjeta.innerText(), /2 sesiones · próxima/, 'muestra total y próxima sesión')
    await page.reload()
    await vistas.waitFor()
    assert.equal(await vistas.getByRole('button', { name: 'Mis actividades', exact: true }).getAttribute('aria-pressed'),
      'true', 'la pestaña activa se conserva al recargar')
    await page.getByRole('article').filter({ hasText: 'Respiración y calma ante la ansiedad' }).waitFor()

    // 8. Sin desbordamiento horizontal en móvil.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 1, `sin desbordamiento a ${width}px (exceso ${overflow}px)`)
    }

    assert.deepEqual(errores, [], 'sin errores de consola')
    console.log('calendarioInicio.browser: OK (8 grupos de comprobaciones)')
  } finally {
    await browser.close()
  }
}

run().catch(failure => {
  console.error('calendarioInicio.browser FALLÓ:', failure.message)
  process.exitCode = 1
})
