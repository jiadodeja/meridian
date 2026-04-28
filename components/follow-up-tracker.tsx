"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Pencil, Trash2, X, Save, Check, Undo2, Clock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface FollowUp {
  id: string;
  title: string;
  dueDate: string;
  notes: string | null;
  completedAt: string | null;
}

interface FollowUpTrackerProps {
  jobId: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString(undefined, {
    dateStyle: "medium",
  });
}

function toDateInput(isoString: string): string {
  return new Date(isoString).toISOString().split("T")[0];
}

/** Returns true if the due date is in the past and the task is not completed */
function isOverdue(followUp: FollowUp): boolean {
  if (followUp.completedAt) return false;
  return new Date(followUp.dueDate) < new Date();
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function FollowUpTracker({ jobId }: FollowUpTrackerProps) {
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");

  // ---------------------------------------------------------------------------
  // Fetch follow-ups on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/jobs/${jobId}/follow-ups`);
        if (res.ok) {
          const data = await res.json();
          setFollowUps(data.followUps);
        }
      } catch {
        toast.error("Failed to load follow-ups.");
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
    setTitle("");
    setDueDate("");
    setNotes("");
  }

  // ---------------------------------------------------------------------------
  // Open form for editing
  // ---------------------------------------------------------------------------
  function startEdit(followUp: FollowUp) {
    setEditingId(followUp.id);
    setTitle(followUp.title);
    setDueDate(toDateInput(followUp.dueDate));
    setNotes(followUp.notes ?? "");
    setShowForm(true);
  }

  // ---------------------------------------------------------------------------
  // Save (create or update)
  // ---------------------------------------------------------------------------
  async function handleSave() {
    if (!title.trim()) {
      toast.error("Please enter a title.");
      return;
    }
    if (!dueDate) {
      toast.error("Please select a due date.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingId) {
        // UPDATE
        const res = await fetch(`/api/jobs/${jobId}/follow-ups`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingId,
            title,
            dueDate: new Date(dueDate).toISOString(),
            notes: notes || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Failed to update follow-up.");
          return;
        }
        setFollowUps((prev) => prev.map((f) => (f.id === editingId ? data.followUp : f)));
        toast.success("Follow-up updated.");
      } else {
        // CREATE
        const res = await fetch(`/api/jobs/${jobId}/follow-ups`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            dueDate: new Date(dueDate).toISOString(),
            notes: notes || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Failed to add follow-up.");
          return;
        }
        setFollowUps((prev) =>
          [...prev, data.followUp].sort(
            (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
          )
        );
        toast.success("Follow-up added.");
      }
      resetForm();
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Toggle complete / undo
  // ---------------------------------------------------------------------------
  async function toggleComplete(followUp: FollowUp) {
    const markDone = !followUp.completedAt;
    try {
      const res = await fetch(`/api/jobs/${jobId}/follow-ups`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: followUp.id, completed: markDone }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update status.");
        return;
      }
      setFollowUps((prev) => prev.map((f) => (f.id === followUp.id ? data.followUp : f)));
      toast.success(markDone ? "Marked as done." : "Marked as pending.");
    } catch {
      toast.error("Unable to reach the server.");
    }
  }

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------
  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/jobs/${jobId}/follow-ups`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        toast.error("Failed to delete follow-up.");
        return;
      }
      setFollowUps((prev) => prev.filter((f) => f.id !== id));
      toast.success("Follow-up deleted.");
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
          <div>
            <CardTitle className="text-base">Follow-Ups & Reminders</CardTitle>
            {followUps.length > 0 && (
              <p className="text-muted-foreground mt-1 text-xs">
                {followUps.filter((f) => f.completedAt).length} of {followUps.length} completed
                {followUps.filter((f) => !f.completedAt && new Date(f.dueDate) < new Date())
                  .length > 0 && (
                  <span className="ml-1 font-medium text-red-600">
                    ·{" "}
                    {
                      followUps.filter((f) => !f.completedAt && new Date(f.dueDate) < new Date())
                        .length
                    }{" "}
                    overdue
                  </span>
                )}
              </p>
            )}
          </div>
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
            Loading follow-ups…
          </div>
        ) : (
          <>
            {/* ---- Add / Edit Form ---- */}
            {showForm && (
              <div className="mb-4 space-y-3 rounded-md border p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {editingId ? "Edit Follow-Up" : "New Follow-Up"}
                  </span>
                  <Button variant="ghost" size="sm" onClick={resetForm}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Title */}
                <div>
                  <Label htmlFor="followUpTitle">Title</Label>
                  <Input
                    id="followUpTitle"
                    className="mt-1"
                    placeholder="e.g. Send thank-you email"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                {/* Due Date */}
                <div>
                  <Label htmlFor="followUpDueDate">Due Date</Label>
                  <Input
                    id="followUpDueDate"
                    type="date"
                    className="mt-1"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>

                {/* Notes */}
                <div>
                  <Label htmlFor="followUpNotes">Notes</Label>
                  <textarea
                    id="followUpNotes"
                    className="border-input bg-background mt-1 min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                    placeholder="Any extra details…"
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
                  {isSaving ? "Saving…" : editingId ? "Update Follow-Up" : "Add Follow-Up"}
                </Button>
              </div>
            )}

            {/* ---- Follow-Up List ---- */}
            {followUps.length === 0 && !showForm ? (
              <p className="text-muted-foreground text-sm">No follow-ups yet.</p>
            ) : (
              <div className="space-y-3">
                {followUps.map((followUp) => (
                  <div
                    key={followUp.id}
                    className={`flex items-start justify-between rounded-md border p-3 ${
                      followUp.completedAt ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Complete / Undo button */}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-0.5 h-6 w-6 p-0"
                        onClick={() => toggleComplete(followUp)}
                        title={followUp.completedAt ? "Mark as pending" : "Mark as done"}
                      >
                        {followUp.completedAt ? (
                          <Undo2 className="text-muted-foreground h-4 w-4" />
                        ) : (
                          <Check className="h-4 w-4 text-green-600" />
                        )}
                      </Button>

                      <div className="space-y-1">
                        {/* Title */}
                        <p
                          className={`text-sm font-medium ${
                            followUp.completedAt ? "line-through" : ""
                          }`}
                        >
                          {followUp.title}
                        </p>

                        {/* Due date + overdue badge */}
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground flex items-center gap-1 text-xs">
                            <Clock className="h-3 w-3" />
                            Due {formatDate(followUp.dueDate)}
                          </span>
                          {isOverdue(followUp) && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                              Overdue
                            </span>
                          )}
                          {followUp.completedAt && (
                            <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
                              Done
                            </span>
                          )}
                        </div>

                        {/* Notes */}
                        {followUp.notes && (
                          <p className="text-muted-foreground text-xs">{followUp.notes}</p>
                        )}
                      </div>
                    </div>

                    {/* Edit / Delete */}
                    <div className="flex gap-1">
                      <Button
                        aria-label="Edit follow-up"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(followUp)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        aria-label="Delete follow-up"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(followUp.id)}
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
