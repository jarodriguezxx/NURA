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
  const inicioActividad = new Date(hoy.getFullYear(), hoy.getMonth(), Math.max(1, hoy.getDate() - 10))
  const finActividad = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 5)
  const finPasado = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 3)
  const inicioPasado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 5)
  // Seis inscripciones vigentes: el Inicio debe mostrar solo cuatro y «Mis
  // actividades → Vigentes» debe conservar todas.
  const inscritasExtras = Array.from({ length: 5 }, (_, i) => {
    const id = 82 + i
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 12 + i * 3)
    const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 14 + i * 3)
    return {
      id, nombre: `Inscripción vigente ${id}`, descripcion: 'Actividad de prueba inscrita.',
      palabras_clave: [], fecha_inicio: keyOf(inicio), fecha_fin: keyOf(fin),
      modalidad: 'En línea', estado: 'Publicado', tipo_programa: i % 2 ? 'Curso' : 'Taller',
      precio_centavos: 0, inscrito: true, actividades: 0, calendario: [],
    }
  })
  return {
    hoy: keyOf(hoy),
    manana: keyOf(manana),
    pasado: keyOf(pasado),
    inicioActividad: keyOf(inicioActividad),
    finActividad: keyOf(finActividad),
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
      fichas: [
        { id_ficha: 51, id_taller: 77, fecha: keyOf(pasado), titulo: 'Práctica de respiración', tipo: 'Actividad', nombre: 'Respiración y calma ante la ansiedad' },
        { id_ficha: 52, id_taller: 77, fecha: keyOf(pasado), titulo: 'Autoevaluación semanal', tipo: 'Autoevaluación', nombre: 'Respiración y calma ante la ansiedad' },
        { id_ficha: 53, id_taller: 77, fecha: keyOf(pasado), titulo: 'Foro del curso', tipo: 'Chat', nombre: 'Respiración y calma ante la ansiedad' },
      ],
    },
    diario: { entradas: [], total: 0 },
    pagos: {
      80: {
        solicitud: 'Pendiente de pago', reserva_pago_hasta: `${keyOf(manana)}T07:00:00Z`,
        pago_desde: `${keyOf(hoy)}T07:00:00Z`, pago_abierto: true,
        precio_reservado_centavos: 10000, confirmacion_automatica: false,
      },
      81: {
        solicitud: 'Pendiente de pago', reserva_pago_hasta: `${keyOf(new Date(pasado.getFullYear(), pasado.getMonth(), pasado.getDate() + 1))}T07:00:00Z`,
        pago_desde: `${keyOf(pasado)}T07:00:00Z`, pago_abierto: false,
        precio_reservado_centavos: 15000, confirmacion_automatica: false,
      },
    },
    proximas: {
      total: 2,
      actividades: [{
        id: 80, nombre: 'Taller de pago aprobado', descripcion: 'Curso de pago aprobado.',
        palabras_clave: [], fecha_inicio: keyOf(pasado), fecha_fin: keyOf(finActividad),
        modalidad: 'En línea', estado: 'Publicado', tipo_programa: 'Taller',
        precio_centavos: 10000, precio_reservado_centavos: 10000, lugares_disponibles: 2,
        solicitud: 'Pendiente de pago', numero_sesiones: 0, calendario: [], sede: null,
      }, {
        id: 81, nombre: 'Pago con fecha futura', descripcion: 'Pago aún no abierto.',
        palabras_clave: [], fecha_inicio: keyOf(pasado), fecha_fin: keyOf(finActividad),
        modalidad: 'En línea', estado: 'Publicado', tipo_programa: 'Curso',
        precio_centavos: 15000, precio_reservado_centavos: 15000, lugares_disponibles: 3,
        solicitud: 'Pendiente de pago', numero_sesiones: 0, calendario: [], sede: null,
      }],
    },
    talleres: [{
      id: 77, nombre: 'Respiración y calma ante la ansiedad', descripcion: 'Curso de prueba.',
      palabras_clave: ['calma'], fecha_inicio: keyOf(inicioActividad), fecha_fin: keyOf(finActividad),
      modalidad: 'Mixta', cupo_maximo: 12, estado: 'Publicado', creada_en: '2026-11-01T10:00:00',
      tipo_programa: 'Taller', numero_sesiones: 2, hora_inicio: '09:00:00', ponente: null,
      precio_centavos: 0, sede: 'Sede central', inscrito: true, solicitud: null, actividades: 3,
      calendario: [
        { fecha: keyOf(pasado), hora: '09:00:00', modalidad: 'En línea', sede: null },
        { fecha: keyOf(new Date(pasado.getFullYear(), pasado.getMonth(), pasado.getDate() + 7)), hora: '09:00:00', modalidad: 'Presencial', sede: 'Sede central' },
      ],
    }, {
      id: 78, nombre: 'Curso concluido por fecha', descripcion: 'Ya pasó su fecha de fin.',
      palabras_clave: [], fecha_inicio: keyOf(inicioPasado), fecha_fin: keyOf(finPasado),
      modalidad: 'En línea', estado: 'Publicado', tipo_programa: 'Curso',
      precio_centavos: 0, inscrito: true, actividades: 0, calendario: [],
    }, {
      id: 79, nombre: 'Taller archivado', descripcion: 'Inscripción cerrada.',
      palabras_clave: [], fecha_inicio: keyOf(inicioPasado), fecha_fin: keyOf(finActividad),
      modalidad: 'En línea', estado: 'Cerrado', tipo_programa: 'Taller',
      precio_centavos: 0, inscrito: true, actividades: 0, calendario: [],
    }, {
      id: 80, nombre: 'Taller de pago aprobado', descripcion: 'Curso de pago aprobado.',
      palabras_clave: [], fecha_inicio: keyOf(pasado), fecha_fin: keyOf(finActividad),
      modalidad: 'En línea', estado: 'Publicado', tipo_programa: 'Taller',
      precio_centavos: 10000, inscrito: false, inscrita: false, solicitud: 'Pendiente de pago',
      fecha_pago_inicio: keyOf(hoy), fecha_pago_fin: keyOf(manana),
      actividades: 0, calendario: [],
    }, {
      id: 81, nombre: 'Pago con fecha futura', descripcion: 'Pago aún no abierto.',
      palabras_clave: [], fecha_inicio: keyOf(pasado), fecha_fin: keyOf(finActividad),
      modalidad: 'En línea', estado: 'Publicado', tipo_programa: 'Curso',
      precio_centavos: 15000, inscrito: false, inscrita: false, solicitud: 'Pendiente de pago',
      fecha_pago_inicio: keyOf(pasado), fecha_pago_fin: keyOf(pasado),
      actividades: 0, calendario: [],
    }, ...inscritasExtras],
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
      let signedIn = false
      await page.route(API + '/session/restore', r => r.fulfill(signedIn ? json({ access_token: 'fixture-calendario-no-real', expires_in: 3600 }) : { ...json({ detail: 'Sin sesión ficticia' }), status: 401 }))
      await page.route(API + '/session/touch', r => r.fulfill(json({ access_token: 'fixture-calendario-no-real', expires_in: 3600 })))
      await page.route(API + '/login', r => { signedIn = true; return r.fulfill(json({ access_token: 'fixture-calendario-no-real', expires_in: 3600 })) })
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
    await page.route(u => u.pathname === '/api/v1/actividades/proximas', r => r.fulfill(json(data.proximas)))
    await page.route(u => /\/api\/v1\/actividades\/(80|81)\/pago$/.test(u.pathname), r => {
      const id = Number(new URL(r.request().url()).pathname.split('/')[4])
      return r.fulfill(json(data.pagos[id]))
    })
    await page.route(u => u.pathname === '/api/agenda/citas/901', r => r.fulfill(json(data.citas.citas[0])))
    await page.route(u => u.pathname === `/api/v1/workshops/${data.talleres[0].id}`, r => r.fulfill(json({
      ...data.talleres[0],
      actividades: data.sesiones.fichas.map(ficha => ({
        ...ficha, id_actividad: ficha.id_ficha,
        instrucciones: 'Contenido de prueba.', recursos: [], mis_envios: [],
      })),
    })))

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
    assert.equal(await calendario.getByText('Psicología', { exact: true }).count(), 0, 'sin psicología en la leyenda')
    const celdas = calendario.locator('button[aria-pressed]')
    assert.ok(await celdas.count() >= 35, 'la rejilla tiene semanas completas')
    assert.ok(await calendario.getByRole('button', { name: 'Hoy', exact: true }).count() === 1, 'botón Hoy')
    await calendario.getByText('Fecha de actividad', { exact: true }).waitFor()

    // 1b. Las inscripciones muestran inicio/cierre y el calendario marca las fechas publicadas.
    const misActividades = page.getByRole('region', { name: 'Tus actividades', exact: true })
    const tarjetaInicio = misActividades.getByRole('listitem').filter({ hasText: data.talleres[0].nombre })
    await tarjetaInicio.waitFor()
    assert.match(await tarjetaInicio.locator('span').first().getAttribute('class'), /gap-2/, 'icono separado del tipo')
    assert.match(await tarjetaInicio.innerText(), /Del \d{1,2} [\p{L}]+ al \d{1,2} [\p{L}]+/u, 'rango de fechas en Inicio')
    assert.equal(await misActividades.getByText('Curso concluido por fecha').count(), 0,
      'el Inicio oculta la actividad cuya fecha de fin ya pasó')
    assert.equal(await misActividades.getByText('Taller archivado').count(), 0,
      'el Inicio oculta la actividad cerrada')
    const resumen = misActividades.getByRole('list', { name: 'Resumen de inscripciones', exact: true })
    const avisosInicio = misActividades.getByRole('list', { name: 'Avisos de pago de actividades', exact: true })
    assert.equal(await resumen.getByRole('listitem').count(), 2, 'los pagos ocupan parte del resumen')
    assert.equal(await avisosInicio.getByRole('listitem').count(), 2, 'los dos avisos de pago siguen visibles')
    assert.equal(await resumen.getByRole('listitem').count() + await avisosInicio.getByRole('listitem').count(), 4,
      'el Inicio muestra cuatro elementos contando pagos e inscripciones')
    assert.equal(await misActividades.getByRole('button', { name: /Ver mis actividades/ }).count(), 1,
      'solo queda el acceso superior al listado completo')
    assert.equal(await misActividades.getByRole('button', { name: /actividades más/ }).count(), 0,
      'no se repite el enlace inferior')
    const inicioLabel = await longDate(page, data.inicioActividad)
    const celdaInicio = calendario.locator(`button[aria-label^="${inicioLabel}"]`)
    assert.match(await celdaInicio.getAttribute('aria-label'), /1 fecha de actividad/, 'marca de fecha publicada')
    await celdaInicio.click()
    await calendario.getByText(`Inicio de ${data.talleres[0].nombre}`).waitFor()
    await calendario.getByText(/Inscrita · fecha de la actividad/).waitFor()

    // 1c. Las aprobaciones de pago avisan de las fechas y habilitan la subida según el servidor.
    const avisosPago = page.getByRole('list', { name: 'Avisos de pago de actividades', exact: true })
    const avisoAbierto = avisosPago.getByRole('listitem').filter({ hasText: 'Taller de pago aprobado' })
    await avisoAbierto.getByText('Tu solicitud fue aprobada', { exact: true }).waitFor()
    await avisoAbierto.getByText(/Tienes un lugar reservado en Taller de pago aprobado/).waitFor()
    await avisoAbierto.getByText(/Puedes pagar del/).waitFor()
    assert.match(await avisoAbierto.innerText(), /Sube tu comprobante antes del/)
    const botonAbierto = avisoAbierto.getByRole('button', { name: 'Subir comprobante', exact: true })
    assert.equal(await botonAbierto.isDisabled(), false, 'la subida ya está abierta')
    const avisoFuturo = avisosPago.getByRole('listitem').filter({ hasText: 'Pago con fecha futura' })
    assert.equal(await avisoFuturo.getByRole('button', { name: 'Subir comprobante', exact: true }).isDisabled(), true,
      'la subida espera a la fecha configurada')
    await avisoFuturo.getByText(/La subida se habilita el/).waitFor()

    await botonAbierto.click()
    await page.getByRole('heading', { name: 'Taller de pago aprobado', exact: true }).waitFor()
    await page.getByText('Subir comprobante de pago', { exact: true }).waitFor()
    assert.match(page.url(), /pago=80/, 'la actividad de pago queda identificada en la URL')
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 2. Hoy muestra el pendiente del diario.
    const hoyLabel = await longDate(page, data.hoy)
    const celdaHoy = calendario.locator(`button[aria-label^="${hoyLabel}"]`)
    assert.equal(await celdaHoy.count(), 1, 'una sola celda para hoy')
    assert.match(await celdaHoy.getAttribute('aria-label'), /1 pendiente/, 'hoy marca el diario')
    await celdaHoy.click()
    await calendario.getByText('Falta registrar tu diario de hoy').waitFor()
    const pendientesLista = calendario.getByRole('list', { name: 'Pendientes del día' })
    assert.equal(await pendientesLista.getByRole('button', { name: /Registrar un momento/ }).count(), 0, 'sin enlace duplicado en el pendiente')
    await calendario.getByRole('button', { name: 'Falta registrar tu diario de hoy', exact: true }).click()
    await page.getByText('Comenzar mi registro', { exact: true }).waitFor()
    assert.ok(errores.length === 0, `errores de página: ${errores.join(' | ')}`)

    // 3. La cita y sus pendientes se listan en su día.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    const mananaLabel = await longDate(page, data.manana)
    const celdaManana = calendario.locator(`button[aria-label^="${mananaLabel}"]`)
    assert.match(await celdaManana.getAttribute('aria-label'), /1 cita, 0 sesiones/, 'solo la cita de nutrición')
    assert.match(await celdaManana.getAttribute('aria-label'), /1 pendiente/, 'solo el cambio de la cita de nutrición')
    await celdaManana.click()
    await calendario.getByText('Consulta de nutrición').waitFor()
    await calendario.getByText(/Andrea Ruiz · \d{1,2}:\d{2} \(hora local\)/).waitFor()
    await calendario.getByText('Confirmada', { exact: true }).waitFor()
    assert.equal(await calendario.getByText('Comprobante por enviar', { exact: true }).count(), 0, 'sin citas de psicología')
    await calendario.getByText('Cambio propuesto por tu especialista').waitFor()

    // 3b. La cita abre su detalle en Agenda sin perder la navegación.
    await calendario.getByRole('button', { name: 'Consulta de nutrición', exact: true }).click()
    await page.getByRole('heading', { name: 'Agenda', exact: true }).waitFor()
    assert.match(page.url(), /seccion=Agenda/, 'la URL apunta a Agenda')
    assert.match(page.url(), /cita=901/, 'la cita queda identificada en la URL')
    await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).click()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 4. La sesión de actividad aparece con su enlace validado y las fichas se abren ese día.
    const pasadoLabel = await longDate(page, data.pasado)
    const celdaPasado = calendario.locator(`button[aria-label^="${pasadoLabel}"]`)
    assert.match(await celdaPasado.getAttribute('aria-label'), /3 fichas abiertas/, 'fichas en el día de apertura')
    await celdaPasado.click()
    await calendario.getByText('Respiración y calma ante la ansiedad').first().waitFor()
    await calendario.getByRole('link', { name: 'Abrir sesión' }).waitFor()
    await calendario.getByText('Ficha abierta', { exact: true }).waitFor()
    const fichas = calendario.getByRole('list', { name: 'Fichas abiertas' })
    assert.equal(await fichas.getByRole('listitem').count(), 3, 'tres fichas abiertas')
    for (const titulo of ['Práctica de respiración', 'Autoevaluación semanal', 'Foro del curso']) {
      await fichas.getByText(titulo, { exact: true }).waitFor()
    }
    await fichas.getByText(/Chat · Respiración y calma ante la ansiedad · se abrió este día/).waitFor()

    // 4b. Una ficha abre su curso y enfoca la ficha concreta en «Mis actividades».
    await fichas.getByRole('button', { name: 'Práctica de respiración', exact: true }).click()
    assert.match(page.url(), /actividad=77/, 'abre el curso de la ficha')
    assert.match(page.url(), /ficha=51/, 'la ficha concreta queda en la URL')
    await page.locator('#ficha-51').waitFor()
    assert.equal(await page.locator('#ficha-51').getAttribute('tabindex'), '-1', 'la ficha es enfocable')
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 5. El título del pendiente cambia de sección sin acciones duplicadas.
    await celdaManana.click()
    assert.equal(await pendientesLista.getByRole('button', { name: /Ver en Agenda/ }).count(), 0, 'sin enlace duplicado en el pendiente')
    await calendario.getByRole('button', { name: 'Cambio propuesto por tu especialista', exact: true }).click()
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
    assert.equal(await page.locator('section[aria-labelledby="mis-actividades-listado"]').getByRole('article').count(), 6,
      'Vigentes conserva las seis inscripciones sin el corte del Inicio')
    assert.match(await tarjeta.innerText(), /\d{1,2} [\p{L}]+ \d{4}/u, 'muestra fecha de inicio y fin')
    assert.match(await tarjeta.innerText(), /2 sesiones · próxima/, 'muestra total y próxima sesión')
    assert.match(await tarjeta.innerText(), /Abrir taller/, 'texto de acción según el tipo de programa')
    assert.equal(await page.getByRole('article').filter({ hasText: 'Curso concluido por fecha' }).count(), 0,
      'Vigentes oculta la actividad cuya fecha de fin ya pasó')
    assert.equal(await page.getByRole('article').filter({ hasText: 'Taller archivado' }).count(), 0,
      'Vigentes oculta la actividad cerrada')
    const estados = page.getByRole('navigation', { name: 'Estado de mis actividades' })
    await estados.getByRole('button', { name: 'Historial', exact: true }).click()
    await page.getByRole('article').filter({ hasText: 'Taller archivado' }).waitFor()
    await estados.getByRole('button', { name: 'Vigentes', exact: true }).click()
    await tarjeta.waitFor()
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
    console.log('calendarioInicio.browser: OK (9 grupos de comprobaciones)')
  } finally {
    await browser.close()
  }
}

run().catch(failure => {
  console.error('calendarioInicio.browser FALLÓ:', failure.message)
  process.exitCode = 1
})
