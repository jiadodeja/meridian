"use client";

import { useEffect, useState } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";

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

const experienceSchema = z
  .object({
    type: z.enum(["employment", "project"]),
    title: z.string().min(1, "Title is required").max(200),
    organization: z.string().max(200).optional(),
    location: z.string().max(200).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    current: z.boolean(),
    description: z.string().max(2000).optional(),
    bullets: z.array(z.object({ value: z.string().max(500) })),
  })
  .refine(
    (data) => {
      // Skip check if either date is missing or if "Currently here" is checked
      if (!data.startDate || !data.endDate || data.current) return true;
      return new Date(data.startDate) <= new Date(data.endDate);
    },
    {
      message: "End date must be after start date",
      path: ["endDate"], // This tells Zod to show the error on the endDate field
    }
  );

type ExperienceFormValues = z.infer<typeof experienceSchema>;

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
// ExperienceSection
// ---------------------------------------------------------------------------
export function ExperienceSection() {
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/profile/experiences", { signal: controller.signal });
        if (!res.ok) {
          setIsError(true);
          return;
        }
        const data = await res.json();
        setExperiences(data.experiences ?? []);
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

  async function onSave(values: ExperienceFormValues, id: string | null) {
    setIsSaving(true);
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
      setIsSaving(false);
    }
  }

  async function onDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/profile/experiences/${id}`, { method: "DELETE" });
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

  async function move(index: number, direction: "up" | "down") {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= experiences.length) return;

    const previous = experiences;
    const updated = [...experiences];
    [updated[index], updated[swapIndex]] = [updated[swapIndex], updated[index]];
    const reordered = updated.map((e, i) => ({ ...e, sortOrder: i }));
    setExperiences(reordered);
    setIsReordering(true);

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
    } finally {
      setIsReordering(false);
    }
  }

  return (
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
            {!isError && experiences.length === 0 && formMode === null && (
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
                    onSave={(values) => onSave(values, exp.id)}
                    onCancel={cancelForm}
                    isSaving={isSaving}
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
                        disabled={index === 0 || formMode !== null || isReordering}
                        onClick={() => move(index, "up")}
                        title="Move up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={
                          index === experiences.length - 1 || formMode !== null || isReordering
                        }
                        onClick={() => move(index, "down")}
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
                            onClick={() => onDelete(exp.id)}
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
                onSave={(values) => onSave(values, null)}
                onCancel={cancelForm}
                isSaving={isSaving}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// ExperienceEntryForm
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
