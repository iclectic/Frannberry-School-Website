CREATE TABLE "safeguarding_notes" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safeguarding_notes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "safeguarding_notes_student_id_idx" ON "safeguarding_notes"("student_id");

ALTER TABLE "safeguarding_notes"
  ADD CONSTRAINT "safeguarding_notes_student_id_fkey"
  FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "safeguarding_notes"
  ADD CONSTRAINT "safeguarding_notes_recorded_by_id_fkey"
  FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "collection_permissions" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "adult_name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "phone" TEXT,
    "added_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_permissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "collection_permissions_student_id_idx" ON "collection_permissions"("student_id");

ALTER TABLE "collection_permissions"
  ADD CONSTRAINT "collection_permissions_student_id_fkey"
  FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "collection_permissions"
  ADD CONSTRAINT "collection_permissions_added_by_id_fkey"
  FOREIGN KEY ("added_by_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
