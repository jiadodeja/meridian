"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, MapPin, Briefcase, Calendar } from "lucide-react";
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
// Stage badge colors
// ---------------------------------------------------------------------------
const stageBadgeColors: Record<string, string> = {
  Interested: "bg-blue-100 text-blue-800",
  Applied: "bg-yellow-100 text-yellow-800",
  Interview: "bg-purple-100 text-purple-800",
  Offer: "bg-green-100 text-green-800",
  Rejected: "bg-red-100 text-red-800",
  Archived: "bg-gray-100 text-gray-600",
};

// ---------------------------------------------------------------------------
// Create job form schema
// ---------------------------------------------------------------------------
const createJobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
});

type CreateJobFormValues = z.infer<typeof createJobSchema>;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<CreateJobFormValues>({
    resolver: zodResolver(createJobSchema),
    defaultValues: { title: "", company: "", location: "" },
  });

  // Load jobs on mount
  useEffect(() => {
    async function loadJobs() {
      try {
        const res = await fetch("/api/jobs");
        if (!res.ok) return;
        const data = await res.json();
        setJobs(data.jobs ?? []);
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
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Total Applications", value: String(jobs.length) },
          { label: "Interested", value: String(stageCounts["Interested"] || 0) },
          { label: "Applied", value: String(stageCounts["Applied"] || 0) },
          { label: "Interviews", value: String(stageCounts["Interview"] || 0) },
        ].map((stat) => (
          <div key={stat.label} className="bg-card ring-foreground/10 rounded-xl p-4 ring-1">
            <p className="text-muted-foreground text-xs">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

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
      ) : (
        <div className="grid gap-3">
          {jobs.map((job) => (
            <Card key={job.id} className="shadow-sm transition-shadow hover:shadow-md">
              <CardContent className="flex items-center gap-4 py-4">
                {/* Job info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-semibold">{job.title}</h3>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${stageBadgeColors[job.stage] || "bg-gray-100 text-gray-600"}`}
                    >
                      {job.stage}
                    </span>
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
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(job.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
