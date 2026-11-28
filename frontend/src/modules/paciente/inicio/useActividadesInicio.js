import { useEffect, useState } from 'react'
import { fetchWorkshops } from '../../../services/talleres.js'

// Lista única de actividades de la paciente: sirve para las tarjetas del Inicio
// y para las fechas publicadas que se marcan en el calendario del mismo panel.
export function useActividadesInicio(token) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    let activo = true
    let solicitando = false
    async function cargar() {
      if (solicitando) return
      solicitando = true
      try {
        const actividades = await fetchWorkshops(token)
        if (activo) setResult({ token, actividades, error: '' })
      } catch {
        if (activo) setResult({ token, actividades: [], error: 'No pudimos consultar tus actividades.' })
      } finally { solicitando = false }
    }
    cargar()
    return () => { activo = false }
  }, [token])

  const actual = result?.token === token ? result : null
  return {
    actividades: actual?.actividades || [],
    loading: !actual,
    error: actual?.error || '',
  }
}
