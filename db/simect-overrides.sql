-- Ediciones locales de instituciones y estudiantes. SIMECT no se modifica:
-- estas filas se aplican encima de lo que devuelve su API. Ejecutar como propietario de la base.
CREATE TABLE IF NOT EXISTS simect_overrides (
  kind TEXT NOT NULL CHECK (kind IN ('institution', 'student')),
  original_key TEXT NOT NULL CHECK (char_length(original_key) BETWEEN 1 AND 200),
  new_key TEXT NOT NULL CHECK (char_length(new_key) BETWEEN 1 AND 200),
  nombres TEXT CHECK (nombres IS NULL OR char_length(nombres) <= 120),
  apellidos TEXT CHECK (apellidos IS NULL OR char_length(apellidos) <= 120),
  updated_by UUID NOT NULL REFERENCES auth_users(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kind, original_key)
);
GRANT SELECT, INSERT, UPDATE ON simect_overrides TO rocas_runtime_app;
