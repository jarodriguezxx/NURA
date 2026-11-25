import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')
const css = await source('styles.css')
const palette = Object.fromEntries([...css.match(/\.dark \.nura-community \{([^}]+)\}/)[1]
  .matchAll(/--([\w-]+):\s*(#[\da-f]+);/g)].map(([, name, color]) => [name, color]))
const luminance = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
  .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0)
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)

test('Comunidad oscura: texto, controles y selección con contraste explícito', () => {
  for (const bg of ['community-nav', 'community-panel', 'community-subtle', 'community-field']) {
    for (const fg of ['n-ink', 'n-heading', 'n-muted', 'community-link', 'community-error']) {
      assert.ok(contrast(palette[fg], palette[bg]) >= 4.5, `${fg}/${bg}`)
    }
  }
  for (const bg of ['community-action', 'community-action-hover']) assert.ok(contrast('#ffffff', palette[bg]) >= 4.5, bg)
  assert.ok(contrast(palette['community-selected-text'], palette['community-selected']) >= 4.5)
  assert.ok(contrast(palette['community-success'], palette['community-success-bg']) >= 4.5)
  assert.ok(contrast(palette['community-status-text'], palette['community-status-bg']) >= 4.5)
  assert.ok(contrast(palette['community-tag-text'], palette['community-tag-bg']) >= 4.5)
  assert.ok(contrast(palette['community-control-line'], palette['community-field']) >= 3)
})

test('encabezados accesibles sin banners y cambios de tema limitados a Comunidad', async () => {
  const facebook = await source('components/comunidad/FacebookFeed.jsx')
  const moderation = await source('modules/profesional/gestion/Moderacion.jsx')
  assert.match(facebook, /id="facebook-feed-title" className="sr-only"/)
  assert.ok(!facebook.includes('<header'))
  assert.match(moderation, /<h2 className="sr-only">Moderación del Foro<\/h2>/)
  assert.ok(!moderation.includes('<header'))
  assert.ok(!moderation.includes('!bg-'))
  assert.ok(css.includes('.dark .nura-community .nura-card:not(.nura-popover)'))
  assert.ok(!css.includes('invert('))
  for (const file of ['Foro', 'ModerationActions', 'Reportar', 'ForumTagsManager', 'ContentReports']) {
    const content = await source(`components/comunidad/${file}.jsx`)
    assert.ok(!/text-\[#[\da-f]+\]|bg-\[#[\da-f]+\]/i.test(content), `${file}: usar colores adaptables`)
  }
})
