"use client";

import { useEffect, useState } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Loader2,
  CheckCircle2,
  Circle,
  Lock,
  Plus,
  Pencil,
  Trash2,
  ChevronUp,
  ChevronDown,
  Save,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
interface Experience {
  id: string;
  type: string;
  title: string;
  organization: string | null;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  current: boolean;
  description: string | null;
  bullets: string[];
  sortOrder: number;
}

type FormMode = null | "new" | Experience;

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------
const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().min(1, "Last name is required").max(50),
  headline: z.string().max(120, "Headline must be 120 characters or fewer").optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(200).optional(),
  linkedIn: z.string().max(300).optional(),
  website: z.string().max(300).optional(),
  summary: z.string().max(2000).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const experienceSchema = z.object({
  type: z.enum(["employment", "project"]),
  title: z.string().min(1, "Title is required").max(200),
  organization: z.string().max(200).optional(),
  location: z.string().max(200).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  current: z.boolean(),
  description: z.string().max(2000).optional(),
  bullets: z.array(z.object({ value: z.string().max(500) })),
});

type ExperienceFormValues = z.infer<typeof experienceSchema>;

// ---------------------------------------------------------------------------
// Education types + schema
// ---------------------------------------------------------------------------
interface Education {
  id: string;
  institution: string;
  degree: string | null;
  field: string | null;
  startDate: string | null;
  endDate: string | null;
  gpa: string | null;
  honors: string | null;
  createdAt: string;
  updatedAt: string;
}

type EducationFormMode = null | "new" | Education;

const educationSchema = z.object({
  institution: z.string().min(1, "Institution is required").max(200),
  degree: z.string().max(200).optional(),
  field: z.string().max(200).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  gpa: z.string().max(10).optional(),
  honors: z.string().max(200).optional(),
});

type EducationFormValues = z.infer<typeof educationSchema>;

// ---------------------------------------------------------------------------
// Skill types + schema
// ---------------------------------------------------------------------------
interface Skill {
  id: string;
  name: string;
  category: string | null;
  proficiency: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

type SkillFormMode = null | "new" | Skill;

const skillSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  category: z.string().max(100).optional(),
  proficiency: z.string().max(50).optional(),
});

type SkillFormValues = z.infer<typeof skillSchema>;

// ---------------------------------------------------------------------------
// Completion tracking
// ---------------------------------------------------------------------------
const trackedFields: (keyof ProfileFormValues)[] = [
  "firstName",
  "lastName",
  "headline",
  "phone",
  "location",
  "summary",
];

function getCompletionCount(values: ProfileFormValues): number {
  return trackedFields.filter((key) => {
    const val = values[key];
    return typeof val === "string" && val.trim().length > 0;
  }).length;
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------
function toDateInput(value: string | null): string {
  if (!value) return "";
  return new Date(value).toISOString().split("T")[0];
}

function formatDateRange(
  startDate: string | null,
  endDate: string | null,
  current: boolean
): string {
  const fmt = (v: string) =>
    new Date(v).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const start = startDate ? fmt(startDate) : "";
  const end = current ? "Present" : endDate ? fmt(endDate) : "";
  if (!start && !end) return "";
  if (!start) return end;
  if (!end) return start;
  return `${start} – ${end}`;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function ProfilePage() {
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userEmail, setUserEmail] = useState("");

  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [isLoadingExperiences, setIsLoadingExperiences] = useState(true);
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [isSavingExperience, setIsSavingExperience] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [education, setEducation] = useState<Education[]>([]);
  const [isLoadingEducation, setIsLoadingEducation] = useState(true);
  const [educationFormMode, setEducationFormMode] = useState<EducationFormMode>(null);
  const [isSavingEducation, setIsSavingEducation] = useState(false);
  const [confirmDeleteEducationId, setConfirmDeleteEducationId] = useState<string | null>(null);
  const [deletingEducationId, setDeletingEducationId] = useState<string | null>(null);

  const [skills, setSkills] = useState<Skill[]>([]);
  const [isLoadingSkills, setIsLoadingSkills] = useState(true);
  const [skillFormMode, setSkillFormMode] = useState<SkillFormMode>(null);
  const [isSavingSkill, setIsSavingSkill] = useState(false);
  const [confirmDeleteSkillId, setConfirmDeleteSkillId] = useState<string | null>(null);
  const [deletingSkillId, setDeletingSkillId] = useState<string | null>(null);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      headline: "",
      phone: "",
      location: "",
      linkedIn: "",
      website: "",
      summary: "",
    },
  });

  const watchedValues = form.watch();
  const completionCount = getCompletionCount(watchedValues);
  const completionTotal = trackedFields.length;

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile");
        if (!res.ok) return;
        const data = await res.json();
        if (data.email) setUserEmail(data.email);
        if (data.profile) {
          form.reset({
            firstName: data.profile.firstName ?? "",
            lastName: data.profile.lastName ?? "",
            headline: data.profile.headline ?? "",
            phone: data.profile.phone ?? "",
            location: data.profile.location ?? "",
            linkedIn: data.profile.linkedIn ?? "",
            website: data.profile.website ?? "",
            summary: data.profile.summary ?? "",
          });
        }
      } catch {
        // Non-fatal
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, [form]);

  useEffect(() => {
    async function loadExperiences() {
      try {
        const res = await fetch("/api/profile/experiences");
        if (!res.ok) return;
        const data = await res.json();
        setExperiences(data.experiences ?? []);
      } catch {
        // Non-fatal
      } finally {
        setIsLoadingExperiences(false);
      }
    }
    loadExperiences();
  }, []);

  useEffect(() => {
    async function loadEducation() {
      try {
        const res = await fetch("/api/profile/education");
        if (!res.ok) return;
        const data = await res.json();
        setEducation(data.education ?? []);
      } catch {
        // Non-fatal
      } finally {
        setIsLoadingEducation(false);
      }
    }
    loadEducation();
  }, []);

  useEffect(() => {
    async function loadSkills() {
      try {
        const res = await fetch("/api/profile/skills");
        if (!res.ok) return;
        const data = await res.json();
        setSkills(data.skills ?? []);
      } catch {
        // Non-fatal
      } finally {
        setIsLoadingSkills(false);
      }
    }
    loadSkills();
  }, []);

  async function onSubmit(values: ProfileFormValues) {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      toast.success("Profile saved.");
    } catch {
      toast.error("Unable to reach the server. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function cancelForm() {
    setFormMode(null);
  }

  async function onSaveExperience(values: ExperienceFormValues, id: string | null) {
    setIsSavingExperience(true);
    try {
      const isNew = id === null;
      const payload = {
        type: values.type,
        title: values.title,
        organization: values.organization || null,
        location: values.location || null,
        startDate: values.startDate || null,
        endDate: values.current ? null : values.endDate || null,
        current: values.current,
        description: values.description || null,
        bullets: values.bullets.map((b) => b.value).filter((b) => b.trim().length > 0),
        ...(isNew ? { sortOrder: experiences.length } : {}),
      };

      const url = isNew ? "/api/profile/experiences" : `/api/profile/experiences/${id}`;
      const method = isNew ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Failed to save entry.");
        return;
      }

      if (isNew) {
        setExperiences((prev) => [...prev, data.experience]);
      } else {
        setExperiences((prev) => prev.map((e) => (e.id === id ? data.experience : e)));
      }

      setFormMode(null);
      toast.success(isNew ? "Entry added." : "Entry updated.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingExperience(false);
    }
  }

  async function onDeleteExperience(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/profile/experiences/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete entry.");
        return;
      }
      setExperiences((prev) => prev.filter((e) => e.id !== id));
      setConfirmDeleteId(null);
      toast.success("Entry deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setDeletingId(null);
    }
  }

  function cancelEducationForm() {
    setEducationFormMode(null);
  }

  async function onSaveEducation(values: EducationFormValues, id?: string) {
    setIsSavingEducation(true);
    try {
      const payload = {
        institution: values.institution,
        degree: values.degree || null,
        field: values.field || null,
        startDate: values.startDate || null,
        endDate: values.endDate || null,
        gpa: values.gpa || null,
        honors: values.honors || null,
      };
      const url = id ? `/api/profile/education/${id}` : "/api/profile/education";
      const method = id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Something went wrong.");
        return;
      }
      if (id) {
        setEducation((prev) => prev.map((e) => (e.id === id ? data.education : e)));
      } else {
        setEducation((prev) => [...prev, data.education]);
      }
      setEducationFormMode(null);
      toast.success(id ? "Education updated." : "Education added.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingEducation(false);
    }
  }

  async function onDeleteEducation(id: string) {
    setDeletingEducationId(id);
    try {
      const res = await fetch(`/api/profile/education/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete education.");
        return;
      }
      setEducation((prev) => prev.filter((e) => e.id !== id));
      setConfirmDeleteEducationId(null);
      toast.success("Education deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setDeletingEducationId(null);
    }
  }

  function cancelSkillForm() {
    setSkillFormMode(null);
  }

  async function onSaveSkill(values: SkillFormValues, id?: string) {
    setIsSavingSkill(true);
    try {
      const payload = {
        name: values.name,
        category: values.category || null,
        proficiency: values.proficiency || null,
        ...(id ? {} : { sortOrder: skills.length }),
      };
      const url = id ? `/api/profile/skills/${id}` : "/api/profile/skills";
      const method = id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Something went wrong.");
        return;
      }
      if (id) {
        setSkills((prev) => prev.map((s) => (s.id === id ? data.skill : s)));
      } else {
        setSkills((prev) => [...prev, data.skill]);
      }
      setSkillFormMode(null);
      toast.success(id ? "Skill updated." : "Skill added.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSavingSkill(false);
    }
  }

  async function onDeleteSkill(id: string) {
    setDeletingSkillId(id);
    try {
      const res = await fetch(`/api/profile/skills/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete skill.");
        return;
      }
      setSkills((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteSkillId(null);
      toast.success("Skill deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setDeletingSkillId(null);
    }
  }

  async function moveSkill(index: number, direction: "up" | "down") {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= skills.length) return;

    const previous = skills;
    const updated = [...skills];
    [updated[index], updated[swapIndex]] = [updated[swapIndex], updated[index]];
    const reordered = updated.map((s, i) => ({ ...s, sortOrder: i }));
    setSkills(reordered);

    try {
      const [r1, r2] = await Promise.all([
        fetch(`/api/profile/skills/${reordered[index].id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: reordered[index].sortOrder }),
        }),
        fetch(`/api/profile/skills/${reordered[swapIndex].id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: reordered[swapIndex].sortOrder }),
        }),
      ]);
      if (!r1.ok || !r2.ok) throw new Error("reorder failed");
    } catch {
      setSkills(previous);
      toast.error("Failed to save new order.");
    }
  }

  async function moveExperience(index: number, direction: "up" | "down") {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= experiences.length) return;

    const previous = experiences;
    const updated = [...experiences];
    [updated[index], updated[swapIndex]] = [updated[swapIndex], updated[index]];
    const reordered = updated.map((e, i) => ({ ...e, sortOrder: i }));
    setExperiences(reordered);

    try {
      const [r1, r2] = await Promise.all([
        fetch(`/api/profile/experiences/${reordered[index].id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: reordered[index].sortOrder }),
        }),
        fetch(`/api/profile/experiences/${reordered[swapIndex].id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: reordered[swapIndex].sortOrder }),
        }),
      ]);
      if (!r1.ok || !r2.ok) throw new Error("reorder failed");
    } catch {
      setExperiences(previous);
      toast.error("Failed to save new order.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground text-sm">
          Your professional background and career preferences.
        </p>
      </div>

      <div className="bg-card ring-foreground/10 flex items-center gap-3 rounded-xl p-4 ring-1">
        {completionCount === completionTotal ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
        ) : (
          <Circle className="text-muted-foreground h-5 w-5 shrink-0" />
        )}
        <div>
          <p className="text-sm font-medium">
            Profile completion: {completionCount} / {completionTotal} fields
          </p>
          <p className="text-muted-foreground text-xs">
            {completionCount === completionTotal
              ? "All key fields are filled out."
              : "Fill in your details to complete your profile."}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-4 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-muted-foreground">Loading profile…</span>
        </div>
      ) : (
        <Form {...form}>
          <div className="flex flex-col gap-6">
            <Card className="w-full max-w-2xl shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">Identity &amp; Contact</CardTitle>
                <CardDescription>Your name and contact information.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-muted/50 text-muted-foreground flex items-center gap-2 rounded-md px-3 py-2 text-xs">
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    First name, last name, and email can only be changed in{" "}
                    <a href="/settings" className="font-medium underline">
                      Settings
                    </a>
                    .
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">First name *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="First name"
                            {...field}
                            disabled
                            className="bg-muted/50 cursor-not-allowed"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Last name *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Last name"
                            {...field}
                            disabled
                            className="bg-muted/50 cursor-not-allowed"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold">Email</label>
                  <Input
                    value={userEmail}
                    disabled
                    className="bg-muted/50 mt-1 cursor-not-allowed"
                  />
                </div>
                <FormField
                  control={form.control}
                  name="headline"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Headline</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Senior Software Engineer" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Phone</FormLabel>
                        <FormControl>
                          <Input placeholder="(555) 123-4567" {...field} />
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
                        <FormLabel className="font-semibold">Location</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. New York, NY" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="linkedIn"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">LinkedIn URL</FormLabel>
                        <FormControl>
                          <Input placeholder="https://linkedin.com/in/..." {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="website"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Website</FormLabel>
                        <FormControl>
                          <Input placeholder="https://your-site.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="w-full max-w-2xl shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">Professional Summary</CardTitle>
                <CardDescription>
                  A brief paragraph about your background and goals.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="summary"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-semibold">Summary</FormLabel>
                      <FormControl>
                        <textarea
                          className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[120px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                          placeholder="Write a brief summary about your professional background, key skills, and career objectives…"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <div className="max-w-2xl">
              <Button
                type="button"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
                onClick={form.handleSubmit(onSubmit)}
              >
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isSubmitting ? "Saving…" : "Save Profile"}
              </Button>
            </div>
          </div>
        </Form>
      )}

      <Card className="w-full max-w-2xl shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Experience</CardTitle>
              <CardDescription>Employment history and project work.</CardDescription>
            </div>
            {formMode === null && (
              <Button variant="outline" size="sm" onClick={() => setFormMode("new")}>
                <Plus className="mr-1 h-4 w-4" />
                Add Entry
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingExperiences ? (
            <div className="flex items-center gap-2 py-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-muted-foreground">Loading…</span>
            </div>
          ) : (
            <>
              {experiences.length === 0 && formMode === null && (
                <p className="text-muted-foreground text-sm">
                  No entries yet. Add your work history and projects.
                </p>
              )}

              {experiences.map((exp, index) => {
                const isEditing =
                  formMode !== null && typeof formMode === "object" && formMode.id === exp.id;

                if (isEditing) {
                  return (
                    <ExperienceEntryForm
                      key={exp.id}
                      defaultValues={{
                        type: exp.type as "employment" | "project",
                        title: exp.title,
                        organization: exp.organization ?? "",
                        location: exp.location ?? "",
                        startDate: toDateInput(exp.startDate),
                        endDate: toDateInput(exp.endDate),
                        current: exp.current,
                        description: exp.description ?? "",
                        bullets: exp.bullets.map((b) => ({ value: b })),
                      }}
                      onSave={(values) => onSaveExperience(values, exp.id)}
                      onCancel={cancelForm}
                      isSaving={isSavingExperience}
                    />
                  );
                }

                return (
                  <div key={exp.id} className="ring-foreground/10 rounded-lg p-3 ring-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">{exp.title}</p>
                          <span className="text-muted-foreground bg-muted rounded px-1.5 py-0.5 text-xs capitalize">
                            {exp.type}
                          </span>
                        </div>
                        {exp.organization && (
                          <p className="text-muted-foreground text-sm">{exp.organization}</p>
                        )}
                        <p className="text-muted-foreground text-xs">
                          {formatDateRange(exp.startDate, exp.endDate, exp.current)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === 0 || formMode !== null}
                          onClick={() => moveExperience(index, "up")}
                          title="Move up"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === experiences.length - 1 || formMode !== null}
                          onClick={() => moveExperience(index, "down")}
                          title="Move down"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={formMode !== null}
                          onClick={() => setFormMode(exp)}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>

                        {confirmDeleteId === exp.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={deletingId === exp.id}
                              onClick={() => onDeleteExperience(exp.id)}
                            >
                              {deletingId === exp.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                "Confirm"
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive h-7 w-7"
                            disabled={formMode !== null}
                            onClick={() => setConfirmDeleteId(exp.id)}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {formMode === "new" && (
                <ExperienceEntryForm
                  onSave={(values) => onSaveExperience(values, null)}
                  onCancel={cancelForm}
                  isSaving={isSavingExperience}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Education Section */}
      <Card className="w-full max-w-2xl shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Education</CardTitle>
              <CardDescription>Degrees, certifications, and coursework.</CardDescription>
            </div>
            {educationFormMode === null && (
              <Button variant="outline" size="sm" onClick={() => setEducationFormMode("new")}>
                <Plus className="mr-1 h-4 w-4" />
                Add Entry
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingEducation ? (
            <div className="flex items-center gap-2 py-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-muted-foreground">Loading…</span>
            </div>
          ) : (
            <>
              {education.length === 0 && educationFormMode === null && (
                <p className="text-muted-foreground text-sm">
                  No entries yet. Add your education history.
                </p>
              )}

              {education.map((edu) => {
                const isEditing =
                  typeof educationFormMode === "object" &&
                  educationFormMode !== null &&
                  educationFormMode.id === edu.id;

                if (isEditing) {
                  return (
                    <EducationEntryForm
                      key={edu.id}
                      defaultValues={edu}
                      isSaving={isSavingEducation}
                      onSave={(values) => onSaveEducation(values, edu.id)}
                      onCancel={cancelEducationForm}
                    />
                  );
                }

                return (
                  <div key={edu.id} className="ring-foreground/10 rounded-lg p-3 ring-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{edu.institution}</p>
                        {(edu.degree || edu.field) && (
                          <p className="text-muted-foreground text-sm">
                            {[edu.degree, edu.field].filter(Boolean).join(", ")}
                          </p>
                        )}
                        {(edu.startDate || edu.endDate) && (
                          <p className="text-muted-foreground text-xs">
                            {formatDateRange(edu.startDate, edu.endDate, !edu.endDate)}
                          </p>
                        )}
                        {(edu.gpa || edu.honors) && (
                          <p className="text-muted-foreground text-xs">
                            {[edu.gpa ? `GPA: ${edu.gpa}` : null, edu.honors]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={educationFormMode !== null}
                          onClick={() => setEducationFormMode(edu)}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {confirmDeleteEducationId === edu.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={deletingEducationId === edu.id}
                              onClick={() => onDeleteEducation(edu.id)}
                            >
                              {deletingEducationId === edu.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                "Confirm"
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setConfirmDeleteEducationId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive h-7 w-7"
                            disabled={educationFormMode !== null}
                            onClick={() => setConfirmDeleteEducationId(edu.id)}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {educationFormMode === "new" && (
                <EducationEntryForm
                  defaultValues={null}
                  isSaving={isSavingEducation}
                  onSave={(values) => onSaveEducation(values)}
                  onCancel={cancelEducationForm}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Skills Section */}
      <Card className="w-full max-w-2xl shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Skills</CardTitle>
              <CardDescription>Technical and professional skills.</CardDescription>
            </div>
            {skillFormMode === null && (
              <Button variant="outline" size="sm" onClick={() => setSkillFormMode("new")}>
                <Plus className="mr-1 h-4 w-4" />
                Add Skill
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingSkills ? (
            <div className="flex items-center gap-2 py-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-muted-foreground">Loading…</span>
            </div>
          ) : (
            <>
              {skills.length === 0 && skillFormMode === null && (
                <p className="text-muted-foreground text-sm">No skills added yet.</p>
              )}

              {skills.map((skill, index) => {
                const isEditing =
                  typeof skillFormMode === "object" &&
                  skillFormMode !== null &&
                  skillFormMode.id === skill.id;

                if (isEditing) {
                  return (
                    <SkillEntryForm
                      key={skill.id}
                      defaultValues={skill}
                      isSaving={isSavingSkill}
                      onSave={(values) => onSaveSkill(values, skill.id)}
                      onCancel={cancelSkillForm}
                    />
                  );
                }

                return (
                  <div key={skill.id} className="ring-foreground/10 rounded-lg p-3 ring-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium">{skill.name}</p>
                          {skill.category && (
                            <span className="text-muted-foreground bg-muted rounded px-1.5 py-0.5 text-xs">
                              {skill.category}
                            </span>
                          )}
                          {skill.proficiency && (
                            <span className="text-muted-foreground bg-muted rounded px-1.5 py-0.5 text-xs">
                              {skill.proficiency}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === 0 || skillFormMode !== null}
                          onClick={() => moveSkill(index, "up")}
                          title="Move up"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === skills.length - 1 || skillFormMode !== null}
                          onClick={() => moveSkill(index, "down")}
                          title="Move down"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={skillFormMode !== null}
                          onClick={() => setSkillFormMode(skill)}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {confirmDeleteSkillId === skill.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={deletingSkillId === skill.id}
                              onClick={() => onDeleteSkill(skill.id)}
                            >
                              {deletingSkillId === skill.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                "Confirm"
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setConfirmDeleteSkillId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive h-7 w-7"
                            disabled={skillFormMode !== null}
                            onClick={() => setConfirmDeleteSkillId(skill.id)}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {skillFormMode === "new" && (
                <SkillEntryForm
                  defaultValues={null}
                  isSaving={isSavingSkill}
                  onSave={(values) => onSaveSkill(values)}
                  onCancel={cancelSkillForm}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ExperienceEntryForm — used for both create and edit
// ---------------------------------------------------------------------------
interface ExperienceEntryFormProps {
  defaultValues?: Partial<ExperienceFormValues>;
  onSave: (values: ExperienceFormValues) => void;
  onCancel: () => void;
  isSaving: boolean;
}

function ExperienceEntryForm({
  defaultValues,
  onSave,
  onCancel,
  isSaving,
}: ExperienceEntryFormProps) {
  const form = useForm<ExperienceFormValues>({
    resolver: zodResolver(experienceSchema),
    defaultValues: {
      type: "employment",
      title: "",
      organization: "",
      location: "",
      startDate: "",
      endDate: "",
      current: false,
      description: "",
      bullets: [],
      ...defaultValues,
    },
  });

  const {
    fields: bulletFields,
    append,
    remove,
    swap,
  } = useFieldArray({
    control: form.control,
    name: "bullets",
  });

  const watchCurrent = useWatch({ control: form.control, name: "current" });

  return (
    <div className="ring-foreground/10 space-y-4 rounded-lg p-4 ring-1">
      <Form {...form}>
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Entry Type</FormLabel>
              <FormControl>
                <select
                  className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                  value={field.value}
                  onChange={field.onChange}
                >
                  <option value="employment">Employment</option>
                  <option value="project">Project</option>
                </select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title *</FormLabel>
              <FormControl>
                <Input placeholder="e.g. Software Engineer" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="organization"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Organization</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Acme Corp" {...field} />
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
                <FormLabel>Location</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. New York, NY" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {!watchCurrent && (
            <FormField
              control={form.control}
              name="endDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>End Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        <FormField
          control={form.control}
          name="current"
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
              <FormLabel className="cursor-pointer font-normal">Currently here</FormLabel>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <textarea
                  className="border-input bg-background min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                  placeholder="Brief description of your role or project…"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-2">
          <p className="text-sm font-medium">Accomplishment Bullets</p>
          {bulletFields.length === 0 && (
            <p className="text-muted-foreground text-xs">No bullets added yet.</p>
          )}
          {bulletFields.map((bulletField, index) => (
            <div key={bulletField.id} className="flex items-center gap-1">
              <FormField
                control={form.control}
                name={`bullets.${index}.value`}
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormControl>
                      <Input placeholder={`Bullet ${index + 1}`} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                disabled={index === 0}
                onClick={() => swap(index, index - 1)}
                title="Move up"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                disabled={index === bulletFields.length - 1}
                onClick={() => swap(index, index + 1)}
                title="Move down"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive h-8 w-8 shrink-0"
                onClick={() => remove(index)}
                title="Remove bullet"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => append({ value: "" })}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Bullet
          </Button>
        </div>

        <div className="flex gap-2 pt-2">
          <Button type="button" disabled={isSaving} onClick={form.handleSubmit(onSave)}>
            {isSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {isSaving ? "Saving…" : "Save Entry"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
        </div>
      </Form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SkillEntryForm — used for both create and edit
// ---------------------------------------------------------------------------
interface SkillEntryFormProps {
  defaultValues: Skill | null;
  isSaving: boolean;
  onSave: (values: SkillFormValues) => void;
  onCancel: () => void;
}

function SkillEntryForm({ defaultValues, isSaving, onSave, onCancel }: SkillEntryFormProps) {
  const form = useForm<SkillFormValues>({
    resolver: zodResolver(skillSchema),
    defaultValues: {
      name: defaultValues?.name ?? "",
      category: defaultValues?.category ?? "",
      proficiency: defaultValues?.proficiency ?? "",
    },
  });

  return (
    <div className="ring-foreground/10 space-y-4 rounded-lg p-4 ring-1">
      <Form {...form}>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Skill Name *</FormLabel>
              <FormControl>
                <Input placeholder="e.g. TypeScript" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Programming Languages" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="proficiency"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Proficiency</FormLabel>
                <FormControl>
                  <select
                    className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                    value={field.value}
                    onChange={field.onChange}
                  >
                    <option value="">— Select —</option>
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex gap-2 pt-2">
          <Button type="button" disabled={isSaving} onClick={form.handleSubmit(onSave)}>
            {isSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {isSaving ? "Saving…" : "Save Skill"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
        </div>
      </Form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// EducationEntryForm — used for both create and edit
// ---------------------------------------------------------------------------
interface EducationEntryFormProps {
  defaultValues: Education | null;
  isSaving: boolean;
  onSave: (values: EducationFormValues) => void;
  onCancel: () => void;
}

function EducationEntryForm({
  defaultValues,
  isSaving,
  onSave,
  onCancel,
}: EducationEntryFormProps) {
  const form = useForm<EducationFormValues>({
    resolver: zodResolver(educationSchema),
    defaultValues: {
      institution: defaultValues?.institution ?? "",
      degree: defaultValues?.degree ?? "",
      field: defaultValues?.field ?? "",
      startDate: toDateInput(defaultValues?.startDate ?? null),
      endDate: toDateInput(defaultValues?.endDate ?? null),
      gpa: defaultValues?.gpa ?? "",
      honors: defaultValues?.honors ?? "",
    },
  });

  return (
    <div className="ring-foreground/10 space-y-4 rounded-lg p-4 ring-1">
      <Form {...form}>
        <FormField
          control={form.control}
          name="institution"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Institution *</FormLabel>
              <FormControl>
                <Input placeholder="e.g. University of California, Berkeley" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="degree"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Degree</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Bachelor of Science" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="field"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Field of Study</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Computer Science" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>End Date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="gpa"
            render={({ field }) => (
              <FormItem>
                <FormLabel>GPA</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. 3.8" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="honors"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Honors / Awards</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Magna Cum Laude" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex gap-2 pt-2">
          <Button type="button" disabled={isSaving} onClick={form.handleSubmit(onSave)}>
            {isSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {isSaving ? "Saving…" : "Save Entry"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
        </div>
      </Form>
    </div>
  );
}
