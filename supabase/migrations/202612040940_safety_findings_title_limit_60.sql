ALTER TABLE public.safety_findings
  DROP CONSTRAINT IF EXISTS safety_findings_title_length;

ALTER TABLE public.safety_findings
  ADD CONSTRAINT safety_findings_title_length
  CHECK (char_length(title) <= 60) NOT VALID;
