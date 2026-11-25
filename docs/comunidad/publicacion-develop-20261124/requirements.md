# Activación local y publicación en develop · 24 nov 2026

## Resultado autorizado
El usuario autoriza encender Docker, respaldar y aplicar la migración de etiquetas,
iniciar NURA y publicar todos los cambios sociales pendientes en GitHub/develop.
Esta autorización sustituye la restricción previa de no iniciar/migrar/publicar.

## Requisitos
1. Solo migrar `auth_db` local en NURApostgres, volumen existente `nura_pgdata`;
   comprobar destino, respaldo completo y restauración aislada antes de aplicar 024.
2. Conservar filas, estados, auditoría, fijadas y secuencias; no sembrar ni editar
   información manual para las pruebas. No restaurar sobre datos actuales.
3. Iniciar frontend/API/Agenda local, sin workers, correos, Google real ni túneles.
4. Publicar sobre develop remoto actualizado, conservar avances del equipo, main y
   social_done intactos. No descartar el trabajo sin commit del original.
5. Excluir credenciales, respaldos, dependencias/builds y datos/documentación operativa
   privada. El usuario aclaró que su compañero controla las credenciales y el
   despliegue: publicar Git y entregar instrucciones, sin intervenir Neon/Vercel aquí.
6. Verificar la base integrada con build/lint/smoke, tests API/PostgreSQL y navegador
   aislado. Documentar fallos reales, decisiones y estado final de los servicios.
