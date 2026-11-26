# Tareas

- [x] Reutilizar decoración del acceso y retirar FloatingBubbles de Registro.
- [x] Unificar fondo y vista móvil, conservando encabezado/formulario accesibles.
- [x] Lint/build y navegador con validación y envío simulado.
- [x] Publicar y comprobar Registro en el dominio público.

Comprobaciones: lint/build PASS. Edge: acceso y registro a 320/390/680/1024/1360/1837 px (12 vistas), sin círculos, crema uniforme, ilustraciones sin superposición ni desbordamiento. Móvil con encabezado principal visible y formulario primero. Validaciones vacío/contraseñas distintas, mostrar/ocultar ambas claves y registro exitoso con API simulada PASS; sin cuentas reales. Estilos botánicos extraídos al componente compartido para que ambas páginas reciban el mismo diseño. Sin migraciones.

Publicada el 26 nov: fuente 51f8ff0, despliegue dpl_87bRdhV6779ezefAZtWfeZYxX1DU, READY y promovido al dominio público. Registro/acceso/recursos/API/Google 200 y perfil sin sesión 401 PASS. Registro operativo privado publicacion-registro-floral-verificada.json, fuera de Git.
