# NURA

Plataforma de acompañamiento nutricional y psicológico. El avance actual incluye la interfaz de acceso y la infraestructura Agent-Native; los módulos por perfil están preparados para desarrollo posterior.

## Ejecutar en Windows (PowerShell)

Requiere Node.js 22.22.0 o superior y pnpm 10.14.0.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
pnpm.cmd install
pnpm.cmd dev
```

Abrir la dirección indicada en la terminal (actualmente http://localhost:8080). Un solo comando inicia interfaz y servidor. La configuración de Vite incluye la corrección para secure-json-parse.

## Organización

```text
app/                           Interfaz React
  routes/_index.tsx            Ruta / y metadatos; delega en LoginPage
  modules/
    autenticacion/pages/       Pantalla de acceso existente
    paciente/                  Funcionalidades del paciente (pendiente)
    nutriologo/                Funcionalidades del nutriólogo (pendiente)
    psicologo/                 Funcionalidades del psicólogo (pendiente)
  components/                  UI y layouts compartidos
  hooks/                       Hooks compartidos
  lib/                         Utilidades compartidas
server/                        Backend Nitro / Agent-Native
  modules/
    autenticacion/             Guard de autenticación existente
    paciente/                  Lógica del paciente (pendiente)
    nutriologo/                Lógica del nutriólogo (pendiente)
    psicologo/                 Lógica del psicólogo (pendiente)
  middleware/                  Entradas de middleware descubiertas por el framework
  plugins/                     Configuración e integración del framework
  routes/                      Entradas HTTP y renderizado
  db.ts                        Cliente de datos compartido
actions/                      Operaciones de la UI y del agente
drizzle/                      Esquemas y migraciones
```

Dentro de cada perfil, crear pages/components/hooks en la interfaz y services/repositories/schemas en el servidor conforme exista código. Los README de cada módulo indican su responsabilidad. Una carpeta por perfil no implementa autorización; cada operación deberá verificar sus permisos en el servidor.

Mantener app/routes, server/routes, server/middleware, server/plugins y actions en sus ubicaciones actuales para que el framework siga descubriéndolos. No se requiere una carpeta frontend ni un backend Python adicional para ejecutar esta rama.

La pantalla NURA conserva el avance original: el envío del formulario todavía no valida credenciales. La sesión local del framework es un flujo separado. Esta reorganización no implementa registro, recuperación ni módulos clínicos.

## Verificación

```powershell
pnpm.cmd typecheck
pnpm.cmd agent-native:doctor
```