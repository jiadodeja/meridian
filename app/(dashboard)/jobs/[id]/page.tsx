"use client";

import { InterviewTracker } from "@/components/interview-tracker";
import { FollowUpTracker } from "@/components/follow-up-tracker";
import { ActivityTimeline } from "@/components/activity-timeline";
import { ResumeGenerator } from "@/components/resume-generator";
import { CoverLetterGenerator } from "@/components/cover-letter-generator";
import { JobOutcomeSection } from "@/components/job-outcome-section";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, ArrowLeft, Save } from "lucide-react";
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
  description: z.string().optional(),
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
      description: "",
      notes: "",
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
          description: j.description ?? "",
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
  // Save notes
  // ---------------------------------------------------------------------------
  async function onSaveNotes(values: NotesFormValues) {
    setIsSavingNotes(true);
    try {
      const res = await fetch(`/api/jobs/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: values.description || null,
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
        </TabsList>

        {/* ----------------------------------------------------------------- */}
        {/* Tab 1 — Overview + Timeline                                        */}
        {/* ----------------------------------------------------------------- */}
        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <Card className="shadow-sm">
                <CardHeader className="pb-4">
                  <CardTitle className="text-base">Overview</CardTitle>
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
              <JobOutcomeSection
                jobId={job.id}
                currentStage={job.stage}
                currentOutcome={job.outcome}
                currentOutcomeNotes={job.outcomeNotes}
                currentOutcomeAt={job.outcomeAt}
                onOutcomeChange={handleOutcomeChange}
              />
              <ActivityTimeline jobId={job.id} refreshKey={timelineRefreshKey} />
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
          <div className="flex max-w-2xl flex-col gap-6">
            <ResumeGenerator
              jobId={job.id}
              jobTitle={job.title}
              jobCompany={job.company}
              hasProfile={hasProfile}
            />
            <CoverLetterGenerator
              jobId={job.id}
              jobTitle={job.title}
              jobCompany={job.company}
              hasProfile={hasProfile}
            />
          </div>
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
                    {/* Description */}
                    <FormField
                      control={notesForm.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Job Description</FormLabel>
                          <FormControl>
                            <textarea
                              className="border-input bg-background min-h-[160px] w-full rounded-md border px-3 py-2 text-sm"
                              placeholder="Paste the job description here…"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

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
      </Tabs>
    </div>
  );
}
