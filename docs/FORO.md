# Foro de Comunidad

## Uso y audiencia
- Paciente: **Mi espacio → Comunidad → Foro**.
- Especialista activa: **Comunidad → Foro**. Facebook aparece primero. Solo la
  nutrióloga activa tiene además **Comunidad → Moderación**.
- Es un foro común para pacientes y especialistas activas autenticadas. No es público,
  una conversación individual ni un grupo/cohorte con miembros limitados. El nombre
  **Foro** no elimina la autenticación. Evitar datos clínicos o de terceros.
- Publicaciones, edición de las propias, comentarios y apoyos se guardan en PostgreSQL.
  Los nombres se obtienen del perfil actual, respetando pseudónimo si está elegido;
  este no garantiza anonimato. No se envía el contenido a Facebook.
- Testimonios se retiró de Comunidad. Reportes y moderación son persistentes.
  Las reseñas de portada/Admin son independientes y se conservan. No se añaden
  adjuntos, borrado físico ni edición de comentarios.

## Base existente
Respaldar y comprobar primero el destino de `DB_NAME` y la configuración privada.
Desde `backend`:

```powershell
.\.venv\Scripts\python.exe migrate_moderacion.py
```

Aplica 008, 016 y 017 **en una transacción**: crea tablas `foro_*`, estados/versiones,
reportes/auditoría y amplía la auditoría de Facebook. El alias `migrate_foro.py` aplica
exactamente el mismo plan. No modifica usuarios ni contenido previo o bases de agenda.
Es repetible; no borra el volumen ni ejecuta todas las migraciones por glob.
Los bootstrap nuevos son `docker-init/19-comunidad-foro.sql` y `20-foro-moderacion.sql`.

Fijadas: Admin y nutrióloga activa pueden modificar hasta tres globales. `actor_id`
y `actor_rol` distinguen ambos tipos de cuenta; `admin_id` histórico se conserva y
queda nulo en los nuevos eventos de nutrióloga. Es un permiso de NURA, no de Meta.

## API y límites
Todas las rutas exigen JWT y cuenta persistente; no hay fallback de ejemplos en modo demo.
- `GET /api/foro/publicaciones?antes=<id>&limite=20`: `{publicaciones, siguiente}`.
- `POST /api/foro/publicaciones`: `{texto, etiqueta}`; devuelve publicación (201).
- `PATCH /api/foro/publicaciones/{id}`: mismo cuerpo, exclusivamente su autor.
- `GET .../{id}/comentarios?despues=<id>&limite=30`: `{comentarios, siguiente}`.
- `POST .../{id}/comentarios`: `{texto}` (201).
- `POST/DELETE .../{id}/apoyo`: activar/retirar, idempotente por cuenta.

## Reportes y moderación
- En una publicación/comentario: **Opciones → Reportar**. Motivo obligatorio;
  explicación hasta 500 caracteres, obligatoria para Otro. No ocultar automáticamente.
- Un reporte pendiente por persona/contenido, sin publicar identidad de quien reportó.
  La bandeja tampoco devuelve correos/IDs de reportantes. Texto y versión reportados
  se guardan para comparar con el texto actual si se editó después.
- Nutrióloga activa: **Moderación → Pendientes / Ocultos / Retirados**. Cada tarjeta
  ofrece mantener, ocultar, retirar o restaurar según el estado, con motivo obligatorio.
  Una decisión cierra todos los reportes pendientes de ese contenido en una transacción.
- Desde el propio Foro puede **Moderar publicación/comentario** sin reporte previo.
  No puede editar palabras ajenas; ni Admin ni psicóloga reciben permisos de moderación.
- Ocultar/retirar impide lecturas e interacciones nuevas por las rutas normales, también
  comentarios de una publicación oculta. Restaurar el padre no restaura comentarios
  ocultados individualmente. Una copia ya mostrada en un navegador no se puede revocar:
  no hay actualización en tiempo real; actualizar la vista para reflejar decisiones.
- Retirar es lógico y reversible para corregir errores, no un borrado físico.
  Se guardan actor, fecha, motivo y estados; el control de versión rechaza decisiones
  desactualizadas con 409. No se implementa purga automática: definir retención antes
  de producción, incluyendo texto reportado y backups. El borrado de cuentas mantiene
  la cascada existente de su contenido; si se elimina una cuenta moderadora, la auditoría
  conserva el evento con actor nulo.
- No se añaden sanciones de cuenta, IA, emails ni moderación de Facebook.

Rutas (tipo = `publicacion` o `comentario`, siempre con sesión):
- `POST /api/foro/reportes/{tipo}/{id}`: `{motivo, detalle}`; recibo sin identidad ni conteos.
- Solo nutrióloga: `GET /api/foro/moderacion/resumen`, `/reportes?antes=...&limite=20`,
  `/contenidos?estado=Oculto|Retirado&antes=...&limite=20` y `/{tipo}/{id}`.
- `POST /api/foro/moderacion/{tipo}/{id}`: `{accion, motivo, version}`.
  Acciones `mantener`, `ocultar`, `retirar`, `restaurar`.
- Máximo 50 resultados/página, 10 reportes/minuto por cuenta, 120 lecturas y 30
  decisiones/minuto por moderadora/proceso; no son límites distribuidos.

Máximo 50 elementos por página; texto 3–1200 y comentarios 2–600 caracteres.
Autoría y rol se comprueban en servidor, no se aceptan como campos del cliente.
La salida no incluye IDs de usuario, correos ni datos de perfil privados; `propia`
permite mostrar edición sin comparar nombres. React muestra texto sin ejecutar HTML.
120 peticiones/minuto y 30 escrituras/minuto por cuenta/proceso; no es un limitador
distribuido ni una garantía de producción. No hay actualización en tiempo real:
usar **Actualizar Foro** o volver a entrar para consultar nuevas publicaciones.
Si un envío agota el tiempo, comprobar el Foro antes de repetirlo: la creación no
dispone de idempotencia entre reintentos de red. Los apoyos sí son idempotentes.

## Pruebas
Desde `backend`: `smoke_test.py`, `facebook_smoke_test.py` y `facebook_postgres_test.py`.
La integración crea su propio contenedor/base `nura_auth_test_*`; no toca datos locales.
Incluye cursos, diario, permisos y persistencia entre conexiones/procesos/sesiones.
Para navegador seguir los puertos de [FACEBOOK.md](FACEBOOK.md); la integración ejecuta
`frontend/tests/facebook.browser.cjs`, `foro.browser.cjs` y `moderacion.browser.cjs` con Edge.
El navegador del Foro requiere PostgreSQL de prueba, no AUTH_MODE=demo.
