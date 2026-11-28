# Comprobación de la foto superior

1. Abrir Mi perfil → Editar perfil como paciente, o Perfil → Editar mis datos como especialista.
2. Pulsar Cambiar foto y elegir PNG/JPG/WebP válido: al completar la subida, la misma foto debe verse en el botón superior sin recargar.
3. Repetir con otra imagen: también debe reemplazarse arriba aunque ya hubiera foto.
4. Cambiar de sección y recargar: la foto guardada se conserva.
5. Pulsar Quitar foto: el perfil y la cabecera vuelven a mostrar iniciales. Al recargar no debe reaparecer la foto anterior.
6. Si una subida o eliminación falla, debe aparecer el error y la foto guardada anterior mantenerse.

La cabecera obtiene la imagen propia mediante el endpoint autenticado existente. No es una URL pública y no se almacena el JWT en enlaces ni almacenamiento web.
