ALTER TABLE "conference_slots" ADD COLUMN "school_id" TEXT;

UPDATE "conference_slots" AS slot
SET "school_id" = only_school.school_id
FROM (
  SELECT taught.teacher_id, MIN(class.school_id) AS school_id
  FROM "class_subject_teachers" AS taught
  JOIN "classes" AS class ON class.id = taught.class_id
  GROUP BY taught.teacher_id
  HAVING COUNT(DISTINCT class.school_id) = 1
) AS only_school
WHERE slot.teacher_id = only_school.teacher_id
  AND slot.school_id IS NULL;

INSERT INTO "conference_slots" (
  "id", "teacher_id", "school_id", "date", "start_time", "end_time", "location", "status", "created_at", "updated_at"
)
SELECT
  'slot-' || school.phase || '-dec10',
  picked.teacher_id,
  school.id,
  DATE '2026-12-10',
  '15:00',
  '15:15',
  school.name || ' office',
  'AVAILABLE',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "schools" AS school
JOIN LATERAL (
  SELECT teacher.id AS teacher_id
  FROM "teacher_profiles" AS teacher
  JOIN "class_subject_teachers" AS taught ON taught.teacher_id = teacher.id
  JOIN "classes" AS class ON class.id = taught.class_id
  WHERE class.school_id = school.id
  GROUP BY teacher.id
  ORDER BY teacher.id
  LIMIT 1
) AS picked ON true
WHERE NOT EXISTS (
  SELECT 1 FROM "conference_slots" AS existing
  WHERE existing.teacher_id = picked.teacher_id
    AND existing.date = DATE '2026-12-10'
    AND existing.start_time = '15:00'
);

DELETE FROM "conference_slots" WHERE "school_id" IS NULL;

ALTER TABLE "conference_slots" ALTER COLUMN "school_id" SET NOT NULL;

CREATE INDEX "conference_slots_school_id_idx" ON "conference_slots"("school_id");

ALTER TABLE "conference_slots"
  ADD CONSTRAINT "conference_slots_school_id_fkey"
  FOREIGN KEY ("school_id") REFERENCES "schools"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
