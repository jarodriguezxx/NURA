const TELEFONO_DIGITOS = 10

const MENSAJE = 'Escribe un teléfono celular de 10 dígitos (por ejemplo: 81-1234-5678).'

/**
 * Normaliza a los 10 dígitos del número: descarta separadores (espacios,
 * guiones, paréntesis) y el prefijo nacional +52 / 52 cuando acompaña.
 */
export function normalizarTelefono(valor) {
  const digitos = String(valor || '').replace(/\D/g, '')
  if (digitos.length === TELEFONO_DIGITOS + 2 && digitos.startsWith('52')) return digitos.slice(2)
  return digitos
}

export function telefonoValido(valor) {
  return normalizarTelefono(valor).length === TELEFONO_DIGITOS
}

export const TELEFONO_MENSAJE = MENSAJE

/** Muestra 10 dígitos como xxx-xxx-xxxx; cualquier otro valor se muestra tal cual. */
export function formatTelefono(valor) {
  const resultado = String(valor ?? '')
  const digitos = normalizarTelefono(resultado)
  if (digitos.length !== TELEFONO_DIGITOS) return resultado
  return `${digitos.slice(0, 3)}-${digitos.slice(3, 6)}-${digitos.slice(6)}`
}
