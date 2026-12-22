-- CC recipients saved with outward register entries created from letters.
-- One CC recipient per line.
ALTER TABLE public."RegisterEntry"
  ADD COLUMN IF NOT EXISTS cc text;
