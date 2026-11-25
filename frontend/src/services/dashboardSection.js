export const DASHBOARD_SECTION_PARAM = 'seccion'

export function readDashboardSection(sections, fallback) {
  const value = new URLSearchParams(window.location.search).get(DASHBOARD_SECTION_PARAM)
  return sections.includes(value) ? value : fallback
}

export function writeDashboardSection(section, { clearContext = false } = {}) {
  const url = new URL(window.location.href)
  url.searchParams.set(DASHBOARD_SECTION_PARAM, section)
  if (clearContext) {
    url.searchParams.delete('cita')
    url.searchParams.delete('actividad')
  }
  window.history.pushState(window.history.state, '', url.pathname + url.search + url.hash)
}

export function replaceDashboardSection(section) {
  const url = new URL(window.location.href)
  url.searchParams.set(DASHBOARD_SECTION_PARAM, section)
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
}
