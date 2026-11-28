// Permite abrir la burbuja del asistente desde cualquier parte de la pantalla (por ejemplo, la tarjeta de Inicio)
// sin pasar propiedades por todos los componentes. Vive en su propio archivo para no mezclar funciones con componentes.
export const EVENTO_ABRIR_ASISTENTE = 'nura:abrir-asistente'

export function abrirAsistente() {
  window.dispatchEvent(new Event(EVENTO_ABRIR_ASISTENTE))
}
