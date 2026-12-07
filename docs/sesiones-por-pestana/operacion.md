# Verificacion y uso

Tras publicar frontend y API juntos, recargar y volver a entrar una vez en cada pestana. La cookie compartida de versiones anteriores no se reutiliza para un contexto nuevo.

1. Abrir dos pestanas en el mismo perfil de navegador.
2. Acceder como paciente en una y como profesional en otra.
3. Alternar, usar ambas y recargar: cada una conserva su cuenta.
4. Cerrar sesion de una; recargar la otra y comprobar que sigue abierta.

No requiere migraciones ni modifica roles/permisos. Cinco minutos de inactividad y revocacion existentes se mantienen. sessionStorage guarda solo el UUID del contexto, nunca JWT ni cookie ni credenciales.

Si el navegador bloquea sessionStorage, el aislamiento se mantiene en memoria, pero sera necesario iniciar sesion al recargar. Una pestana duplicada comparte inicialmente la misma sesion; un nuevo login crea su propio contexto sin alterar la original.
