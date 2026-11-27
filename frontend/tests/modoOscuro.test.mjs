import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')
const css = await source('styles.css')
const luminance = hex => {
  if (hex.length === 4) hex = '#' + [...hex.slice(1)].map(char => char + char).join('')
  return hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0)
}
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05)

test('paleta de interfaz: texto >=4.5:1 y borde de campos >=3:1 en ambos temas', () => {
  for (const selector of [':root', '.dark']) {
    const block = css.match(new RegExp(selector.replace('.', '\\.') + ' \\{([^}]+)\\}'))[1]
    const palette = Object.fromEntries([...block.matchAll(/--ui-([\w-]+):\s*(#[\da-f]+);/g)].map(([, key, value]) => [key, value]))
    for (const bg of ['surface', 'raised', 'field']) {
      for (const fg of ['text', 'heading', 'muted', 'link', 'danger']) assert.ok(contrast(palette[fg], palette[bg]) >= 4.5, `${selector} ${fg}/${bg}`)
    }
    for (const bg of ['primary', 'primary-hover']) assert.ok(contrast('#fff', palette[bg]) >= 4.5)
    assert.ok(contrast(palette['selected-text'], palette.selected) >= 4.5)
    assert.ok(contrast(palette['control-line'], palette.field) >= 3)
  }
})

test('culpa conserva 0–5 y atención 1–5 con selección accesible; otras escalas no cambian', async () => {
  const form = await source('modules/paciente/pages/HungerEmotionsDiary.jsx')
  assert.match(form, /<NumberChoices title="¿Experimentaste culpa después de comer\?"[\s\S]*?min=\{0\} max=\{5\}/)
  assert.match(form, /<NumberChoices title="¿Qué tanta atención prestaste al comer\?"[\s\S]*?min=\{1\} max=\{5\}/)
  assert.match(form, /aria-pressed=\{value === level\}/)
  assert.equal((form.match(/<Scale title=/g) || []).length, 2)
  assert.ok(!form.includes('con cariño'))
})

test('borrado conserva acción segura secundaria y confirmación principal', async () => {
  const history = await source('modules/paciente/diario/DiaryHistory.jsx')
  assert.match(history, /id="diary-delete-cancel"[^\n]*className="diary-secondary"/)
  assert.match(history, /className="diary-primary"[^\n]*onDelete\(seleccionada.id\)/)
  assert.match(history, /if \(confirming\) document.getElementById\('diary-delete-cancel'\)\?\.focus\(\)/)
})

test('títulos/acciones permanecen; textos solicitados fuera de la interfaz', async () => {
  const layout = await source('components/DashboardLayout.jsx')
  assert.match(layout, /<h1 ref=\{heading\}/)
  assert.ok(layout.includes('{headerActions}'))
  assert.ok(!layout.includes('{description}'))
  const notifications = await source('components/comunidad/ForumNotifications.jsx')
  assert.ok(!notifications.includes('Los motivos siguientes'))
  assert.ok(!notifications.includes('No tienes avisos de moderación'))
  assert.ok(notifications.includes('{item.motivo}'))
  assert.ok(!(await source('components/comunidad/FacebookFeed.jsx')).includes('Solo lectura.'))
  const login = await source('modules/autenticacion/pages/LoginPage.jsx')
  for (const removed of ['Entrar te toma', 'login-promise', 'login-principles', 'TU ESPACIO, SIEMPRE CONTIGO']) assert.ok(!login.includes(removed))
  assert.ok(login.includes('<BrandLogo decorative />'))
})

test('estado compacto se limita a cambios del paciente y se centra en móvil', async () => {
  const agenda = await source('modules/paciente/agenda/agenda.css')
  assert.match(agenda, /\.patient-agenda \.agenda-workflow-title > \.agenda-status \{ width: auto;/)
  assert.match(agenda, /\.patient-agenda \.agenda-workflow-title > \.agenda-status \{ justify-self: center;/)
  assert.match(agenda, /\.agenda-status \{ display: flex; width: 100%;/)
})
