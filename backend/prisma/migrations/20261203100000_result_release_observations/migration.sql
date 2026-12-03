ALTER TABLE "results" ADD COLUMN "released_at" TIMESTAMP(3);
ALTER TABLE "results" ADD COLUMN "released_by_id" TEXT;

ALTER TABLE "results"
  ADD CONSTRAINT "results_released_by_id_fkey"
  FOREIGN KEY ("released_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "observations" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "released_at" TIMESTAMP(3),
    "released_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "observations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "observations_student_id_idx" ON "observations"("student_id");

ALTER TABLE "observations"
  ADD CONSTRAINT "observations_student_id_fkey"
  FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "observations"
  ADD CONSTRAINT "observations_recorded_by_id_fkey"
  FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "observations"
  ADD CONSTRAINT "observations_released_by_id_fkey"
  FOREIGN KEY ("released_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
