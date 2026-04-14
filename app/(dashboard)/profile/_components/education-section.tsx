"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";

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
// Types + schema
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

type FormMode = null | "new" | Education;

const educationSchema = z
  .object({
    institution: z.string().min(1, "Institution is required").max(200),
    degree: z.string().max(200).optional(),
    field: z.string().max(200).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    gpa: z.string().max(10).optional(),
    honors: z.string().max(200).optional(),
  })
  .refine(
    (data) => {
      if (!data.startDate || !data.endDate) return true;
      return new Date(data.startDate) <= new Date(data.endDate);
    },
    {
      message: "End date must be after start date",
      path: ["endDate"],
    }
  );

type EducationFormValues = z.infer<typeof educationSchema>;

// ---------------------------------------------------------------------------
// Helpers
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
// EducationSection
// ---------------------------------------------------------------------------
export function EducationSection() {
  const [education, setEducation] = useState<Education[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/profile/education", { signal: controller.signal });
        if (!res.ok) {
          setIsError(true);
          return;
        }
        const data = await res.json();
        setEducation(data.education ?? []);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setIsError(true);
      } finally {
        setIsLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, []);

  function cancelForm() {
    setFormMode(null);
  }

  async function onSave(values: EducationFormValues, id?: string) {
    setIsSaving(true);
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
      setFormMode(null);
      toast.success(id ? "Education updated." : "Education added.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  async function onDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/profile/education/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete education.");
        return;
      }
      setEducation((prev) => prev.filter((e) => e.id !== id));
      setConfirmDeleteId(null);
      toast.success("Education deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card className="w-full max-w-2xl shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">Education</CardTitle>
            <CardDescription>Degrees, certifications, and coursework.</CardDescription>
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
        {isLoading ? (
          <div className="flex items-center gap-2 py-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-muted-foreground">Loading…</span>
          </div>
        ) : (
          <>
            {isError && (
              <p className="text-destructive text-sm">Failed to load. Please refresh the page.</p>
            )}
            {!isError && education.length === 0 && formMode === null && (
              <p className="text-muted-foreground text-sm">
                No entries yet. Add your education history.
              </p>
            )}

            {education.map((edu) => {
              const isEditing =
                typeof formMode === "object" && formMode !== null && formMode.id === edu.id;

              if (isEditing) {
                return (
                  <EducationEntryForm
                    key={edu.id}
                    defaultValues={edu}
                    isSaving={isSaving}
                    onSave={(values) => onSave(values, edu.id)}
                    onCancel={cancelForm}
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
                        disabled={formMode !== null}
                        onClick={() => setFormMode(edu)}
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {confirmDeleteId === edu.id ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="destructive"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={deletingId === edu.id}
                            onClick={() => onDelete(edu.id)}
                          >
                            {deletingId === edu.id ? (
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
                          onClick={() => setConfirmDeleteId(edu.id)}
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
              <EducationEntryForm
                defaultValues={null}
                isSaving={isSaving}
                onSave={(values) => onSave(values)}
                onCancel={cancelForm}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// EducationEntryForm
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
