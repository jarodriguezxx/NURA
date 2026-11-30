import { useEffect, useState } from 'react'
import TalleresAdmin from './TalleresAdmin.jsx'

export default function GestionTalleres({ token, actividadInicial = null }) {
  // La actividad abierta desde el Inicio se consume una sola vez: cambiar de
  // filtro no debe volver a abrir el detalle.
  const [inicial, setInicial] = useState(actividadInicial)
  useEffect(() => { if (inicial) setInicial(null) }, [inicial])

  return (
    <div className="space-y-5">
      <TalleresAdmin token={token} idInicial={inicial} />
    </div>
  )
}
