-- CreateTable
CREATE TABLE "job_stage_history" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_stage_history_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "job_stage_history" ADD CONSTRAINT "job_stage_history_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
