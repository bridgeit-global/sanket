-- Show the VIP document type as व्हीआयपी when the letter language is Marathi.
-- Only replace the original English seed value so a custom Marathi label is kept.

UPDATE "DocumentTypeMaster"
SET
  label_mr = 'व्हीआयपी',
  updated_at = now()
WHERE code = 'VIP'
  AND label_mr = 'VIP';
