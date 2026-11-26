# Publicación de develop: 26 nov 2026

Fuente revisada: 99e1dc774761c2c2f11aa7c27f39393b5e6654e8 (a9f7bc1, 82e7dd5, 99e1dc7). Se conservan los cambios y autores del equipo. Solo interfaz y documentación; sin migraciones ni modificaciones de dependencias.

Incluye decoración del acceso, solicitudes de Agenda compactas, renovación de sesión limitada a interacciones relevantes cada dos minutos, conservación del formulario del Diario al cambiar el token y reorden optimista de fichas con bloqueo durante el guardado y recarga desde el servidor ante error.

Validación previa: lint/build PASS, 15 pruebas Node de Agenda/contraste PASS y smoke de autenticación/cookie/restauración/revocación/perfiles/JWT/CORS PASS. Navegador Edge aislado con APIs simuladas: acceso inválido/válido, recarga/restauración, formulario del Diario conserva el contenido tras avanzar 121 segundos y renovar el token; JWT fuera de almacenamiento persistente PASS. No se guardaron entradas, citas ni pagos, ni se enviaron correos o crearon reuniones reales. El build conserva el aviso de tamaño de chunk mayor de 500 kB.

Destino: proyecto nura del equipo nura-f83c, https://nura-phi-orcin.vercel.app. Preparar con configuración de Producción sin asignar dominio, verificar y luego promover. Registrar el resultado operativo privado fuera de Git. No restablecer túneles ni copiar la base local sobre Neon.

Publicación completada: despliegue dpl_2bGp9TKAdKhNTyJzjTEAWmmzQojH (nura-da9uh1tz5-nura-f83c.vercel.app), READY y promovido al dominio público. Antes de promover: acceso, configuración Google, archivos de interfaz, health de ambas APIs 200 y perfil/citas sin sesión 401 PASS. Registro privado publicacion-20261126-verificada.json.
