# Periodo de pago de actividades

Crear/Editar actividad muestra Costo y fechas de pago antes de Fechas de la actividad. Para De pago aparecen Inicio de pagos y Fecha limite de pago. Publicado exige ambas desde el formulario; Borrador puede omitir ambas. Gratis no conserva fechas de pago.

Las fechas se guardan y regresan al editar, aparecen en la vista previa y el dossier, y se devuelven en el catalogo. El limite incluye todo el ultimo dia en America/Mazatlan y no puede ser posterior al inicio de la primera sesion, incluidas actividades mixtas. El dia de inicio del curso puede ser tambien el ultimo dia de pago.

Nuevas aprobaciones de pago guardan pago_desde y reserva_pago_hasta como snapshot. Si no hay periodo configurado se conservan las 48 horas del flujo anterior. Editar el curso no cambia reservas ya aprobadas. Antes de la apertura, la paciente ve la fecha y el formulario no permite subir comprobantes; el servidor lo valida tambien. Pedir otro comprobante no extiende un periodo definido. Comprobantes recibidos a tiempo se pueden confirmar despues del cierre. Una reserva vencida libera el lugar segun las reglas existentes.

Migracion aditiva 025_actividades_fechas_pago.sql y Docker 28. Aplicada a auth_db local y Neon despues de respaldos privados validados; sin actualizar registros anteriores. Para otro equipo, respaldar primero y ejecutar desde backend:

```powershell
.\.venv\Scripts\python.exe migrate_fechas_pago.py
.\.venv\Scripts\python.exe migrate_fechas_pago.py --apply
```

Reiniciar la API principal despues de instalar el codigo. La publicacion se realiza desde develop; comprobar primero esta migracion en la base de destino.

Verificacion: lint/build PASS; 25 pruebas de cursos/dossier PASS; actividades_smoke_test.py incluye periodos incompletos/invertidos, primer dia mixto, apertura futura, cierre inclusivo, periodo cerrado, snapshot al editar y reemplazo sin prorroga. Formulario real a 390 y 1440 px: orden de apartados, sin desbordamiento y payload con fechas, usando API simulada. No se hicieron transferencias ni se cambiaron pagos reales.
