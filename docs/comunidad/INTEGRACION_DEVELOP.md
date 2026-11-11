# Integración de Comunidad con el develop del equipo · 11 nov 2026

## Resultado
En `NURA-facebook-review`, rama `integracion/facebook-comunidad`, se integra
`origin/develop` **8f518b14c30fc02721a8953f6adad16bd76ddc70** con Comunidad
**c152692e91136099ce272b72ec423e5337300c3f** mediante merge sin reescribir historia.
Primero se publicó únicamente la rama de integración mediante el merge **1038531**.
Después, con nueva autorización explícita del usuario, el resultado **bd435e0** se
publicó en **origin/develop**, avanzándolo desde `8f518b1` por fast-forward, sin
force ni reescritura del historial del equipo. **Main permanece sin cambios.**

## Trabajo del equipo preservado
- Agenda backend/frontend idéntica a develop; no se incorpora la agenda divergente
  de `feature/agenda` en la carpeta original.
- Autenticación y formulario de acceso idénticos a develop: un único login para
  paciente, especialista y Admin. Las pruebas de Comunidad dejan de buscar el
  botón administrativo anterior.
- Cursos/Actividades idénticos a develop: solicitudes, nueve fichas, vista previa,
  chat, orden, palabras clave y recursos; migraciones y ejemplos sin cambios.
- Diario, expediente y política de acceso automático de la única nutrióloga activa
  idénticos a develop. No se vuelve al consentimiento por entrada de la base antigua.
- Reseñas de portada y moderación administrativa conservadas, sin modificaciones.
- Componentes compartidos del equipo, servicios API, dependencias y lockfile sin cambios.

La comparación se realiza contra develop, no contra nuestra base anterior `048fa71`.
En los archivos de convivencia, el delta sobre develop se limita a:
- `backend/app/main.py`: importar y registrar el router de Comunidad, manteniendo Reseñas.
- `frontend/src/modules/admin/pages/AdminDashboard.jsx`: añadir Comunidad sin retirar
  Especialistas ni Reseñas, reutilizando el componente Facebook existente.
- `frontend/src/modules/paciente/pages/Dashboard.jsx`: cambiar Foros a Comunidad y
  pasar el token; conservar Actividades con Cursos/Talleres/Eventos y agenda.
- README y memorias: combinar documentación actual del equipo y Comunidad.

## Pruebas después del merge
| Comprobación | Resultado |
| --- | --- |
| Build y lint frontend | PASS |
| Smoke principal (salud, login, perfiles, JWT, CORS) | PASS |
| Contrato/seguridad Facebook | 35 PASS |
| Integración PostgreSQL de Comunidad | 15 PASS |
| Talleres/cursos actuales, ejecutados dentro de la integración | 23 PASS |
| Diario/expediente/IA simulada, ejecutados dentro de la integración | PASS |
| Reseñas: envío, moderación y publicación junto a Facebook | PASS |
| Edge: login unificado, Reseñas y Actividades junto a Comunidad | PASS |
| Edge: seis iniciales, scroll/reintento, móvil, muro/testimonios | PASS |
| Edge: fijado Admin, límite, nueva sesión y fijada antigua | PASS |
| Agenda: unitarias + PostgreSQL aislado | 109 + 1 PASS |
| Node agenda | 3 PASS |

PostgreSQL se ejecuta en contenedores propios con bases desechables. Meta está
simulado; las sesiones, selección, permisos y consultas a la base son reales.
No se llama a Google real ni se modifica ninguna base clínica del proyecto.
Las pruebas de cursos y diario se ejecutan sin alterar sus archivos del equipo.
Esto no es una auditoría de seguridad ni una validación de cada interacción de UI.

## Respaldo y entorno original
Antes del merge se creó un bundle de todo el historial y parches del estado de
la carpeta original en `%LOCALAPPDATA%\Temp\opencode\nura-unificar-comunidad-20261111`.
Ese directorio también contiene las evidencias sintéticas del navegador; no versionarlo.
No se aborta ni resuelve el merge de la carpeta `NURA` original y no se elimina su stash.
HEAD, working tree e índice de esa carpeta se compararon con el respaldo y siguen
idénticos. El bundle se verificó; servidores de prueba y contenedores propios se retiraron.

## Operación pendiente
- **El código completo está actualizado; la base real no se ha migrado.** Revisar y
  respaldar antes de aplicar las migraciones de reseñas y cursos 011–015 indicadas
  en README y la 008 de Comunidad con `backend/migrate_facebook.py`.
- No ejecutar migraciones por glob: hay prefijos repetidos para dominios distintos.
  La 015 elimina tema/edicion; usar únicamente este código actualizado con ese esquema.
- Crear/configurar la página oficial y token/secreto; verificar Meta real. Guía de
  reunión en `docs/GUIA_FACEBOOK_CLIENTA.md`, operación en `docs/FACEBOOK.md`.
- Mantener las advertencias previas de Vite/bundle y Starlette/httpx como pendientes
  separados; no se actualizan dependencias durante esta integración.
