"""Provisión local explícita; nunca se ejecuta como parte de la autenticación."""


class PatientProvisioningError(ValueError):
    """Diagnóstico seguro, sin datos personales ni detalles de conexión."""


def vincular_paciente(auth, patients, user_id, *, aplicar=False):
    """El llamador conserva ambas transacciones hasta el commit de patients.

    El bloqueo de la cuenta evita eliminarla o cambiar su rol durante la provisión.
    La unicidad en patients protege también frente a escritores SQL externos.
    """
    if type(user_id) is not int or not 1 <= user_id <= 2147483647:
        raise PatientProvisioningError("Indica un identificador de usuario válido.")
    user = auth.execute("""
        SELECT tipo, nombre, correo FROM public.usuario
        WHERE id_usuario = %s FOR SHARE
    """, (user_id,)).fetchone()
    if user is None or str(user[0]).strip().lower() != "paciente":
        raise PatientProvisioningError("La cuenta no existe o no tiene el rol de paciente.")
    if aplicar:
        patients.execute("SELECT pg_advisory_xact_lock(73642, %s)", (user_id,))
    rows = patients.execute(
        "SELECT id_paciente FROM public.paciente WHERE id_usuario = %s LIMIT 2", (user_id,)
    ).fetchall()
    if len(rows) > 1:
        raise PatientProvisioningError("Hay vínculos duplicados; requiere revisión manual. No se modificó ningún paciente.")
    if rows:
        return "vinculado"
    nombre, correo = user[1], user[2]
    if (not isinstance(nombre, str) or not nombre.strip() or len(nombre) > 120
            or not isinstance(correo, str) or not correo.strip() or len(correo) > 100):
        raise PatientProvisioningError("Los datos de la cuenta no caben en el esquema de paciente; revisar sin truncarlos.")
    if not aplicar:
        return "sin_vinculo"
    unique = patients.execute("""
        SELECT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'id_usuario'
            JOIN pg_index i ON i.indexrelid = c.conindid
            WHERE c.conrelid = 'public.paciente'::regclass
              AND c.contype = 'u' AND c.convalidated AND NOT c.condeferrable
              AND c.conkey = ARRAY[a.attnum]::smallint[] AND i.indisvalid
        )
    """).fetchone()[0]
    if not unique:
        raise PatientProvisioningError("Falta la restricción de unicidad. Revisar y aplicar la migración 006 antes de crear el vínculo.")
    row = patients.execute("""
        INSERT INTO public.paciente (id_usuario, nombre, correo)
        VALUES (%s, %s, %s) ON CONFLICT (id_usuario) DO NOTHING RETURNING id_paciente
    """, (user_id, nombre, correo)).fetchone()
    return "creado" if row else "vinculado"
