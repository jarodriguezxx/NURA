const ALFABETO = 'abcdefghijklmnopqrstuvwxyz'

// Enlace de demostración, editable y sin llamadas a Google: sirve para probar el
// flujo local de «Abrir sesión». No crea una reunión real.
export function enlaceMeetDemo() {
  const bytes = new Uint8Array(10)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes)
  else for (let indice = 0; indice < bytes.length; indice += 1) bytes[indice] = Math.floor(Math.random() * 256)
  const codigo = [...bytes].map(byte => ALFABETO[byte % ALFABETO.length]).join('')
  return `https://meet.google.com/${codigo.slice(0, 3)}-${codigo.slice(3, 7)}-${codigo.slice(7)}`
}
