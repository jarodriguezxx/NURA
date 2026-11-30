// Verificación del calendario del Inicio del panel profesional (Edge/Playwright).
// Ejecutar con los servicios locales arriba: Vite 5173, API 8000 y agenda 8001.
//   node tests/calendarioProfesional.browser.cjs
// Login real contra la cuenta de la especialista local; agenda, sesiones, franjas
// y talleres simulados en red para no depender de datos clínicos ni escribir nada.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

const WEB = process.env.NURA_WEB_URL || 'http://localhost:5173'
const API = process.env.NURA_API_URL || 'http://localhost:8000'
const AGENDA = process.env.NURA_AGENDA_URL || 'http://localhost:8001'
const EMAIL = process.env.NURA_TEST_EMAIL || 'nutriologa@nura.com'
const PASSWORD = process.env.NURA_TEST_PASSWORD || 'demo123'

const json = data => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
const keyOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const localStamp = (date, time) => `${keyOf(date)}T${time}`

function syntheticData() {
  const hoy = new Date()
  const sumar = n => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n)
  const manana = sumar(1)
  const dos = sumar(2)
  const tres = sumar(3)
  const cinco = sumar(5)
  const cita = (id, dia, hora, extra) => ({
    id_cita: id, id_paciente: 2, id_especialista: 1, id_franja: null,
    modalidad: 'virtual', precio_centavos: 50000, estado_pago: 'no_requerido',
    nombre_paciente: 'Mariana López', zona_horaria: 'America/Mazatlan',
    ubicacion: null, direccion: null, enlace_virtual: null,
    inicio_utc: `${keyOf(dia)}T${String(Number(hora.slice(0, 2)) + 7).padStart(2, '0')}${hora.slice(2)}:00Z`,
    fin_utc: `${keyOf(dia)}T${String(Number(hora.slice(0, 2)) + 8).padStart(2, '0')}${hora.slice(2)}:00Z`,
    inicio_local: localStamp(dia, hora),
    fin_local: localStamp(dia, `${String(Number(hora.slice(0, 2)) + 1).padStart(2, '0')}${hora.slice(2)}`),
    meet_preparacion_fallida: false, meet_preparacion_demora: false,
    conferencia_lista: false, tiene_enlace: false, ...extra,
  })
  return {
    hoy: keyOf(hoy),
    manana: keyOf(manana),
    dos: keyOf(dos),
    tres: keyOf(tres),
    citas: {
      citas: [
        cita(901, manana, '10:00', { estado: 'confirmada', estado_pago: 'confirmado', conferencia_lista: true }),
        cita(902, dos, '16:00', { estado: 'pendiente', solicitud_vence: `${keyOf(dos)}T18:00:00Z`, nombre_paciente: 'Iolao Antonio Orozco Navarro', id_paciente: 1 }),
        cita(903, tres, '16:00', { estado: 'cancelada', meet_preparacion_fallida: true, nombre_paciente: 'Iolao Antonio Orozco Navarro', id_paciente: 1 }),
        cita(905, cinco, '09:00', { estado: 'confirmada', nombre_paciente: 'Iolao Antonio Orozco Navarro', id_paciente: 1 }),
        cita(904, tres, '12:00', { estado: 'confirmada', nombre_paciente: 'Psicología oculta', id_paciente: 3, especialidad: 'Psicología' }),
      ],
    },
    pagos: {
      pagos: [{
        id_cita: 901, id_paciente: 2, fecha_inicio: `${keyOf(dos)}T15:00:00Z`, modalidad: 'virtual',
        precio_centavos: 50000, estado_pago: 'revision', pago_vence: `${keyOf(manana)}T20:00:00Z`,
        comprobante_nombre: 'transferencia.png', comprobante_mime: 'image/png',
        comprobante_en: `${keyOf(hoy)}T16:00:00Z`, comprobante_version: 1, comprobante_motivo: null,
      }],
    },
    contrapropuestas: { contrapropuestas: [] },
    reagendas: {
      reagendas: [{
        id_reagenda: 5, id_cita_original: 905, id_cita_propuesta: 906, solicitante: 'paciente',
        estado: 'pendiente', creada_en: `${keyOf(hoy)}T15:00:00Z`, id_especialista: 1,
        modalidad: 'virtual', inicio_utc: `${keyOf(cinco)}T16:00:00Z`, fin_utc: `${keyOf(cinco)}T17:00:00Z`,
        solicitud_vence: `${keyOf(tres)}T18:00:00Z`, ubicacion: null, direccion: null,
      }],
    },
    franjas: [{
      id_franja: 41, fecha: keyOf(manana), hora_inicio: '09:00:00', hora_fin: '13:00:00',
      zona_horaria: 'America/Mazatlan', inicio_utc: `${keyOf(manana)}T16:00:00Z`,
      fin_utc: `${keyOf(manana)}T20:00:00Z`, duracion_minutos: 60, grupo_id: null,
      modalidades: ['virtual'], ubicacion: null, direccion: null, reservable: true,
      cambio_pendiente: true,
    }],
    sesiones: {
      sesiones: [{
        id_actividad: 1, nombre: 'Alimentación consciente en 7 días', tipo_programa: 'Curso',
        fecha: keyOf(dos), hora: '09:00:00', modalidad: 'En línea', sede: null,
        enlace: 'https://meet.nura-demo.mx/sesion-prueba',
      }],
    },
    talleres: [{
      id: 1, id_taller: 1, nombre: 'Alimentación consciente en 7 días', descripcion: 'Curso de prueba.',
      palabras_clave: ['hambre'], fecha_inicio: keyOf(sumar(-5)), fecha_fin: keyOf(sumar(20)),
      modalidad: 'En línea', cupo_maximo: 12, estado: 'Publicado', creada_en: '2026-11-01T10:00:00',
      tipo_programa: 'Curso', numero_sesiones: 4, hora_inicio: '09:00:00', ponente: null,
      precio_centavos: 0, sede: null, inscritas: 1, solicitudes: 1, comprobantes_pendientes: 1, actividades: 3,
      calendario: [{ fecha: keyOf(dos), hora: '09:00:00', modalidad: 'En línea', sede: null }],
    }, {
      id_taller: 2, nombre: 'Historial cerrado', estado: 'Cerrado', solicitudes: 5, actividades: 1,
    }],
    moderacion: { pendientes: 0 },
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
      await page.route(API + '/perfil', r => r.fulfill(json({ nombre: 'Cuenta de prueba', correo: 'prueba@example.com', rol: 'Nutrióloga' })))
      await page.route(API + '/health', r => r.fulfill(json({ status: 'ok', backend: 'FastAPI' })))
      await page.route(API + '/auth/google/config', r => r.fulfill(json({ enabled: false })))
    }


    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/citas'), r => r.fulfill(json(data.citas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/pagos'), r => r.fulfill(json(data.pagos)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/contrapropuestas'), r => r.fulfill(json(data.contrapropuestas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/reagendas'), r => r.fulfill(json(data.reagendas)))
    await page.route(u => u.href.startsWith(AGENDA + '/api/agenda/franjas'), r => r.fulfill(json(data.franjas)))
    await page.route(u => u.href.startsWith(API + '/api/v1/actividades/calendario'), r => r.fulfill(json(data.sesiones)))
    await page.route(u => u.href.startsWith(API + '/api/v1/workshops'), r => r.fulfill(json(data.talleres)))
    await page.route(u => /\/api\/v1\/workshops\/1(?:\?|$)/.test(u.href), r => r.fulfill(json({
      ...data.talleres[0], actividades: [], participantes: [], solicitudes: [], reservas_pago: [],
      calendario: [{ fecha: data.dos, hora: '09:00:00', modalidad: 'En línea',
        enlace: data.sesiones.sesiones[0].enlace }],
    })))
    await page.route(u => u.href.startsWith(API + '/api/foro/moderacion/resumen'), r => r.fulfill(json(data.moderacion)))

    // Acceso real con la cuenta de la especialista local.
    await page.goto(WEB + '/iniciar-sesion')
    await page.getByLabel('Correo electrónico', { exact: true }).fill(EMAIL)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await page.waitForURL('**/mi-espacio')

    const menu = page.getByRole('navigation', { name: 'Menú principal', exact: true })
    const calendario = page.getByRole('region', { name: 'Tu calendario' })
    const detalle = calendario.getByRole('complementary', { name: 'Detalle del día seleccionado' })

    // 1. El calendario aparece al final de Inicio, con su leyenda propia.
    await calendario.waitFor()
    await page.getByText('TUS ACTIVIDADES', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Administrar actividades', exact: true }).waitFor()
    await page.getByText('1 paciente quiere ingresar a una actividad', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Revisar solicitudes', exact: true }).waitFor()
    assert.equal(await page.getByText('TUS CURSOS', { exact: true }).count(), 0, 'el Inicio ya no dice TUS CURSOS')
    await calendario.getByText('Tus citas, sesiones de tus actividades y pendientes en un solo lugar.', { exact: true }).waitFor()
    const leyenda = calendario.getByRole('list', { name: 'Leyenda', exact: true })
    await leyenda.getByText('Cita por aceptar', { exact: true }).waitFor()
    await leyenda.getByText('Cita agendada', { exact: true }).waitFor()
    await leyenda.getByText('Sesión de actividad', { exact: true }).waitFor()
    assert.equal(await leyenda.getByText('Psicología', { exact: true }).count(), 0, 'sin psicología en la leyenda')
    assert.ok(await calendario.locator('button[aria-pressed]').count() >= 35, 'la rejilla tiene semanas completas')
    assert.ok(await calendario.getByRole('button', { name: 'Hoy', exact: true }).count() === 1, 'botón Hoy')

    // 2. Hoy muestra la solicitud y el comprobante de pago como pendientes del día.
    const hoyLabel = await longDate(page, data.hoy)
    const celdaHoy = calendario.locator(`button[aria-label^="${hoyLabel}"]`)
    assert.equal(await celdaHoy.count(), 1, 'una sola celda para hoy')
    assert.match(await celdaHoy.getAttribute('aria-label'), /2 pendientes/, 'hoy marca solicitud y pago')
    await celdaHoy.click()
    await detalle.getByText('1 solicitud de taller por revisar', { exact: true }).waitFor()
    await detalle.getByText('Pago por revisar', { exact: true }).waitFor()
    await detalle.getByText('1 comprobante de transferencia de tus actividades.', { exact: true }).waitFor()

    // 3. «Ver en Actividades» cambia a la sección de cursos y vuelve al Inicio.
    await detalle.getByRole('button', { name: 'Ver en Actividades', exact: false }).first().click()
    await page.getByText('Publica actividades y revisa sus solicitudes de ingreso.').waitFor()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 3b. El aviso de acceso también lleva a Actividades.
    await page.getByRole('button', { name: 'Revisar solicitudes', exact: true }).click()
    await page.getByText('Publica actividades y revisa sus solicitudes de ingreso.').waitFor()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 4. Mañana: cita confirmada con comprobante en revisión y cambio de franja.
    const mananaLabel = await longDate(page, data.manana)
    const celdaManana = calendario.locator(`button[aria-label^="${mananaLabel}"]`)
    assert.match(await celdaManana.getAttribute('aria-label'), /1 cita/, 'mañana tiene cita')
    assert.match(await celdaManana.getAttribute('aria-label'), /2 pendientes/, 'mañana: comprobante y cambio')
    await celdaManana.click()
    await detalle.getByText('Consulta virtual', { exact: true }).waitFor()
    await detalle.getByText('Mariana López · 10:00 (hora local)', { exact: true }).waitFor()
    await detalle.getByText('Confirmada', { exact: true }).waitFor()
    await detalle.getByText('Comprobante por revisar', { exact: true }).waitFor()
    await detalle.getByText('Cambio de horario en curso', { exact: true }).waitFor()

    // 5. Día con sesión del taller y solicitud de cita por aceptar.
    const dosLabel = await longDate(page, data.dos)
    const celdaDos = calendario.locator(`button[aria-label^="${dosLabel}"]`)
    assert.match(await celdaDos.getAttribute('aria-label'), /1 sesión/, 'sesión del taller')
    await celdaDos.click()
    await detalle.getByText('Alimentación consciente en 7 días', { exact: true }).waitFor()
    await detalle.getByRole('link', { name: 'Abrir sesión' }).waitFor()
    await detalle.getByText('Solicitud de cita', { exact: true }).waitFor()
    await detalle.getByText('Solicitud de cita por aceptar', { exact: true }).waitFor()
    await detalle.getByText(/^Responde antes de /).waitFor()

    // 6. Reagenda del paciente y fallo de Meet en su día.
    const tresLabel = await longDate(page, data.tres)
    const celdaTres = calendario.locator(`button[aria-label^="${tresLabel}"]`)
    assert.match(await celdaTres.getAttribute('aria-label'), /0 citas/, 'sin cita de psicología')
    assert.match(await celdaTres.getAttribute('aria-label'), /2 pendientes/, 'reagenda y Meet')
    await celdaTres.click()
    assert.equal(await detalle.getByText('Psicología oculta').count(), 0, 'sin cita de psicología en el detalle')
    await detalle.getByText('El paciente pide reagendar la cita', { exact: true }).waitFor()
    await detalle.getByText('No se pudo preparar Meet', { exact: true }).waitFor()
    await detalle.getByText('Iolao Antonio Orozco Navarro').first().waitFor()

    // 7. «Ver en Agenda y Citas» lleva a la agenda con la misma rejilla del Inicio.
    await calendario.locator('button.nura-btn').filter({ hasText: 'Ver en Agenda y Citas' }).click()
    const secciones = page.getByRole('group', { name: 'Secciones de Agenda y Citas' })
    await secciones.waitFor()
    const agendaCitas = page.getByRole('region', { name: 'Calendario de citas y actividades' })
    await agendaCitas.waitFor()
    assert.ok(await agendaCitas.locator('button[aria-pressed]').count() >= 35, 'rejilla compartida en Citas')
    const celdaAgenda = agendaCitas.locator('button[aria-pressed]').first()
    assert.equal(await celdaAgenda.evaluate(el => getComputedStyle(el).minHeight), '76px', 'celdas del Inicio')
    const leyendaAgenda = agendaCitas.getByRole('list', { name: 'Leyenda', exact: true })
    assert.equal(await leyendaAgenda.count(), 1, 'leyenda compartida en Citas')
    const fondo = async etiqueta => leyendaAgenda.locator('li', { hasText: etiqueta }).locator('i')
      .evaluate(el => getComputedStyle(el).backgroundColor)
    assert.equal(await fondo('Cita agendada'), 'rgb(152, 96, 181)', 'confirmada con el lila reforzado')
    assert.equal(await fondo('Cita por aceptar'), 'rgb(142, 107, 194)', 'por aceptar en lila oscuro')
    await secciones.getByRole('button', { name: 'Mi disponibilidad', exact: true }).click()
    const agendaDisponibilidad = page.getByRole('region', { name: 'Calendario de disponibilidad' })
    await agendaDisponibilidad.waitFor()
    assert.ok(await agendaDisponibilidad.locator('button[aria-pressed]').count() >= 35, 'rejilla en Mi disponibilidad')
    assert.equal(await agendaDisponibilidad.getByRole('list', { name: 'Leyenda', exact: true }).count(), 1)
    await agendaDisponibilidad.getByText('Disponibilidad guardada', { exact: true }).waitFor()

    // 8. La navegación de meses conserva la rejilla.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    const titulo = calendario.locator('h3')
    const mesActual = await titulo.innerText()
    await calendario.getByRole('button', { name: 'Mes siguiente' }).click()
    assert.notEqual(await titulo.innerText(), mesActual, 'el mes cambia')
    assert.ok(await calendario.locator('button[aria-pressed]').count() >= 35, 'rejilla tras navegar')
    await calendario.getByRole('button', { name: 'Mes anterior' }).click()
    assert.equal(await titulo.innerText(), mesActual, 'vuelve al mes actual')

    // 9. Los clics del Inicio abren el detalle: sesión, fecha y cita.
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    await celdaDos.click()
    await detalle.getByRole('button', { name: 'Alimentación consciente en 7 días', exact: true }).click()
    await page.getByRole('heading', { name: 'Alimentación consciente en 7 días', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Volver a actividades', exact: true }).click()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    const inicioLabel = await longDate(page, data.talleres[0].fecha_inicio)
    await calendario.locator(`button[aria-label^="${inicioLabel}"]`).click()
    await detalle.getByRole('button', { name: `Inicio de ${data.talleres[0].nombre}`, exact: true }).click()
    await page.getByRole('heading', { name: 'Alimentación consciente en 7 días', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Volver a actividades', exact: true }).click()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()
    await celdaManana.click()
    await detalle.getByRole('button', { name: 'Consulta virtual', exact: true }).click()
    await page.getByRole('heading', { name: 'Mariana López' }).waitFor()
    await page.getByRole('button', { name: 'Cerrar detalles' }).click()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 10. El formulario muestra sesiones para cualquier modalidad y genera un enlace demo.
    await menu.getByRole('button', { name: 'Actividades', exact: true }).click()
    await page.getByRole('button', { name: 'Crear actividad', exact: true }).click()
    await page.getByText('Fechas y sesiones', { exact: true }).waitFor()
    const enlaceDemo = await page.locator('input[type="url"]').first().inputValue()
    assert.match(enlaceDemo, /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/)
    await page.locator('#taller-modalidad').selectOption('Presencial')
    await page.getByLabel('Sede o dirección').waitFor()
    await page.locator('#taller-modalidad').selectOption('En línea y presencial')
    assert.equal(await page.locator('#sesion-fecha-0').count(), 1, 'la subforma sigue visible en mixta')
    await page.locator('#taller-costo').selectOption('pago')
    const interruptor = page.locator('#taller-confirmacion-automatica')
    await interruptor.waitFor()
    assert.equal(await interruptor.isChecked(), false, 'la confirmación automática nace apagada')
    assert.equal(await interruptor.isDisabled(), false)
    await page.locator('#taller-costo').selectOption('gratis')
    assert.equal(await interruptor.count(), 0, 'sin interruptor en actividad gratuita')
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await menu.getByRole('button', { name: 'Inicio', exact: true }).click()
    await calendario.waitFor()

    // 11. Sin errores ni desbordamiento horizontal en móvil.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 1, `sin desbordamiento a ${width}px (exceso ${overflow}px)`)
    }
    assert.deepEqual(errores, [], `errores de página: ${errores.join(' | ')}`)

    console.log('calendarioProfesional.browser: OK (11 grupos de comprobaciones)')
  } finally {
    await browser.close()
  }
}

run().catch(failure => {
  console.error('calendarioProfesional.browser FALLÓ:', failure.message)
  process.exitCode = 1
})
