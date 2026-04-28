"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Pencil, Trash2, X, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Interview {
  id: string;
  roundType: string;
  date: string;
  notes: string | null;
}

interface InterviewTrackerProps {
  jobId: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const ROUND_TYPES = [
  "Phone Screen",
  "Technical",
  "Behavioral",
  "System Design",
  "Take-Home",
  "Final",
  "Other",
] as const;

// ---------------------------------------------------------------------------
// Helper — format ISO date string for display
// ---------------------------------------------------------------------------
function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Helper — format ISO date to datetime-local input value
function toDateTimeLocal(isoString: string): string {
  const d = new Date(isoString);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function InterviewTracker({ jobId }: InterviewTrackerProps) {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [roundType, setRoundType] = useState<string>("Phone Screen");
  const [date, setDate] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // ---------------------------------------------------------------------------
  // Fetch interviews on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/jobs/${jobId}/interviews`);
        if (res.ok) {
          const data = await res.json();
          setInterviews(data.interviews);
        }
      } catch {
        toast.error("Failed to load interviews.");
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [jobId]);

  // ---------------------------------------------------------------------------
  // Reset form
  // ---------------------------------------------------------------------------
  function resetForm() {
    setShowForm(false);
    setEditingId(null);
    setRoundType("Phone Screen");
    setDate("");
    setNotes("");
  }

  // ---------------------------------------------------------------------------
  // Open form for editing an existing interview
  // ---------------------------------------------------------------------------
  function startEdit(interview: Interview) {
    setEditingId(interview.id);
    setRoundType(interview.roundType);
    setDate(toDateTimeLocal(interview.date));
    setNotes(interview.notes ?? "");
    setShowForm(true);
  }

  // ---------------------------------------------------------------------------
  // Save (create or update)
  // ---------------------------------------------------------------------------
  async function handleSave() {
    if (!date) {
      toast.error("Please select a date and time.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingId) {
        // UPDATE existing interview
        const res = await fetch(`/api/jobs/${jobId}/interviews`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingId,
            roundType,
            date: new Date(date).toISOString(),
            notes: notes || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Failed to update interview.");
          return;
        }
        // Replace the updated interview in the list
        setInterviews((prev) => prev.map((i) => (i.id === editingId ? data.interview : i)));
        toast.success("Interview updated.");
      } else {
        // CREATE new interview
        const res = await fetch(`/api/jobs/${jobId}/interviews`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundType,
            date: new Date(date).toISOString(),
            notes: notes || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Failed to add interview.");
          return;
        }
        setInterviews((prev) =>
          [...prev, data.interview].sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
          )
        );
        toast.success("Interview added.");
      }
      resetForm();
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------
  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/jobs/${jobId}/interviews`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        toast.error("Failed to delete interview.");
        return;
      }
      setInterviews((prev) => prev.filter((i) => i.id !== id));
      toast.success("Interview deleted.");
    } catch {
      toast.error("Unable to reach the server.");
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Interviews</CardTitle>
          {!showForm && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              <Plus className="mr-1 h-4 w-4" />
              Add
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading interviews…
          </div>
        ) : (
          <>
            {/* ---- Add / Edit Form ---- */}
            {showForm && (
              <div className="mb-4 space-y-3 rounded-md border p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {editingId ? "Edit Interview" : "New Interview"}
                  </span>
                  <Button variant="ghost" size="sm" onClick={resetForm}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Round Type */}
                <div>
                  <Label htmlFor="roundType">Round Type</Label>
                  <select
                    id="roundType"
                    className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
                    value={roundType}
                    onChange={(e) => setRoundType(e.target.value)}
                  >
                    {ROUND_TYPES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date & Time */}
                <div>
                  <Label htmlFor="interviewDate">Date & Time</Label>
                  <Input
                    id="interviewDate"
                    type="datetime-local"
                    className="mt-1"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                {/* Notes */}
                <div>
                  <Label htmlFor="interviewNotes">Notes</Label>
                  <textarea
                    id="interviewNotes"
                    className="border-input bg-background mt-1 min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                    placeholder="Interviewer name, prep notes, links…"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                {/* Save button */}
                <Button className="w-full" disabled={isSaving} onClick={handleSave}>
                  {isSaving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  {isSaving ? "Saving…" : editingId ? "Update Interview" : "Add Interview"}
                </Button>
              </div>
            )}

            {/* ---- Interview List ---- */}
            {interviews.length === 0 && !showForm ? (
              <p className="text-muted-foreground text-sm">No interviews scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {interviews.map((interview) => (
                  <div
                    key={interview.id}
                    className="flex items-start justify-between rounded-md border p-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                          {interview.roundType}
                        </span>
                        <span className="text-muted-foreground text-sm">
                          {formatDateTime(interview.date)}
                        </span>
                      </div>
                      {interview.notes && (
                        <p className="text-muted-foreground text-sm">{interview.notes}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        aria-label="Edit interview"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(interview)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        aria-label="Delete interview"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(interview.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
