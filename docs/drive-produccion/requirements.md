# Drive de NURA en Produccion

- Autorizar el Drive de nuranutricion236@gmail.com para materiales y evidencias mediante OAuth de escritorio con PKCE y drive.file.
- Reutilizar el cliente existente; el proyecto consumidor que Google exige habilitar es 689753066402; no revocar ni sobrescribir la autorizacion de Calendar/Meet.
- El usuario completa el inicio de sesion y el consentimiento. No pedir contrasenas ni tokens en el chat.
- Verificar la cuenta antes de crear o reutilizar la carpeta NURA. Probar solo con un archivo sintetico temporal y retirar unicamente ese archivo al terminar.
- Guardar tokens y configuracion fuera del repositorio con permisos privados. No ejecutar el autorizador antiguo que imprime secretos.
- Publicar las cuatro variables GOOGLE_DRIVE_* como configuracion cifrada de servidor en NURA y DRIVE_MODE=real; verificar primero la subida/descarga protegida.
- Conservar las demas integraciones y datos existentes. No compartir ni borrar archivos previos durante la configuracion.
