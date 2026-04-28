"use client";

import { InterviewTracker } from "@/components/interview-tracker";
import { FollowUpTracker } from "@/components/follow-up-tracker";
import { ActivityTimeline } from "@/components/activity-timeline";
import { ResumeGenerator } from "@/components/resume-generator";
import { CoverLetterGenerator } from "@/components/cover-letter-generator";
import { JobOutcomeSection } from "@/components/job-outcome-section";
import { CompanyResearchSection } from "@/components/company-research-section";
import { InterviewPrepNotesSection } from "@/components/interview-prep-notes-section";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Loader2,
  ArrowLeft,
  Save,
  Download,
  Link2,
  Unlink2,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StageSelector, STAGES, type Stage } from "@/components/stage-selector";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Job {
  id: string;
  title: string;
  company: string;
  location: string | null;
  stage: string;
  priority: boolean;
  deadline: string | null;
  appliedAt: string | null;
  description: string | null;
  compensation: string | null;
  notes: string | null;
  recruiterNotes: string | null;
  source: string | null;
  isRemote: boolean;
  experienceLevel: string | null;
  stageChangedAt: string | null;
  createdAt: string;
  updatedAt: string;
  outcomeAt: string | null;
  outcome: string | null;
  outcomeNotes: string | null;
  companyResearchNotes: string | null;
  interviewPrepNotes: string | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const SOURCES = ["LinkedIn", "Indeed", "Referral", "Company Website", "Other"] as const;
const EXPERIENCE_LEVELS = ["Entry", "Mid", "Senior", "Lead"] as const;

// ---------------------------------------------------------------------------
// Form schemas
// ---------------------------------------------------------------------------
const overviewSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
  stage: z.enum(STAGES),
  priority: z.boolean(),
  source: z.enum(SOURCES).or(z.literal("")).optional(),
  isRemote: z.boolean(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).or(z.literal("")).optional(),
  compensation: z.string().max(200).optional(),
  appliedAt: z.string().optional(),
  deadline: z.string().optional(),
});

const notesSchema = z.object({
  notes: z.string().optional(),
  recruiterNotes: z.string().optional(),
});

type OverviewFormValues = z.infer<typeof overviewSchema>;
type NotesFormValues = z.infer<typeof notesSchema>;

// ---------------------------------------------------------------------------
// Helper — format DateTime string to date input value (YYYY-MM-DD)
// ---------------------------------------------------------------------------
function toDateInput(value: string | null): string {
  if (!value) return "";
  return new Date(value).toISOString().split("T")[0];
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingOverview, setIsSavingOverview] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isSavingDescription, setIsSavingDescription] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [hasProfile, setHasProfile] = useState(false);
  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0);

  const overviewForm = useForm<OverviewFormValues>({
    resolver: zodResolver(overviewSchema),
    defaultValues: {
      title: "",
      company: "",
      location: "",
      stage: "Interested",
      priority: false,
      source: "",
      isRemote: false,
      experienceLevel: "",
      compensation: "",
      appliedAt: "",
      deadline: "",
    },
  });

  const notesForm = useForm<NotesFormValues>({
    resolver: zodResolver(notesSchema),
    defaultValues: {
      notes: "",
      recruiterNotes: "",
    },
  });

  // ---------------------------------------------------------------------------
  // Load job on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    async function loadJob() {
      try {
        const res = await fetch(`/api/jobs/${params.id}`);
        if (!res.ok) {
          toast.error("Job not found.");
          router.push("/dashboard");
          return;
        }
        const data = await res.json();
        const j: Job = data.job;
        setJob(j);
        setJobDescription(j.description ?? "");

        const [profileRes, expRes] = await Promise.all([
          fetch("/api/profile"),
          fetch("/api/profile/experiences"),
        ]);
        if (profileRes.ok && expRes.ok) {
          const profileData = await profileRes.json();
          const expData = await expRes.json();
          const hasName = !!(profileData.profile?.firstName || profileData.profile?.lastName);
          const hasExperience = (expData.experiences ?? []).length > 0;
          setHasProfile(hasName && hasExperience);
        }

        overviewForm.reset({
          title: j.title,
          company: j.company,
          location: j.location ?? "",
          stage: j.stage as Stage,
          priority: j.priority,
          source: (j.source as (typeof SOURCES)[number]) ?? "",
          isRemote: j.isRemote,
          experienceLevel: (j.experienceLevel as (typeof EXPERIENCE_LEVELS)[number]) ?? "",
          compensation: j.compensation ?? "",
          appliedAt: toDateInput(j.appliedAt),
          deadline: toDateInput(j.deadline),
        });

        notesForm.reset({
          notes: j.notes ?? "",
          recruiterNotes: j.recruiterNotes ?? "",
        });
      } catch {
        toast.error("Unable to load job.");
      } finally {
        setIsLoading(false);
      }
    }
    loadJob();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  function handleStageChange(updatedJob: { stage: string; [key: string]: unknown }) {
    setJob((prev) => (prev ? { ...prev, stage: updatedJob.stage } : prev));
    overviewForm.setValue("stage", updatedJob.stage as Stage);
    setTimeout(() => setTimelineRefreshKey((k) => k + 1), 300);
  }

  function handleOutcomeChange(updated: {
    stage: string;
    outcome: string | null;
    outcomeNotes: string | null;
    outcomeAt: string | null;
  }) {
    setJob((prev) =>
      prev
        ? {
            ...prev,
            stage: updated.stage,
            outcome: updated.outcome,
            outcomeNotes: updated.outcomeNotes,
            outcomeAt: updated.outcomeAt,
          }
        : prev
    );
    overviewForm.setValue("stage", updated.stage as Stage);
    setTimeout(() => setTimelineRefreshKey((k) => k + 1), 300);
  }

  // ---------------------------------------------------------------------------
  // Save overview
  // ---------------------------------------------------------------------------
  async function onSaveOverview(values: OverviewFormValues) {
    setIsSavingOverview(true);
    try {
      const res = await fetch(`/api/jobs/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: values.title,
          company: values.company,
          location: values.location || null,
          stage: values.stage,
          priority: values.priority,
          source: values.source || null,
          isRemote: values.isRemote,
          experienceLevel: values.experienceLevel || null,
          compensation: values.compensation || null,
          appliedAt: values.appliedAt || null,
          deadline: values.deadline || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save overview.");
        return;
      }
      setJob(data.job);
      toast.success("Overview saved.");
      setTimeout(() => setTimelineRefreshKey((k) => k + 1), 300);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingOverview(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Save description (standalone — lives on Overview tab)
  // ---------------------------------------------------------------------------
  async function saveDescription() {
    setIsSavingDescription(true);
    try {
      const res = await fetch(`/api/jobs/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: jobDescription || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save description.");
        return;
      }
      setJob(data.job);
      toast.success("Description saved.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingDescription(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Save notes
  // ---------------------------------------------------------------------------
  async function onSaveNotes(values: NotesFormValues) {
    setIsSavingNotes(true);
    try {
      const res = await fetch(`/api/jobs/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: values.notes || null,
          recruiterNotes: values.recruiterNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save notes.");
        return;
      }
      setJob(data.job);
      toast.success("Notes saved.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingNotes(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-muted-foreground">Loading job…</span>
      </div>
    );
  }

  if (!job) return null;

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex items-start gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/dashboard")}
          className="mt-1"
        >
          <ArrowLeft className="mr-1 h-4 w-4" />
          Back
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{job.title}</h1>
            {job.stage !== "Archived" && job.stage !== "Rejected" ? (
              <StageSelector
                jobId={job.id}
                currentStage={job.stage}
                onStageChange={handleStageChange}
              />
            ) : (
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                {job.stage}
              </span>
            )}
          </div>
          <p className="text-muted-foreground text-sm">{job.company}</p>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList
          variant="line"
          className="mb-6 h-auto w-full justify-start gap-0 rounded-none border-b bg-transparent pb-0"
        >
          <TabsTrigger value="overview" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Overview
          </TabsTrigger>
          <TabsTrigger value="activity" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Activity
          </TabsTrigger>
          <TabsTrigger
            value="interviews"
            className="[&::after]:bg-foreground rounded-none px-4 pb-3"
          >
            Interviews &amp; Follow-ups
          </TabsTrigger>
          <TabsTrigger
            value="documents"
            className="[&::after]:bg-foreground rounded-none px-4 pb-3"
          >
            Documents
          </TabsTrigger>
          <TabsTrigger value="notes" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Notes
          </TabsTrigger>
          <TabsTrigger value="research" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
            Research &amp; Prep
          </TabsTrigger>
        </TabsList>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 1 — Overview + Timeline                                        */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <Card className="shadow-sm">
                <CardHeader className="pb-4">
                  <h2 className="text-base leading-none font-semibold tracking-tight">Overview</h2>
                </CardHeader>
                <CardContent>
                  <Form {...overviewForm}>
                    <div className="space-y-4">
                      {/* Title */}
                      <FormField
                        control={overviewForm.control}
                        name="title"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Job Title</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Company */}
                      <FormField
                        control={overviewForm.control}
                        name="company"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Company</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Location */}
                      <FormField
                        control={overviewForm.control}
                        name="location"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Location</FormLabel>
                            <FormControl>
                              <Input placeholder="Optional" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Stage */}
                      <FormField
                        control={overviewForm.control}
                        name="stage"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Stage</FormLabel>
                            <FormControl>
                              <select
                                aria-label="Stage"
                                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                                value={field.value}
                                onChange={field.onChange}
                              >
                                {STAGES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Source */}
                      <FormField
                        control={overviewForm.control}
                        name="source"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Source</FormLabel>
                            <FormControl>
                              <select
                                aria-label="Source"
                                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                                value={field.value ?? ""}
                                onChange={field.onChange}
                              >
                                <option value="">— Select source —</option>
                                {SOURCES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Experience Level */}
                      <FormField
                        control={overviewForm.control}
                        name="experienceLevel"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Experience Level</FormLabel>
                            <FormControl>
                              <select
                                aria-label="Experience Level"
                                className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                                value={field.value ?? ""}
                                onChange={field.onChange}
                              >
                                <option value="">— Select level —</option>
                                {EXPERIENCE_LEVELS.map((l) => (
                                  <option key={l} value={l}>
                                    {l}
                                  </option>
                                ))}
                              </select>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Compensation */}
                      <FormField
                        control={overviewForm.control}
                        name="compensation"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Compensation</FormLabel>
                            <FormControl>
                              <Input placeholder="Optional" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Applied At */}
                      <FormField
                        control={overviewForm.control}
                        name="appliedAt"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Applied Date</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Deadline */}
                      <FormField
                        control={overviewForm.control}
                        name="deadline"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Deadline</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Priority + Remote row */}
                      <div className="flex gap-6">
                        <FormField
                          control={overviewForm.control}
                          name="priority"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-center gap-2 space-y-0">
                              <FormControl>
                                <input
                                  type="checkbox"
                                  aria-label="Priority"
                                  className="h-4 w-4"
                                  checked={field.value}
                                  onChange={field.onChange}
                                />
                              </FormControl>
                              <FormLabel className="cursor-pointer font-normal">Priority</FormLabel>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={overviewForm.control}
                          name="isRemote"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-center gap-2 space-y-0">
                              <FormControl>
                                <input
                                  type="checkbox"
                                  aria-label="Remote"
                                  className="h-4 w-4"
                                  checked={field.value}
                                  onChange={field.onChange}
                                />
                              </FormControl>
                              <FormLabel className="cursor-pointer font-normal">Remote</FormLabel>
                            </FormItem>
                          )}
                        />
                      </div>
                      <Button
                        type="button"
                        className="w-full"
                        disabled={isSavingOverview}
                        onClick={overviewForm.handleSubmit(onSaveOverview)}
                      >
                        {isSavingOverview ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="mr-2 h-4 w-4" />
                        )}
                        {isSavingOverview ? "Saving…" : "Save Overview"}
                      </Button>
                    </div>
                  </Form>
                </CardContent>
              </Card>
            </div>
            {/* <div className="lg:col-span-2"> */}
            <div className="space-y-6 lg:col-span-2">
              {/* Job Description */}
              <Card className="shadow-sm">
                <CardHeader className="pb-4">
                  <CardTitle className="text-base">Job Description</CardTitle>
                </CardHeader>
                <CardContent>
                  <textarea
                    className="border-input bg-background min-h-[160px] w-full rounded-md border px-3 py-2 text-sm"
                    placeholder="Paste the job description here…"
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                  />
                  <p className="text-muted-foreground mt-1 text-xs">
                    Used by the AI to tailor your resume and cover letter.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-3"
                    disabled={isSavingDescription}
                    onClick={saveDescription}
                  >
                    {isSavingDescription ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-3.5 w-3.5" />
                    )}
                    {isSavingDescription ? "Saving…" : "Save Description"}
                  </Button>
                </CardContent>
              </Card>

              <JobOutcomeSection
                jobId={job.id}
                currentStage={job.stage}
                currentOutcome={job.outcome}
                currentOutcomeNotes={job.outcomeNotes}
                currentOutcomeAt={job.outcomeAt}
                onOutcomeChange={handleOutcomeChange}
              />
            </div>
          </div>
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 2 — Interviews & Follow-ups                                    */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="interviews">
          <div className="flex max-w-2xl flex-col gap-6">
            <InterviewTracker jobId={job.id} />
            <FollowUpTracker jobId={job.id} />
          </div>
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 3 — Documents                                                  */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="documents">
          <DocumentsTab job={job} hasProfile={hasProfile} />
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 4 — Notes                                                      */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="notes">
          <div className="max-w-2xl">
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-base">Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <Form {...notesForm}>
                  <div className="space-y-4">
                    {/* Notes */}
                    <FormField
                      control={notesForm.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Personal Notes</FormLabel>
                          <FormControl>
                            <textarea
                              className="border-input bg-background min-h-[120px] w-full rounded-md border px-3 py-2 text-sm"
                              placeholder="Your thoughts, reminders, follow-up items…"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Recruiter / Contact Notes */}
                    <FormField
                      control={notesForm.control}
                      name="recruiterNotes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Recruiter / Contact Notes</FormLabel>
                          <FormControl>
                            <textarea
                              className="border-input bg-background min-h-[120px] w-full rounded-md border px-3 py-2 text-sm"
                              placeholder="Recruiter name, contact info, conversation notes…"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <Button
                      type="button"
                      className="w-full"
                      disabled={isSavingNotes}
                      onClick={notesForm.handleSubmit(onSaveNotes)}
                    >
                      {isSavingNotes ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      {isSavingNotes ? "Saving…" : "Save Notes"}
                    </Button>
                  </div>
                </Form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 5 — Research & Prep                                            */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="research">
          <div className="flex max-w-2xl flex-col gap-6">
            <CompanyResearchSection
              jobId={job.id}
              jobCompany={job.company}
              initialNotes={job.companyResearchNotes}
            />
            <InterviewPrepNotesSection jobId={job.id} initialNotes={job.interviewPrepNotes} />
          </div>
        </TabsContent>
        {/* ----------------------------------------------------------------- */}
        {/* Tab 6 — Activity                                                   */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="activity">
          <div className="max-w-2xl">
            <ActivityTimeline jobId={job.id} refreshKey={timelineRefreshKey} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DocumentsTab — two-column layout: generators on left, saved docs on right
// ---------------------------------------------------------------------------
interface SavedDoc {
  documentId: string;
  name: string;
  type: string;
  versionId: string;
  label: string;
  status: string;
  content: string | null;
  isAiGenerated: boolean;
  createdAt: string;
}

interface LibraryDocVersion {
  id: string;
  label: string;
  status: string;
  content: string | null;
  storagePath: string | null;
  isAiGenerated: boolean;
  createdAt: string;
}

interface LibraryDoc {
  id: string;
  name: string;
  type: string;
  status: string;
  versions: LibraryDocVersion[];
}

interface DocVersion {
  id: string;
  label: string;
  status: string;
  content: string | null;
  isAiGenerated: boolean;
  createdAt: string;
}

function versionStatusClass(status: string): string {
  if (status === "Active") return "bg-green-100 text-green-700";
  if (status === "Draft") return "bg-yellow-100 text-yellow-700";
  return "bg-gray-100 text-gray-500";
}

function DocumentsTab({ job, hasProfile }: { job: Job; hasProfile: boolean }) {
  const [savedDocs, setSavedDocs] = useState<SavedDoc[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [resumeDraft, setResumeDraft] = useState<{
    name: string;
    content: string;
    documentId?: string;
  } | null>(null);
  const [coverLetterDraft, setCoverLetterDraft] = useState<{
    name: string;
    content: string;
    documentId?: string;
  } | null>(null);

  // --- S3-009: link/unlink state ---
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [libraryDocs, setLibraryDocs] = useState<LibraryDoc[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const [confirmUnlinkId, setConfirmUnlinkId] = useState<string | null>(null);

  // S3-010: version history expansion
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [docVersions, setDocVersions] = useState<Record<string, DocVersion[]>>({});
  const [loadingVersionsId, setLoadingVersionsId] = useState<string | null>(null);
  const [switchingVersionId, setSwitchingVersionId] = useState<string | null>(null);

  const hasDescription = !!job.description;

  async function loadSavedDocs() {
    try {
      const res = await fetch(`/api/jobs/${job.id}/documents`);
      if (res.ok) {
        const data = await res.json();
        setSavedDocs(data.documents);
      }
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/jobs/${job.id}/documents`);
        if (res.ok) {
          const data = await res.json();
          setSavedDocs(data.documents);
        }
      } catch {
        // non-fatal
      } finally {
        setIsLoadingDocs(false);
      }
    }
    load();
  }, [job.id]);

  async function openLinkPicker() {
    setShowLinkPicker(true);
    setIsLoadingLibrary(true);
    try {
      const res = await fetch("/api/documents");
      if (res.ok) {
        const data = await res.json();
        // exclude Archived documents from the picker
        setLibraryDocs((data.documents as LibraryDoc[]).filter((d) => d.status !== "Archived"));
      }
    } catch {
      // non-fatal
    } finally {
      setIsLoadingLibrary(false);
    }
  }

  async function handleLink(versionId: string) {
    setLinkingId(versionId);
    setLinkError(null);
    try {
      const res = await fetch(`/api/jobs/${job.id}/documents/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentVersionId: versionId }),
      });
      if (res.ok) {
        await loadSavedDocs();
        setShowLinkPicker(false);
      } else {
        const json = await res.json();
        setLinkError(json.error ?? "Failed to link document. Please try again.");
      }
    } catch {
      setLinkError("Network error. Please check your connection.");
    } finally {
      setLinkingId(null);
    }
  }

  async function handleUnlink(versionId: string) {
    setUnlinkingId(versionId);
    setUnlinkError(null);
    setConfirmUnlinkId(null);
    try {
      const res = await fetch(`/api/jobs/${job.id}/documents/${versionId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSavedDocs((prev) => prev.filter((d) => d.versionId !== versionId));
      } else {
        const json = await res.json();
        setUnlinkError(json.error ?? "Failed to unlink. Please try again.");
      }
    } catch {
      setUnlinkError("Network error. Please check your connection.");
    } finally {
      setUnlinkingId(null);
    }
  }

  function handleDocClick(doc: SavedDoc) {
    if (!doc.content) return;
    const payload = { name: doc.name, content: doc.content, documentId: doc.documentId };
    if (doc.type === "resume") {
      setResumeDraft(payload);
    } else {
      setCoverLetterDraft(payload);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleDownload(e: React.MouseEvent, doc: SavedDoc) {
    e.stopPropagation();
    if (!doc.content) return;
    setDownloadingId(doc.versionId);
    try {
      const blob = new Blob([doc.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${doc.name}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  }

  async function loadDocVersions(documentId: string) {
    if (docVersions[documentId]) return; // already cached
    setLoadingVersionsId(documentId);
    try {
      const res = await fetch(`/api/documents/${documentId}/versions`);
      if (res.ok) {
        const data = await res.json();
        setDocVersions((prev) => ({ ...prev, [documentId]: data.versions }));
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingVersionsId(null);
    }
  }

  function toggleVersionHistory(documentId: string) {
    if (expandedDocId === documentId) {
      setExpandedDocId(null);
    } else {
      setExpandedDocId(documentId);
      loadDocVersions(documentId);
    }
  }

  async function handleSwitchVersion(
    currentVersionId: string,
    newVersionId: string,
    documentId: string
  ) {
    setSwitchingVersionId(newVersionId);
    try {
      const del = await fetch(`/api/jobs/${job.id}/documents/${currentVersionId}`, {
        method: "DELETE",
      });
      if (!del.ok) return;
      const link = await fetch(`/api/jobs/${job.id}/documents/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentVersionId: newVersionId }),
      });
      if (link.ok) {
        await loadSavedDocs();
        // Clear cache so next expand re-fetches fresh
        setDocVersions((prev) => {
          const next = { ...prev };
          delete next[documentId];
          return next;
        });
        setExpandedDocId(null);
      }
    } catch {
      // non-fatal
    } finally {
      setSwitchingVersionId(null);
    }
  }

  return (
    <>
      {/* Link from Library picker dialog */}
      {showLinkPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLinkPicker(false);
          }}
        >
          <div className="bg-background flex max-h-[80vh] w-full max-w-md flex-col rounded-xl shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-base font-semibold">Link from Library</h2>
                <p className="text-muted-foreground text-xs">
                  Select a document to link to this job application.
                </p>
              </div>
              <button
                onClick={() => setShowLinkPicker(false)}
                aria-label="Close"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {isLoadingLibrary ? (
                <div className="flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-muted-foreground">Loading library…</span>
                </div>
              ) : libraryDocs.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No documents in your library. Upload or generate one first.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {libraryDocs.map((doc) => {
                    const latestVersion = doc.versions[0];
                    if (!latestVersion) return null;
                    // Check by documentId, not versionId — prevents linking multiple versions of same doc
                    const isAlreadyLinked = savedDocs.some((s) => s.documentId === doc.id);
                    const isLinking = linkingId === latestVersion.id;

                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 rounded-lg border p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{doc.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-muted-foreground text-xs capitalize">
                              {doc.type === "cover_letter" ? "Cover Letter" : "Resume"}
                            </span>
                            <span className="text-muted-foreground text-xs">·</span>
                            <span className="text-muted-foreground text-xs">
                              {latestVersion.label}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-xs font-medium ${versionStatusClass(latestVersion.status)}`}
                            >
                              {latestVersion.status}
                            </span>
                            {latestVersion.isAiGenerated && (
                              <span className="text-muted-foreground text-xs">AI</span>
                            )}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={isAlreadyLinked ? "outline" : "default"}
                          disabled={isAlreadyLinked || isLinking}
                          onClick={() => handleLink(latestVersion.id)}
                          className="shrink-0"
                        >
                          {isLinking ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isAlreadyLinked ? (
                            "Linked"
                          ) : (
                            <>
                              <Link2 className="mr-1.5 h-3 w-3" />
                              Link
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
              {linkError && (
                <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                  {linkError}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left — generators */}
        <div className="flex flex-col gap-6">
          <ResumeGenerator
            jobId={job.id}
            jobTitle={job.title}
            jobCompany={job.company}
            hasProfile={hasProfile}
            hasDescription={hasDescription}
            savedDraft={resumeDraft}
          />
          <CoverLetterGenerator
            jobId={job.id}
            jobTitle={job.title}
            jobCompany={job.company}
            hasProfile={hasProfile}
            hasDescription={hasDescription}
            savedDraft={coverLetterDraft}
          />
        </div>

        {/* Right — saved documents for this job */}
        <div>
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Linked Documents</CardTitle>
                <Button size="sm" variant="default" onClick={openLinkPicker}>
                  <Link2 className="mr-1.5 h-3.5 w-3.5" />
                  Link from Library
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingDocs ? (
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading…
                </div>
              ) : savedDocs.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No documents linked yet. Generate a resume or cover letter above, or link an
                  existing document from your library.
                </p>
              ) : (
                <div className="space-y-2">
                  {unlinkError && (
                    <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                      {unlinkError}
                    </p>
                  )}
                  {savedDocs.map((doc) => {
                    const isConfirming = confirmUnlinkId === doc.versionId;
                    const isUnlinking = unlinkingId === doc.versionId;
                    return (
                      <div
                        key={doc.versionId}
                        className="bg-muted/50 rounded-md border p-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          {/* Left: clickable doc info */}
                          <button
                            onClick={() => handleDocClick(doc)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-sm font-medium">{doc.name}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="bg-background rounded px-1.5 py-0.5 text-xs font-medium capitalize">
                                {doc.type === "cover_letter" ? "Cover Letter" : "Resume"}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-xs font-medium ${versionStatusClass(doc.status)}`}
                              >
                                {doc.status}
                              </span>
                              {doc.label && (
                                <span className="text-muted-foreground text-xs">{doc.label}</span>
                              )}
                              {doc.isAiGenerated && (
                                <span className="text-muted-foreground text-xs">AI</span>
                              )}
                            </div>
                            {doc.content ? (
                              <p className="text-muted-foreground mt-1.5 text-xs">
                                Click to load into editor →
                              </p>
                            ) : (
                              <p className="text-muted-foreground mt-1.5 text-xs">
                                File upload · no preview available
                              </p>
                            )}
                          </button>

                          {/* Right: date + actions */}
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-muted-foreground text-xs">
                              {new Date(doc.createdAt).toLocaleDateString()}
                            </span>
                            <div className="flex items-center gap-1">
                              {/* Version history toggle */}
                              <button
                                onClick={() => toggleVersionHistory(doc.documentId)}
                                title="View version history"
                                className="text-muted-foreground hover:text-foreground rounded p-1 transition-colors"
                              >
                                {loadingVersionsId === doc.documentId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : expandedDocId === doc.documentId ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {doc.content && (
                                <button
                                  onClick={(e) => handleDownload(e, doc)}
                                  disabled={isUnlinking || downloadingId === doc.versionId}
                                  title="Download as .txt"
                                  className="text-muted-foreground hover:text-foreground rounded p-1 transition-colors disabled:opacity-40"
                                >
                                  {downloadingId === doc.versionId ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              {/* Unlink — two-step: first click asks, second confirms */}
                              {isConfirming ? (
                                <div className="flex items-center gap-1">
                                  <Button
                                    size="sm"
                                    variant="destructive" //"outline -- grey color for confirm unlink"
                                    onClick={() => handleUnlink(doc.versionId)}
                                    disabled={isUnlinking}
                                    className="h-7 text-xs"
                                  >
                                    {isUnlinking ? (
                                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                    ) : (
                                      <Unlink2 className="mr-1 h-3 w-3" />
                                    )}
                                    Confirm Unlink
                                  </Button>
                                  <button
                                    onClick={() => setConfirmUnlinkId(null)}
                                    className="text-muted-foreground hover:text-foreground rounded px-1 py-0.5 text-xs"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="default"
                                  onClick={() => setConfirmUnlinkId(doc.versionId)}
                                  disabled={isUnlinking}
                                  className="h-7 text-xs"
                                >
                                  <Unlink2 className="mr-1 h-3 w-3" />
                                  Unlink
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Version history panel */}
                        {expandedDocId === doc.documentId && (
                          <div className="mt-3 border-t pt-3">
                            <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
                              Version History
                            </p>
                            {loadingVersionsId === doc.documentId ? (
                              <div className="flex items-center gap-2 text-xs">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span className="text-muted-foreground">Loading versions…</span>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-1">
                                {(docVersions[doc.documentId] ?? []).map((ver) => {
                                  const isCurrent = ver.id === doc.versionId;
                                  return (
                                    <div
                                      key={ver.id}
                                      className="flex items-center justify-between gap-2 rounded py-1"
                                    >
                                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                                        <span className="font-medium">{ver.label}</span>
                                        <span
                                          className={`rounded px-1.5 py-0.5 text-xs font-medium ${versionStatusClass(ver.status)}`}
                                        >
                                          {ver.status}
                                        </span>
                                        {ver.isAiGenerated && (
                                          <span className="text-muted-foreground">AI</span>
                                        )}
                                        <span className="text-muted-foreground">
                                          {new Date(ver.createdAt).toLocaleDateString()}
                                        </span>
                                      </div>
                                      {isCurrent ? (
                                        <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-600">
                                          Current
                                        </span>
                                      ) : (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() =>
                                            handleSwitchVersion(
                                              doc.versionId,
                                              ver.id,
                                              doc.documentId
                                            )
                                          }
                                          disabled={switchingVersionId === ver.id}
                                          className="h-6 shrink-0 text-xs"
                                        >
                                          {switchingVersionId === ver.id ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            "Use this"
                                          )}
                                        </Button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
