-- Variante de pantalla cuando maintenance_mode está activo: 'maintenance' (contador) o 'outage' (503).
-- Mantiene system_settings.value como boolean para instalaciones donde esa columna es boolean.
BEGIN;

ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS maintenance_variant text NOT NULL DEFAULT 'maintenance';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'system_settings_maintenance_variant_check'
  ) THEN
    ALTER TABLE public.system_settings
      ADD CONSTRAINT system_settings_maintenance_variant_check
      CHECK (maintenance_variant IN ('maintenance', 'outage'));
  END IF;
END
$$;

GRANT UPDATE (value, maintenance_ends_at, maintenance_variant) ON public.system_settings TO authenticated;

COMMIT;
