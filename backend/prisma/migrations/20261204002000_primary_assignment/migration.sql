INSERT INTO "assignments" (
  "id", "title", "description", "teacher_id", "class_id", "subject_id", "term_id",
  "status", "due_date", "max_score", "created_at", "updated_at"
)
SELECT
  'asg-year3-place-value',
  'Place value practice',
  'Show the value of each digit in a three-digit number.',
  picked.teacher_id,
  picked.class_id,
  picked.subject_id,
  (SELECT id FROM "terms" WHERE name = 'Spring Term' LIMIT 1),
  'PUBLISHED',
  TIMESTAMP '2026-03-20',
  20,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  SELECT teacher.id AS teacher_id, class.id AS class_id, subject.id AS subject_id
  FROM "classes" AS class
  JOIN "schools" AS school ON school.id = class.school_id AND school.phase = 'PRIMARY'
  JOIN "class_subject_teachers" AS taught ON taught.class_id = class.id
  JOIN "teacher_profiles" AS teacher ON teacher.id = taught.teacher_id
  JOIN "subjects" AS subject ON subject.id = taught.subject_id AND subject.name = 'Mathematics'
  WHERE class.name = 'Year 3'
  LIMIT 1
) AS picked
WHERE NOT EXISTS (SELECT 1 FROM "assignments" WHERE title = 'Place value practice');
