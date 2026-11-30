-- Nota corta opcional tomada en piso (dictado por voz o texto) para recordar el detalle
-- de la foto y prellenar la descripción del hallazgo al llegar a la PC.

ALTER TABLE public.safety_captures
  ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT ''
  CHECK (char_length(note) <= 240);
