-- CreateIndex
CREATE INDEX "document_versions_document_id_idx" ON "document_versions"("document_id");

-- CreateIndex
CREATE INDEX "documents_user_id_idx" ON "documents"("user_id");

-- CreateIndex
CREATE INDEX "education_profile_id_idx" ON "education"("profile_id");

-- CreateIndex
CREATE INDEX "experiences_profile_id_idx" ON "experiences"("profile_id");

-- CreateIndex
CREATE INDEX "follow_ups_job_id_idx" ON "follow_ups"("job_id");

-- CreateIndex
CREATE INDEX "interviews_job_id_idx" ON "interviews"("job_id");

-- CreateIndex
CREATE INDEX "job_activities_job_id_idx" ON "job_activities"("job_id");

-- CreateIndex
CREATE INDEX "job_document_links_job_id_idx" ON "job_document_links"("job_id");

-- CreateIndex
CREATE INDEX "job_document_links_document_version_id_idx" ON "job_document_links"("document_version_id");

-- CreateIndex
CREATE INDEX "job_stage_history_job_id_idx" ON "job_stage_history"("job_id");

-- CreateIndex
CREATE INDEX "jobs_user_id_idx" ON "jobs"("user_id");

-- CreateIndex
CREATE INDEX "skills_profile_id_idx" ON "skills"("profile_id");
