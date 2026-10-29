# Cuenta local de especialista para el equipo

Cada compañero debe tener PostgreSQL iniciado y su backend/.env configurado con sus propias credenciales. Desde la raíz de NURA:

```powershell
cd C:\NURA\NURA
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\seed_demo.py --local-demo
```

Después, abrir http://localhost:5173/iniciar-sesion y usar el formulario de correo y contraseña:

- Correo: `nutriologa@nura.com`
- Contraseña pública de prueba: `demo123`
- Rol: Nutrióloga

Esta cuenta se crea en la tabla usuario de PostgreSQL; no requiere cambiar AUTH_MODE a demo. La contraseña se guarda con Argon2, igual que en el registro normal. No se debe usar para un despliegue público ni con información real. No usa ni publica la contraseña de PostgreSQL.

El script solo admite conexiones locales (localhost, 127.0.0.1 o ::1), exige --local-demo y nunca se ejecuta automáticamente al arrancar NURA. Puede repetirse: si el correo ya existe, no cambia su nombre, contraseña ni rol, aunque la cuenta existente sea paciente. En ese caso, las credenciales anteriores siguen vigentes y se debe revisar la cuenta con el responsable del equipo; el script no eleva permisos de usuarios existentes.

Compartir el script no sincroniza los datos: cada compañero lo ejecuta en su propia base. Si cambia el puerto local, ajustar DB_PORT en backend/.env. La configuración predeterminada del proyecto usa 5433.

Verificación automatizada: backend/seed_demo_test.py necesita una base temporal con nombre nura_auth_test_*, configurada por las variables DB_*. Comprueba el hash, el acceso y el rol, ejecución repetida, conservación de una cuenta existente y rechazo de una base remota. Nunca ejecutar esa prueba sobre auth_db.
