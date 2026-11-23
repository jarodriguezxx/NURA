# Borrar notas de expediente
- Boton Borrar nota para la nutriologa activa que es autora de la nota, tanto en una cita como en notas generales/historicas.
- Confirmacion con fecha y texto de la nota. Cancelar/Escape no escribe; carga y error visibles, sin reintentos automaticos.
- DELETE /pacientes/{user_id}/notas/{id_nota} valida rol, paciente/expediente y autora en servidor; no confiar en IDs o permiso de React. Ausente/ajena devuelve 404.
- Borrado logico por eliminada_en: dejar de listar y contar, excluir de nuevos resumenes IA, conservar tombstone/idempotencia sin resucitar por reenvio del mismo UUID.
- Respuesta idempotente para DELETE repetido de la propia nota. No eliminar citas, expedientes ni notas de otros pacientes/autoras.
- Migracion aditiva patients_db con respaldo local/Neon. No borrar notas reales durante las pruebas.
