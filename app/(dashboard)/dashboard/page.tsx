"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Plus,
  MapPin,
  Briefcase,
  Calendar,
  Timer,
  SquarePen,
  Trash2,
  X,
  Check,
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
import { StageSelector, STAGES, stageCardColors, type Stage } from "@/components/stage-selector";
import JobControls, {
  type FilterState,
  type SortState,
  type SortField,
  type StageFilter,
} from "@/components/job-controls";
import type { DashboardAnalytics } from "@/lib/dashboard-analytics";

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
  updatedAt: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Create job form schema
// ---------------------------------------------------------------------------
const createJobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
  stage: z.enum(["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"]).optional(),
  activityDate: z.string().optional(),
});

type CreateJobFormValues = z.infer<typeof createJobSchema>;

const stageRingColors: Record<Stage, { color: string; trackColor: string }> = {
  Interested: { color: "#1d4ed8", trackColor: "#bfdbfe" },
  Applied: { color: "#a16207", trackColor: "#fef08a" },
  Interview: { color: "#7e22ce", trackColor: "#e9d5ff" },
  Offer: { color: "#15803d", trackColor: "#bbf7d0" },
  Rejected: { color: "#b91c1c", trackColor: "#fecaca" },
  Archived: { color: "#4b5563", trackColor: "#e5e7eb" },
};

// ---------------------------------------------------------------------------
// GaugeRing — single SVG ring showing a percentage 0–100
// ---------------------------------------------------------------------------
function GaugeRing({
  value,
  color,
  trackColor = "#e5e7eb",
}: {
  value: number | null;
  color: string;
  trackColor?: string;
}) {
  const size = 80;
  const cx = size / 2;
  const cy = size / 2;
  const r = 30;

  const strokeWidth = 8;
  const circumference = 2 * Math.PI * r;
  const pct = value ?? 0;
  const dash = (pct / 100) * circumference;
  const gap = circumference - dash;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {/* Track */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
      {/* Fill */}
      {value !== null && value > 0 && (
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${gap}`}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function DashboardPage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [filter, setFilter] = useState<FilterState>({
    stage: "all",
    location: "",
    deadlineFilter: "all",
    search: "",
  });
  const [sort, setSort] = useState<SortState>({ field: "last_activity", direction: "desc" });
  // --- Delete job state ---
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // --- Edit job state ---
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({
    title: "",
    company: "",
    location: "",
    stage: "",
    activityDate: "",
  });
  const [isEditing, setIsEditing] = useState(false);

  const form = useForm<CreateJobFormValues>({
    resolver: zodResolver(createJobSchema),
    defaultValues: {
      title: "",
      company: "",
      location: "",
      stage: "Interested",
      activityDate: new Date().toISOString().split("T")[0],
    },
  });

  async function refreshAnalytics() {
    const res = await fetch("/api/jobs/analytics");
    if (!res.ok) return;
    const data = await res.json();
    setAnalytics(data.analytics ?? null);
  }

  // Load jobs on mount
  useEffect(() => {
    async function loadJobs() {
      try {
        const [jobsRes, analyticsRes] = await Promise.all([
          fetch("/api/jobs"),
          fetch("/api/jobs/analytics"),
        ]);
        if (jobsRes.status === 401 || analyticsRes.status === 401) {
          router.push("/login");
          return;
        }
        if (jobsRes.ok) {
          const data = await jobsRes.json();
          setJobs(data.jobs ?? []);
        }
        if (analyticsRes.ok) {
          const data = await analyticsRes.json();
          setAnalytics(data.analytics ?? null);
        }
      } catch {
        // Non-fatal
      } finally {
        setIsLoading(false);
      }
    }
    loadJobs();
  }, []);

  // Create a new job
  async function onSubmit(values: CreateJobFormValues) {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create job.");
        return;
      }
      setJobs((prev) => [data.job, ...prev]);
      await refreshAnalytics();
      form.reset();
      setShowForm(false);
      toast.success("Job added.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // Count jobs by stage for stat cards
  const stageCounts = jobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.stage] = (acc[job.stage] || 0) + 1;
    return acc;
  }, {});

  // Tier 1 metrics
  const activeJobs = jobs.filter((j) => j.stage !== "Rejected" && j.stage !== "Archived").length;

  const appliedTotal =
    (stageCounts["Applied"] || 0) +
    (stageCounts["Interview"] || 0) +
    (stageCounts["Offer"] || 0) +
    (stageCounts["Rejected"] || 0);

  const responseRate =
    appliedTotal > 0
      ? Math.round(
          (((stageCounts["Interview"] || 0) + (stageCounts["Offer"] || 0)) / appliedTotal) * 100
        )
      : null;

  const offerDenominator =
    (stageCounts["Interview"] || 0) + (stageCounts["Offer"] || 0) + (stageCounts["Rejected"] || 0);

  const offerRate =
    offerDenominator > 0
      ? Math.round(((stageCounts["Offer"] || 0) / offerDenominator) * 100)
      : null;

  const rejectionRate =
    appliedTotal > 0 ? Math.round(((stageCounts["Rejected"] || 0) / appliedTotal) * 100) : null;

  // --- Delete a job ---
  async function deleteJob(jobId: string) {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Failed to delete job.");
        return;
      }
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      await refreshAnalytics();
      setConfirmDeleteId(null);
      toast.success("Job deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsDeleting(false);
    }
  }

  // --- Start editing a job (fills form with current values) ---
  function startEditing(job: Job) {
    setEditingJobId(job.id);
    setEditValues({
      title: job.title,
      company: job.company,
      location: job.location || "",
      stage: job.stage,
      activityDate: new Date(job.updatedAt).toISOString().split("T")[0],
    });
  }

  // --- Cancel editing ---
  function cancelEditing() {
    setEditingJobId(null);
    setEditValues({ title: "", company: "", location: "", stage: "", activityDate: "" });
  }

  // --- Save edited job via PATCH /api/jobs ---
  async function saveEdit(jobId: string) {
    if (!editValues.title.trim() || !editValues.company.trim()) {
      toast.error("Title and company are required.");
      return;
    }
    setIsEditing(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: jobId,
          title: editValues.title,
          company: editValues.company,
          location: editValues.location || undefined,
          stage: editValues.stage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update job.");
        return;
      }
      setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job : j)));
      await refreshAnalytics();
      setEditingJobId(null);
      toast.success("Job updated.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsEditing(false);
    }
  }

  // --- All possible pipeline stages ---
  const allStages = ["Interested", "Applied", "Interview", "Offer", "Rejected", "Archived"];

  // --- Derived: filtered + sorted job list ---
  const displayedJobs = (() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueSoonCutoff = new Date(today);
    dueSoonCutoff.setDate(dueSoonCutoff.getDate() + 14);

    let result = [...jobs];

    if (filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      result = result.filter(
        (j) => j.title.toLowerCase().includes(q) || j.company.toLowerCase().includes(q)
      );
    }

    if (filter.stage !== "all") {
      result = result.filter((j) => j.stage === filter.stage);
    }

    if (filter.location.trim()) {
      const q = filter.location.trim().toLowerCase();
      result = result.filter((j) => j.location?.toLowerCase().includes(q));
    }

    if (filter.deadlineFilter !== "all") {
      result = result.filter((j) => {
        if (filter.deadlineFilter === "no_deadline") return j.deadline === null;
        if (!j.deadline) return false;
        const d = new Date(j.deadline);
        if (filter.deadlineFilter === "overdue") return d < today;
        if (filter.deadlineFilter === "due_soon") return d >= today && d <= dueSoonCutoff;
        return true;
      });
    }

    const fieldMap: Record<SortField, (j: Job) => number | string> = {
      last_activity: (j) => new Date(j.updatedAt).getTime(),
      created: (j) => new Date(j.createdAt).getTime(),
      company: (j) => j.company.toLowerCase(),
      deadline: (j) => (j.deadline ? new Date(j.deadline).getTime() : Infinity),
    };

    result.sort((a, b) => {
      const va = fieldMap[sort.field](a);
      const vb = fieldMap[sort.field](b);
      const cmp =
        typeof va === "string" ? va.localeCompare(vb as string) : (va as number) - (vb as number);
      return sort.direction === "asc" ? cmp : -cmp;
    });

    return result;
  })();

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground text-sm">
            Track your job applications and manage your pipeline.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm(!showForm)}>
          <Plus className="mr-1 h-4 w-4" />
          Add Job
        </Button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {/* Total — neutral */}
        <div className="rounded-lg bg-gray-50 p-4">
          <p className="text-xs font-medium text-gray-500">Total</p>
          <p className="mt-1 text-2xl font-medium text-gray-800">{jobs.length}</p>
          <p className="mt-1 text-xs text-gray-400">applications</p>
        </div>
        {/* One card per stage, driven by stageCardColors */}
        {STAGES.map((stage) => {
          const c = stageCardColors[stage as Stage];
          const subtitles: Record<string, string> = {
            Interested: "to apply",
            Applied: "awaiting response",
            Interview: "in progress",
            Offer: "received",
            Rejected: "closed out",
            Archived: "on hold",
          };
          return (
            <div key={stage} className={`rounded-lg p-4 ${c.card}`}>
              <p className={`text-xs font-medium ${c.label}`}>{stage}</p>
              <p className={`mt-1 text-2xl font-medium ${c.value}`}>{stageCounts[stage] || 0}</p>
              <p className={`mt-1 text-xs ${c.sub}`}>{subtitles[stage]}</p>
            </div>
          );
        })}
      </div>

      {/* Metrics row: Active pipeline + 3 gauge rings */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Active pipeline — plain count card */}
        <div className="rounded-lg bg-gray-50 p-4">
          <p className="text-xs font-medium text-gray-500">Active pipeline</p>
          <p className="mt-2 text-3xl font-medium text-gray-800">{activeJobs}</p>
          <p className="mt-1 text-xs text-gray-400">not rejected or archived</p>
        </div>
        {/* Response rate gauge */}
        <div className="flex flex-col items-center justify-center rounded-lg bg-blue-50 p-4">
          <div className="relative">
            <GaugeRing value={responseRate} color="#1d4ed8" trackColor="#bfdbfe" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-sm font-medium text-blue-900">
                {responseRate !== null ? `${responseRate}%` : "—"}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs font-medium text-blue-700">Response rate</p>
        </div>
        {/* Offer rate gauge */}
        <div className="flex flex-col items-center justify-center rounded-lg bg-green-50 p-4">
          <div className="relative">
            <GaugeRing value={offerRate} color="#15803d" trackColor="#bbf7d0" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-sm font-medium text-green-900">
                {offerRate !== null ? `${offerRate}%` : "—"}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs font-medium text-green-700">Offer rate</p>
        </div>
        {/* Rejection rate gauge */}
        <div className="flex flex-col items-center justify-center rounded-lg bg-red-50 p-4">
          <div className="relative">
            <GaugeRing value={rejectionRate} color="#b91c1c" trackColor="#fecaca" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-sm font-medium text-red-900">
                {rejectionRate !== null ? `${rejectionRate}%` : "—"}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs font-medium text-red-700">Rejection rate</p>
        </div>
      </div>

      {analytics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {analytics.stageConversion.map((metric) => {
            const stage = metric.toStage as Stage;
            const c = stageCardColors[stage];
            const ring = stageRingColors[stage];
            return (
              <div
                key={`${metric.fromStage}-${metric.toStage}`}
                className={`flex flex-col items-center justify-center rounded-lg p-4 ${c.card}`}
              >
                <div className="relative">
                  <GaugeRing value={metric.rate} color={ring.color} trackColor={ring.trackColor} />
                  <div className={`absolute inset-0 flex items-center justify-center ${c.value}`}>
                    <span className="text-sm font-medium">
                      {metric.rate !== null ? `${metric.rate}%` : "—"}
                    </span>
                  </div>
                </div>
                <p className={`mt-2 text-center text-xs font-medium ${c.label}`}>
                  {metric.fromStage} to {metric.toStage}
                </p>
                <p className={`mt-1 text-xs ${c.sub}`}>conversion</p>
              </div>
            );
          })}

          {analytics.timeInStage.map((metric) => (
            <div key={metric.stage} className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs font-medium text-gray-500">Avg in {metric.stage}</p>
              <p className="mt-2 text-3xl font-medium text-gray-800">
                {metric.averageDays !== null ? metric.averageDays : "—"}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {metric.averageDays === 1 ? "day" : "days"} in stage
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Create job form (toggled) */}
      {showForm && (
        <Card className="w-full max-w-lg shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Add a New Job</CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Job Title</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Software Engineer" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="company"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Company</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Google" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Location (optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. New York, NY" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {/* Stage dropdown */}
                <FormField
                  control={form.control}
                  name="stage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Stage</FormLabel>
                      <FormControl>
                        <select
                          className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                          value={field.value}
                          onChange={field.onChange}
                        >
                          <option value="Interested">Interested</option>
                          <option value="Applied">Applied</option>
                          <option value="Interview">Interview</option>
                          <option value="Offer">Offer</option>
                          <option value="Rejected">Rejected</option>
                          <option value="Archived">Archived</option>
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {/* Activity Date */}
                <FormField
                  control={form.control}
                  name="activityDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Activity Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    className="flex-1"
                    disabled={isSubmitting}
                    onClick={form.handleSubmit(onSubmit)}
                  >
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isSubmitting ? "Adding…" : "Add Job"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowForm(false);
                      form.reset();
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </Form>
          </CardContent>
        </Card>
      )}

      {/* Filter + sort controls */}
      <JobControls filter={filter} sort={sort} onFilterChange={setFilter} onSortChange={setSort} />

      {/* Job cards */}
      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-muted-foreground">Loading jobs…</span>
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
          <p className="text-muted-foreground text-sm">
            No jobs yet. Click &quot;Add Job&quot; to start tracking your applications.
          </p>
        </div>
      ) : displayedJobs.length === 0 ? (
        <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
          <p className="text-muted-foreground text-sm">No jobs match the current filters.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {displayedJobs.map((job) => (
            <Card key={job.id} className="relative shadow-sm transition-shadow hover:shadow-md">
              {/* Action buttons — top right corner of card */}
              {editingJobId !== job.id && confirmDeleteId !== job.id && (
                <div className="absolute top-2 right-2 flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => startEditing(job)}
                    title="Edit job"
                    className="text-muted-foreground hover:text-foreground h-8 w-8 p-0"
                  >
                    <SquarePen className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDeleteId(job.id)}
                    title="Delete job"
                    className="h-8 w-8 p-0 text-red-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <CardContent className="flex items-center gap-4 py-4">
                {/* --- DELETE CONFIRM MODE --- */}
                {confirmDeleteId === job.id ? (
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-800">
                      Delete &quot;{job.title}&quot; at {job.company}?
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">This cannot be undone.</p>
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isDeleting}
                        onClick={() => deleteJob(job.id)}
                      >
                        {isDeleting ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                        )}
                        Delete
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        <X className="mr-1 h-3.5 w-3.5" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : editingJobId === job.id ? (
                  <div className="min-w-0 flex-1 space-y-3">
                    {/* Title input */}
                    <div>
                      <label className="text-xs font-medium">Job Title</label>
                      <Input
                        value={editValues.title}
                        onChange={(e) => setEditValues({ ...editValues, title: e.target.value })}
                        placeholder="Job title"
                      />
                    </div>
                    {/* Company input */}
                    <div>
                      <label className="text-xs font-medium">Company</label>
                      <Input
                        value={editValues.company}
                        onChange={(e) => setEditValues({ ...editValues, company: e.target.value })}
                        placeholder="Company"
                      />
                    </div>
                    {/* Location input */}
                    <div>
                      <label className="text-xs font-medium">Location</label>
                      <Input
                        value={editValues.location}
                        onChange={(e) => setEditValues({ ...editValues, location: e.target.value })}
                        placeholder="Location (optional)"
                      />
                    </div>
                    {/* Stage dropdown */}
                    <div>
                      <label className="text-xs font-medium">Stage</label>
                      <select
                        className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                        value={editValues.stage}
                        onChange={(e) => setEditValues({ ...editValues, stage: e.target.value })}
                      >
                        {allStages.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    {/* Activity Date input */}
                    <div>
                      <label className="text-xs font-medium">Activity Date</label>
                      <Input
                        type="date"
                        value={editValues.activityDate}
                        onChange={(e) =>
                          setEditValues({ ...editValues, activityDate: e.target.value })
                        }
                      />
                    </div>
                    {/* Save / Cancel buttons */}
                    <div className="flex gap-2">
                      <Button size="sm" disabled={isEditing} onClick={() => saveEdit(job.id)}>
                        {isEditing ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1 h-3.5 w-3.5" />
                        )}
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={cancelEditing}>
                        <X className="mr-1 h-3.5 w-3.5" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* --- VIEW MODE --- */
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2
                        className="cursor-pointer truncate text-base font-semibold hover:underline"
                        onClick={() => router.push(`/jobs/${job.id}`)}
                      >
                        {job.title}
                      </h2>
                      <StageSelector
                        jobId={job.id}
                        currentStage={job.stage}
                        onStageChange={async (updatedJob) => {
                          setJobs((prev) =>
                            prev.map((j) =>
                              j.id === job.id ? { ...j, stage: updatedJob.stage } : j
                            )
                          );
                          await refreshAnalytics();
                        }}
                      />
                    </div>
                    <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-3 text-sm">
                      <span className="flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5" />
                        {job.company}
                      </span>
                      {job.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {job.location}
                        </span>
                      )}
                      <span className="flex items-center gap-1" title="Last activity date">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(job.updatedAt).toLocaleDateString()}
                      </span>
                      {(() => {
                        if (!job.deadline) return null;
                        if (job.appliedAt && job.stage !== "Interested") return null;
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        const deadline = new Date(job.deadline);
                        const daysLeft = Math.ceil(
                          (deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
                        );
                        if (daysLeft > 14) return null;
                        return (
                          <span className="flex items-center gap-1 font-medium text-red-600">
                            <Timer className="h-3.5 w-3.5" />
                            {deadline.toLocaleDateString()} —{" "}
                            {daysLeft <= 0 ? "Overdue!" : "2 weeks left!"}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
