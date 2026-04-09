"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";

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
interface Skill {
  id: string;
  name: string;
  category: string | null;
  proficiency: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

type FormMode = null | "new" | Skill;

const skillSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  category: z.string().max(100).optional(),
  proficiency: z.string().max(50).optional(),
});

type SkillFormValues = z.infer<typeof skillSchema>;

// ---------------------------------------------------------------------------
// SkillsSection
// ---------------------------------------------------------------------------
export function SkillsSection() {
  const [skills, setSkills] = useState<Skill[]>([]);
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
        const res = await fetch("/api/profile/skills", { signal: controller.signal });
        if (!res.ok) {
          setIsError(true);
          return;
        }
        const data = await res.json();
        setSkills(data.skills ?? []);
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

  async function onSave(values: SkillFormValues, id?: string) {
    setIsSaving(true);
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
      setFormMode(null);
      toast.success(id ? "Skill updated." : "Skill added.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  async function onDelete(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/profile/skills/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete skill.");
        return;
      }
      setSkills((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteId(null);
      toast.success("Skill deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setDeletingId(null);
    }
  }

  async function move(index: number, direction: "up" | "down") {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= skills.length) return;

    const previous = skills;
    const updated = [...skills];
    [updated[index], updated[swapIndex]] = [updated[swapIndex], updated[index]];
    const reordered = updated.map((s, i) => ({ ...s, sortOrder: i }));
    setSkills(reordered);
    setIsReordering(true);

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
    } finally {
      setIsReordering(false);
    }
  }

  return (
    <Card className="w-full max-w-2xl shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">Skills</CardTitle>
            <CardDescription>Technical and professional skills.</CardDescription>
          </div>
          {formMode === null && (
            <Button variant="outline" size="sm" onClick={() => setFormMode("new")}>
              <Plus className="mr-1 h-4 w-4" />
              Add Skill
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
            {!isError && skills.length === 0 && formMode === null && (
              <p className="text-muted-foreground text-sm">No skills added yet.</p>
            )}

            {skills.map((skill, index) => {
              const isEditing =
                typeof formMode === "object" && formMode !== null && formMode.id === skill.id;

              if (isEditing) {
                return (
                  <SkillEntryForm
                    key={skill.id}
                    defaultValues={skill}
                    isSaving={isSaving}
                    onSave={(values) => onSave(values, skill.id)}
                    onCancel={cancelForm}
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
                        disabled={index === skills.length - 1 || formMode !== null || isReordering}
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
                        onClick={() => setFormMode(skill)}
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {confirmDeleteId === skill.id ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="destructive"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={deletingId === skill.id}
                            onClick={() => onDelete(skill.id)}
                          >
                            {deletingId === skill.id ? (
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
                          onClick={() => setConfirmDeleteId(skill.id)}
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
              <SkillEntryForm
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
// SkillEntryForm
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
