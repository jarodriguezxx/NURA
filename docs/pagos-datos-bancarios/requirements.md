# Datos bancarios persistentes para transferencias

## Producto final

La nutrióloga puede consultar, editar y guardar desde **Perfil** los datos que usa para recibir transferencias: banco, titular de la cuenta y CLABE. Los valores se conservan en PostgreSQL asociados a su identidad y los mismos datos alimentan las instrucciones de pago de **Citas** y **Actividades**. No se exponen en perfiles públicos ni a otras profesionales.

## Requisitos

- El formulario de Perfil valida banco y titular no vacíos y CLABE mexicana de 18 dígitos; permite guardar una cuenta incompleta únicamente como borrador de perfil, pero no emitir instrucciones de pago hasta que esté completa y válida.
- Solo la nutrióloga autenticada y activa puede consultar o modificar sus propios datos. Las pacientes reciben los datos únicamente al consultar instrucciones para un pago propio vigente.
- Citas y Actividades leen una única configuración persistente por nutrióloga; dejan de depender de variables `.env` para las transferencias nuevas.
- Al crear una reserva que requiere pago se copia la cuenta vigente en la reserva. Editar Perfil no cambia las instrucciones de pagos ya pendientes ni el historial. La paciente ve esas instrucciones originales y una advertencia destacada si la cuenta cambió después de emitirse; los nuevos pagos usan la cuenta actualizada.
- Tras guardar un cambio, Perfil informa a la nutrióloga que la actualización aplica a pagos nuevos y que las reservas existentes conservan la cuenta anterior. Las pantallas de pago pertinentes muestran claramente que la cuenta fue actualizada y cuál cuenta corresponde a esa reserva.
- Los casos anteriores a la migración que no tengan una copia de datos bancarios no deben mostrar como histórica una cuenta que no se pueda verificar. Deben identificarse de forma explícita y pedir confirmar la información vigente antes de transferir.
- Conservar importe, vencimientos, referencia, comprobantes, estados y permisos de los flujos de pago actuales. No guardar ni mostrar datos bancarios en registros, URLs, perfiles compartidos o contenido público.
- Añadir migraciones aditivas para los almacenes PostgreSQL usados por Actividades y Agenda. No aplicarlas automáticamente al iniciar, ni alterar datos existentes sin respaldo y revisión.
- No añadir notificaciones externas ni transferencias automáticas.

## Criterios de aceptación

- Una actualización en Perfil persiste tras cerrar sesión/reiniciar API y se refleja en las instrucciones de pagos nuevos tanto en Citas como en Actividades.
- Una actualización no cambia la cuenta guardada en una reserva pendiente anterior; esa pantalla advierte del cambio y muestra únicamente la cuenta correspondiente a la reserva.
- Una reserva anterior sin datos históricos verificables no presenta la cuenta actual como si fuera la original y ofrece un aviso claro antes de pagar.
- No autenticada, paciente, profesional inactiva o profesional distinta no puede editar la cuenta bancaria.
- CLABE inválida o datos incompletos no producen instrucciones de pago; otras funciones y flujos de pago conservan su comportamiento.
