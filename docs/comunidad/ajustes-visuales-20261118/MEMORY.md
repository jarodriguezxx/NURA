# Ajustes de Foro y tema

- Encabezado compacto y popovers opacos sin alterar las demás tarjetas.
- `ThemeProvider` es la única autoridad del tema; `ThemeToggle` solo lo consume.
  No aplicar tema al montar un menú. Público claro; panel recuerda el navegador,
  no cuentas. No borrar preferencia al salir ni guardar JWT/contraseñas con el tema.
- Aprobar/restaurar omiten motivo; conservarlo obligatorio para las otras acciones.
  Motivo nulo en auditoría significa que no se pidió, nunca sustituirlo por texto ficticio.
- 023 aplicada tras respaldo/restauración privados verificados en
  `nura-foro-023-respaldo-20261118-144011-316142` (temporal externo). Filas/secuencias
  intactas incluso tras comprobar HTTP; no repetir migración al arrancar.
- Build/lint/smoke, 35 Facebook, 7 Node y 48 integración PostgreSQL con cinco scripts
  Edge PASS, sin omisiones; regresión de cursos/PDF, Actividades/pagos, diario/reseñas incluida.
- API principal reiniciada; proyecto activo en 5173/8000/8001, workers apagados.
- Publicación posterior autorizada a `social_done`, desde develop actualizado y sin tocar la instalación original: ver `../SOCIAL_DONE.md`. Preservar los cambios/documentos locales previos.
