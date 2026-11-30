// API interceptada en el navegador: ninguna escritura llega a cuentas/bases reales.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://localhost:5173'
const EVIDENCE = process.env.EVIDENCE_DIR
assert.ok(['localhost', '127.0.0.1'].includes(new URL(WEB).hostname), 'Solo interfaz local')

async function contrast(root) {
  const failures = await root.evaluate(element => {
    const rgba = value => {
      if (value.startsWith('rgb')) return (value.match(/[\d.]+/g) || []).map(Number)
      // Tailwind también usa OKLCH: convertir a sRGB antes de calcular luminancia.
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context.fillStyle = value
      context.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }
    const mix = (top, bottom) => top.slice(0, 3).map((channel, index) => channel * (top[3] ?? 1) + bottom[index] * (1 - (top[3] ?? 1)))
    const luminance = color => color.slice(0, 3).map(value => value / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
      .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0)
    const ratio = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05)
    const background = node => {
      const layers = []
      for (let current = node; current; current = current.parentElement) layers.push(rgba(getComputedStyle(current).backgroundColor))
      return layers.reverse().reduce((base, layer) => mix(layer, base), [255, 255, 255])
    }
    const failures = []
    for (const node of element.querySelectorAll('h2,h3,p,label,legend,summary,button,a,select,input,textarea,time,strong,small,span,dt,dd')) {
      const box = node.getBoundingClientRect()
      const style = getComputedStyle(node)
      if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden' || node.disabled || node.closest('[aria-hidden="true"]')) continue
      if (!node.textContent.trim() && !node.value) continue
      const bg = background(node)
      const value = ratio(mix(rgba(style.color), bg), bg)
      if (value < 4.5) failures.push({ text: (node.value || node.textContent).trim().slice(0, 65), ratio: value.toFixed(2), color: style.color })
      if (!style.fontFamily.includes('Inter Variable')) failures.push({ font: style.fontFamily, tag: node.tagName })
    }
    return failures
  })
  assert.deepEqual(failures, [], 'Texto legible y tipografía Inter')
}

async function fixture(browser, width, dark, professional = false) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, timezoneId: 'America/Mazatlan' })
  await context.addInitScript(value => localStorage.setItem('theme', value ? 'dark' : 'light'), dark)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const unexpected = []
  const profile = { nombre: professional ? 'Nutrióloga Sintética' : 'Paciente Sintética', correo: 'visual@nura-demo.mx', rol: professional ? 'Nutrióloga' : 'Paciente', telefono: '', ocupacion: '', descripcion: '', pseudonimo: '', usar_pseudonimo: true, metas: [], tiene_avatar: false, creada_con_google: false }
  const now = Date.now()
  const future = new Date(now + 86400000).toISOString()
  const original = { id_cita: 8, id_especialista: 1, estado: 'confirmada', modalidad: 'presencial', inicio_utc: future, fin_utc: new Date(now + 90000000).toISOString(), inicio_local: future.slice(0, 16), fin_local: new Date(now + 90000000).toISOString().slice(0, 16), zona_horaria: 'America/Mazatlan', precio_centavos: 0 }
  const initial = { id: 91, fecha: new Date(now - 86400000).toISOString(), momento: 'Desayuno', lugar: 'Lugar sintético', comida: 'Alimento sintético de prueba', hambre: 3, tipoHambre: 'Fisiológica', emociones: ['Tranquila / En calma'], otraEmocion: '', atencion: 3, satisfaccion: 5, pensamientos: 'Reflexión sintética.', culpa: 0 }
  let entries = [initial], signedIn = false, firstSave = true, notifications = true
  const saves = []
  const session = { access_token: 'sintetico-solo-intercepcion', token_type: 'bearer', expires_in: 300 }
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method(), p = url.pathname
    if (url.origin === new URL(WEB).origin) return route.continue()
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort()
    const reply = (json, status = 200) => route.fulfill({ status, json, headers: { 'Access-Control-Allow-Origin': WEB, 'Access-Control-Allow-Credentials': 'true' } })
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': WEB, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    if (p === '/login') { signedIn = true; return reply(session) }
    if (p === '/logout') { signedIn = false; return reply({ ok: true }) }
    if (p.startsWith('/session/')) return reply(signedIn ? session : { detail: 'Sin sesión sintética' }, signedIn ? 200 : 401)
    if (p === '/health') return reply({ status: 'ok' })
    if (p === '/perfil') return reply(profile)
    if (p === '/perfil/actualizar') return reply({ ...profile, ...request.postDataJSON() })
    if (p === '/perfil/transferencia') return reply({ banco: '', titular: '', clabe: '', configurado: false })
    if (p === '/perfil/especialista') return reply({ telefono: '', descripcion: '' })
    if (p === '/auth/google/config') return reply({ enabled: false })
    if (p === '/auth/google/link') return reply({ linked: false })
    if (p === '/perfil/calendario') return reply({ activo: false })
    if (p === '/perfil/calendario/google') return reply({ configurado: false, conectado: false })
    if (p === '/diario' && method === 'GET') {
      const momento = url.searchParams.get('momento')
      const filtered = entries.filter(item => !momento || item.momento === momento)
      return reply({ entradas: filtered, total: filtered.length })
    }
    if ((p === '/diario' || /^\/diario\/\d+\/editar$/.test(p)) && method === 'POST') {
      const data = request.postDataJSON()
      saves.push(data)
      if (firstSave) { firstSave = false; return reply({ detail: 'Fallo simulado: puedes reintentar sin perder respuestas.' }, 503) }
      const entry = { ...data, id: p === '/diario' ? 500 : Number(p.split('/')[2]) }
      entries = [entry, ...entries.filter(item => item.id !== entry.id)]
      return reply(entry)
    }
    if (/^\/diario\/\d+\/eliminar$/.test(p)) { entries = entries.filter(item => item.id !== Number(p.split('/')[2])); return reply({ eliminado: true }) }
    if (p === '/api/agenda/especialistas') return reply({ especialistas: [{ id_especialista: 1, nombre: 'Especialista Sintética', especialidad: 'Nutrióloga', precio_centavos: 0 }] })
    if (p === '/api/agenda/citas') return reply({ citas: [original] })
    if (p === '/api/agenda/horarios' || p === '/api/agenda/horarios/propios') return reply({ horarios: [] })
    if (p === '/api/agenda/contrapropuestas') return reply({ contrapropuestas: [] })
    if (p === '/api/agenda/reagendas') return reply({ reagendas: [
      { id_reagenda: 71, id_cita_original: 8, solicitante: 'paciente', estado: 'cancelada', inicio_utc: future, modalidad: 'presencial' },
      { id_reagenda: 72, id_cita_original: 8, solicitante: 'paciente', estado: 'rechazada', inicio_utc: future, modalidad: 'virtual' },
    ] })
    if (p === '/api/agenda/franjas') return reply({ franjas: [] })
    if (p === '/api/agenda/pagos') return reply({ pagos: [] })
    if (p === '/api/v1/actividades/calendario' || p.endsWith('/sesiones')) return reply({ sesiones: [{ id_actividad: 91, nombre: 'Actividad sintética', tipo_programa: 'Curso', modalidad: 'Presencial', fecha: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date()), hora: '10:00:00' }] })
    if (p === '/api/foro/notificaciones/resumen') return reply({ no_leidas: notifications ? 1 : 0 })
    if (p === '/api/foro/notificaciones') return reply({ notificaciones: notifications ? [{ id: 7, tipo: 'publicacion', contenido_id: 19, motivo: 'Motivo sintético de moderación.', creada_en: new Date().toISOString(), leida: false }] : [], siguiente: null })
    if (p === '/api/foro/moderacion/resumen') return reply({ pendientes: 0 })
    if (p === '/api/facebook/posts') return reply({ posts: [{ id: 'sintetica', message: 'Publicación sintética para comparar la superficie.', created_time: new Date().toISOString() }], next_cursor: null })
    if (p === '/api/facebook/pins') return reply([])
    if (p === '/api/v1/workshops' || p.startsWith('/actividades')) return reply([])
    if (p === '/api/foro/etiquetas') return reply({ etiquetas: [] })
    if (p === '/api/foro/publicaciones') return reply({ publicaciones: [], siguiente: null })
    unexpected.push(method + ' ' + p)
    return reply({ detail: 'Ruta no incluida en el fixture visual.' }, 503)
  })
  await page.goto(WEB + '/iniciar-sesion')
  await page.getByLabel('Correo electrónico', { exact: true }).fill(profile.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-sintetica-visual')
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await page.waitForURL(url => url.pathname === '/mi-espacio')
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), dark)
  async function navigate(section) {
    if (section === 'Mi perfil' || section === 'Perfil') {
      await page.getByRole('button', { name: 'Menú de cuenta', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Mi perfil', exact: true }).click()
    } else {
      const nav = page.getByRole('navigation', { name: width < 768 ? 'Menú principal móvil' : 'Menú principal', exact: true })
      await nav.getByRole('button', { name: section, exact: true }).click()
    }
    await page.getByRole('heading', { level: 1, name: section, exact: true }).waitFor()
  }
  async function layout(name, root) {
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth,
      elements: [...document.querySelectorAll('main *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1).slice(0, 8).map(node => ({ tag: node.tagName, class: node.className })) }))
    assert.ok(overflow.width <= overflow.viewport, name + ': sin desbordamiento ' + JSON.stringify(overflow))
    await contrast(root.first())
    if (EVIDENCE) await page.screenshot({ path: path.join(EVIDENCE, `${name}-${dark ? 'oscuro' : 'claro'}-${width}.png`), fullPage: true, animations: 'disabled' })
  }
  return { context, page, errors, unexpected, saves, navigate, layout, emptyNotifications: () => { notifications = false } }
}

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const dark of [false, true]) for (const width of [320, 390, 1440]) {
      const f = await fixture(browser, width, dark)
      const { page, navigate, layout } = f
      await navigate('Diario')
      await page.getByRole('button', { name: 'Comenzar mi registro', exact: true }).click()
      await page.getByRole('heading', { name: 'Contexto y alimento', exact: true }).waitFor()
      await layout('diario-paso1', page.locator('.diary-registration'))
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      await page.getByRole('alert').waitFor()
      await page.getByLabel('Momento del día / Tipo de toma', { exact: true }).selectOption('Comida / Almuerzo')
      await page.getByLabel('¿Qué comiste?', { exact: true }).fill('Registro sintético para probar modo oscuro')
      await page.getByRole('button', { name: 'Volver a mi diario', exact: true }).click()
      const unsaved = page.getByRole('dialog', { name: 'Tienes cambios sin guardar', exact: true })
      await unsaved.waitFor()
      await layout('diario-sin-guardar', unsaved)
      await page.keyboard.press('Escape')
      assert.equal(await page.getByLabel('¿Qué comiste?', { exact: true }).inputValue(), 'Registro sintético para probar modo oscuro')
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      await page.getByRole('group', { name: '¿Qué tanta atención prestaste al comer?', exact: true }).getByRole('button', { name: '4', exact: true }).click()
      await page.getByRole('button', { name: 'Otro', exact: true }).click()
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      await page.getByLabel('¿Qué otra emoción sentiste?', { exact: true }).fill('Agradecimiento sintético')
      await layout('diario-paso2', page.locator('.diary-registration'))
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      const guilt = page.getByRole('group', { name: '¿Experimentaste culpa después de comer?', exact: true })
      assert.equal(await guilt.getByRole('button').count(), 6)
      assert.equal(await guilt.getByRole('slider').count(), 0)
      await guilt.getByRole('button', { name: '5', exact: true }).focus()
      await page.keyboard.press('Enter')
      assert.equal(await guilt.getByRole('button', { name: '5', exact: true }).getAttribute('aria-pressed'), 'true')
      await page.getByRole('button', { name: 'Atrás', exact: true }).click()
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      assert.equal(await guilt.getByRole('button', { name: '5', exact: true }).getAttribute('aria-pressed'), 'true')
      await layout('diario-paso3', page.locator('.diary-registration'))
      await page.getByRole('button', { name: 'Guardar mi registro', exact: true }).click()
      await page.getByText('Fallo simulado: puedes reintentar sin perder respuestas.', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Guardar mi registro', exact: true }).click()
      await page.getByRole('heading', { name: 'Registro guardado', exact: true }).waitFor()
      assert.equal(f.saves[0].solicitud, f.saves[1].solicitud)
      assert.equal(f.saves[1].culpa, 5)
      assert.equal(f.saves[1].atencion, 4)
      assert.equal(f.saves[1].hambre, 3)
      assert.equal(f.saves[1].satisfaccion, 5)
      await layout('diario-guardado', page.locator('.diary'))
      await page.getByRole('button', { name: 'Ver mi historial', exact: true }).click()
      await page.getByRole('heading', { name: 'Historial', exact: true }).waitFor()
      await page.locator('summary').filter({ hasText: 'Todas las fechas' }).click()
      await layout('diario-filtros', page.locator('.diary'))
      await page.keyboard.press('Escape')
      await page.getByLabel('Momento del día', { exact: true }).selectOption('Cena')
      await page.getByRole('heading', { name: 'No hay registros para estos filtros', exact: true }).waitFor()
      await layout('diario-vacio', page.locator('.diary'))
      await page.getByLabel('Momento del día', { exact: true }).selectOption('')
      await page.locator('.diary-history-item').filter({ hasText: 'Registro sintético para probar modo oscuro' }).click()
      await layout('diario-detalle', page.locator('.diary'))
      await page.getByRole('button', { name: 'Editar registro', exact: true }).click()
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      await page.getByRole('button', { name: 'Continuar', exact: true }).click()
      assert.equal(await guilt.getByRole('button', { name: '5', exact: true }).getAttribute('aria-pressed'), 'true')
      await guilt.getByRole('button', { name: '0', exact: true }).click()
      await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
      await page.getByRole('heading', { name: 'Registro actualizado', exact: true }).waitFor()
      assert.equal(f.saves.at(-1).culpa, 0)
      await page.getByRole('button', { name: 'Ver mi historial', exact: true }).click()
      await page.locator('.diary-history-item').filter({ hasText: 'Registro sintético para probar modo oscuro' }).click()
      await page.getByRole('button', { name: 'Eliminar registro', exact: true }).click()
      await page.waitForFunction(() => document.activeElement.id === 'diary-delete-cancel')
      await layout('diario-borrar', page.locator('.diary'))
      assert.notEqual(await page.getByRole('button', { name: 'Conservar registro', exact: true }).evaluate(node => getComputedStyle(node).backgroundColor),
        await page.getByRole('button', { name: 'Sí, eliminar registro', exact: true }).evaluate(node => getComputedStyle(node).backgroundColor))
      await page.getByRole('button', { name: 'Conservar registro', exact: true }).click()
      await page.getByRole('button', { name: 'Eliminar registro', exact: true }).click()
      await page.getByRole('button', { name: 'Sí, eliminar registro', exact: true }).click()
      await page.getByRole('heading', { name: 'Historial', exact: true }).waitFor()

      await navigate('Mi perfil')
      await page.locator('.profile-card').first().waitFor()
      await layout('perfil', page.locator('.patient-profile'))
      await page.getByRole('button', { name: 'Editar perfil', exact: true }).click()
      await layout('perfil-editar', page.locator('.patient-profile'))
      await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
      await page.getByRole('button', { name: 'Cambiar mi contraseña', exact: true }).click()
      await layout('perfil-contrasena', page.locator('.patient-profile'))
      await page.locator('[aria-labelledby="profile-password-title"]').getByRole('button', { name: 'Cancelar', exact: true }).click()
      await page.getByRole('button', { name: 'Eliminar mi cuenta…', exact: true }).click()
      await layout('perfil-confirmacion', page.locator('.patient-profile'))
      await page.getByRole('button', { name: 'Volver', exact: true }).click()
      await page.locator('.google-account-link').getByRole('button', { name: 'Conectar', exact: true }).click()
      await layout('perfil-conexion', page.locator('.patient-profile'))
      await navigate('Agenda')
      await page.locator('.agenda-tabs').waitFor()
      await page.locator('.agenda-workflows-summary').click()
      const badge = page.locator('.agenda-workflow-title .agenda-status').filter({ hasText: 'Cancelada' }).first()
      await badge.waitFor()
      const size = await badge.boundingBox()
      assert.ok(size.width <= 190)
      const row = await badge.locator('..').boundingBox()
      const text = await badge.locator('..').locator('div').first().boundingBox()
      if (width > 600) assert.ok(text.x + text.width <= size.x, 'Fecha no invade estado')
      else { assert.ok(size.y >= text.y + text.height); assert.ok(Math.abs(size.x + size.width / 2 - row.x - row.width / 2) < 2) }
      await layout('agenda-cambios', page.locator('.patient-agenda'))
      await page.getByRole('button', { name: 'Lista', exact: true }).click()
      await layout('agenda-lista', page.locator('.patient-agenda'))

      await navigate('Comunidad')
      await page.getByRole('article').filter({ hasText: 'Publicación sintética para comparar la superficie.' }).waitFor()
      assert.equal(await page.getByText(/Solo lectura\. No compartimos/).count(), 0)
      await page.getByRole('button', { name: 'Notificaciones', exact: true }).click()
      await page.getByText('Motivo: Motivo sintético de moderación.', { exact: true }).waitFor()
      assert.equal(await page.getByText('Los motivos siguientes son privados y solo se muestran a su autor.', { exact: true }).count(), 0)
      await page.keyboard.press('Escape')
      f.emptyNotifications()
      await page.getByRole('button', { name: 'Notificaciones', exact: true }).click()
      assert.equal(await page.getByText('No tienes avisos de moderación.', { exact: true }).count(), 0)
      assert.equal(await page.locator('.enter-title > p').count(), 0)
      assert.deepEqual(f.errors, [])
      assert.deepEqual(f.unexpected, [])
      await f.context.close()
      console.log(`PASS paciente: ${dark ? 'oscuro' : 'claro'}, ${width}px, diario completo/perfil/agenda/avisos/contraste/Inter.`)
    }
    for (const width of [390, 1440]) {
      const f = await fixture(browser, width, true, true)
      await f.navigate('Perfil')
      await f.layout('perfil-profesional', f.page.locator('.professional-dark-theme'))
      await f.page.getByRole('button', { name: 'Notificaciones', exact: true }).click()
      await f.page.getByText('Motivo: Motivo sintético de moderación.', { exact: true }).waitFor()
      assert.equal(await f.page.getByText('Los motivos siguientes son privados y solo se muestran a su autor.', { exact: true }).count(), 0)
      assert.deepEqual(f.errors, [])
      assert.deepEqual(f.unexpected, [])
      await f.context.close()
      console.log(`PASS nutrióloga: perfil/avisos oscuros ${width}px.`)
    }
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
