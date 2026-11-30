import { useEffect, useState } from 'react'
import { fetchWorkshops } from '../../../services/talleres.js'

// Lista única de actividades de la paciente: sirve para las tarjetas del Inicio,
// los avisos de pago y las fechas publicadas que se marcan en el calendario.
// `refrescar` se activa solo mientras Inicio está visible.
export function useActividadesInicio(token, refrescar = false) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    let activo = true
    let solicitando = false
    async function cargar(silencioso = false) {
      if (solicitando) return
      solicitando = true
      try {
        const actividades = await fetchWorkshops(token)
        if (activo) setResult({ token, actividades, error: '' })
      } catch {
        // Un refresco fallido no debe borrar los avisos que ya estaban visibles.
        if (activo && !silencioso) setResult({ token, actividades: [], error: 'No pudimos consultar tus actividades.' })
      } finally { solicitando = false }
    }
    void cargar()
    if (!refrescar) return () => { activo = false }

    function alVolver() { if (document.visibilityState === 'visible') void cargar(true) }
    const interval = window.setInterval(alVolver, 30_000)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      activo = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [token, refrescar])

  const actual = result?.token === token ? result : null
  return {
    actividades: actual?.actividades || [],
    loading: !actual,
    error: actual?.error || '',
  }
}
