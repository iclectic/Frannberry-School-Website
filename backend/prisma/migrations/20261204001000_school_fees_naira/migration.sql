ALTER TABLE "fee_templates" ADD COLUMN "school_id" TEXT;

UPDATE "fee_templates" AS fee
SET "school_id" = class.school_id
FROM "classes" AS class
WHERE fee.class_id = class.id
  AND fee.school_id IS NULL;

UPDATE "fee_templates" AS fee
SET "school_id" = only_school.school_id
FROM (
  SELECT invoice.fee_template_id, MIN(pupil.school_id) AS school_id
  FROM "invoices" AS invoice
  JOIN "student_profiles" AS pupil ON pupil.id = invoice.student_id
  WHERE pupil.school_id IS NOT NULL
  GROUP BY invoice.fee_template_id
  HAVING COUNT(DISTINCT pupil.school_id) = 1
) AS only_school
WHERE fee.id = only_school.fee_template_id
  AND fee.school_id IS NULL;

UPDATE "invoices" AS invoice
SET
  "amount_paid" = ROUND(((invoice.amount_paid / invoice.amount) * 350000)::numeric),
  "amount" = 350000
FROM "fee_templates" AS fee
WHERE invoice.fee_template_id = fee.id
  AND fee.name = 'Spring Term Tuition'
  AND invoice.amount = 2500;

UPDATE "fee_templates"
SET
  "name" = 'Secondary term fee',
  "description" = 'Term fee for Secondary',
  "amount" = 350000
WHERE "name" = 'Spring Term Tuition'
  AND "amount" = 2500;

UPDATE "invoices" AS invoice
SET "amount" = 25000
FROM "fee_templates" AS fee
WHERE invoice.fee_template_id = fee.id
  AND fee.name = 'Science Lab Fee'
  AND invoice.amount = 150;

UPDATE "fee_templates"
SET
  "name" = 'Year 7 science materials',
  "description" = 'Science materials for Year 7A',
  "amount" = 25000
WHERE "name" = 'Science Lab Fee'
  AND "amount" = 150;

INSERT INTO "fee_templates" ("id", "name", "description", "amount", "school_id", "term_id", "due_date", "created_at")
SELECT
  'fee-nursery-term',
  'Nursery term fee',
  'Term fee for Nursery',
  180000,
  school.id,
  (SELECT id FROM "terms" WHERE name = 'Spring Term' LIMIT 1),
  TIMESTAMP '2026-01-15',
  CURRENT_TIMESTAMP
FROM "schools" AS school
WHERE school.phase = 'NURSERY'
  AND NOT EXISTS (SELECT 1 FROM "fee_templates" WHERE id = 'fee-nursery-term');

INSERT INTO "fee_templates" ("id", "name", "description", "amount", "school_id", "term_id", "due_date", "created_at")
SELECT
  'fee-primary-term',
  'Primary term fee',
  'Term fee for Primary',
  250000,
  school.id,
  (SELECT id FROM "terms" WHERE name = 'Spring Term' LIMIT 1),
  TIMESTAMP '2026-01-15',
  CURRENT_TIMESTAMP
FROM "schools" AS school
WHERE school.phase = 'PRIMARY'
  AND NOT EXISTS (SELECT 1 FROM "fee_templates" WHERE id = 'fee-primary-term');

INSERT INTO "invoices" ("id", "invoice_no", "student_id", "fee_template_id", "amount", "amount_paid", "status", "due_date", "issued_at", "updated_at")
SELECT
  'inv-poppy-term',
  'INV-2026-N01',
  pupil.id,
  'fee-nursery-term',
  180000,
  0,
  'UNPAID',
  TIMESTAMP '2026-01-15',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "student_profiles" AS pupil
JOIN "schools" AS school ON school.id = pupil.school_id
WHERE school.phase = 'NURSERY'
  AND pupil.first_name = 'Poppy'
  AND pupil.last_name = 'Smith'
  AND NOT EXISTS (SELECT 1 FROM "invoices" WHERE invoice_no = 'INV-2026-N01');

INSERT INTO "invoices" ("id", "invoice_no", "student_id", "fee_template_id", "amount", "amount_paid", "status", "due_date", "issued_at", "updated_at")
SELECT
  'inv-isla-term',
  'INV-2026-P01',
  pupil.id,
  'fee-primary-term',
  250000,
  100000,
  'PARTIAL',
  TIMESTAMP '2026-01-15',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "student_profiles" AS pupil
JOIN "schools" AS school ON school.id = pupil.school_id
WHERE school.phase = 'PRIMARY'
  AND pupil.first_name = 'Isla'
  AND pupil.last_name = 'Smith'
  AND NOT EXISTS (SELECT 1 FROM "invoices" WHERE invoice_no = 'INV-2026-P01');

ALTER TABLE "fee_templates" ALTER COLUMN "school_id" SET NOT NULL;

CREATE INDEX "fee_templates_school_id_idx" ON "fee_templates"("school_id");

ALTER TABLE "fee_templates"
  ADD CONSTRAINT "fee_templates_school_id_fkey"
  FOREIGN KEY ("school_id") REFERENCES "schools"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
