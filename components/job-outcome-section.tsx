"use client";

import { useState } from "react";
import {
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Archive,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Save,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const OUTCOMES = ["Accepted", "Rejected", "No Response", "Archived"] as const;

// Maps each outcome to the pipeline stage it auto-sets
const outcomeToStage: Record<string, string> = {
  Accepted: "Offer",
  Rejected: "Rejected",
  "No Response": "Archived",
  Archived: "Archived",
};

// Visual config for each outcome type
const outcomeConfig: Record<string, { icon: typeof CheckCircle2; color: string; bg: string }> = {
  Accepted: {
    icon: CheckCircle2,
    color: "text-green-700",
    bg: "bg-green-50 border-green-200",
  },
  Rejected: {
    icon: XCircle,
    color: "text-red-700",
    bg: "bg-red-50 border-red-200",
  },
  "No Response": {
    icon: Clock,
    color: "text-yellow-700",
    bg: "bg-yellow-50 border-yellow-200",
  },
  Archived: {
    icon: Archive,
    color: "text-gray-700",
    bg: "bg-gray-50 border-gray-200",
  },
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface JobOutcomeSectionProps {
  jobId: string;
  currentStage: string;
  currentOutcome: string | null;
  currentOutcomeNotes: string | null;
  currentOutcomeAt: string | null;
  /** Called after any change — parent updates its job state */
  onOutcomeChange: (updated: {
    stage: string;
    outcome: string | null;
    outcomeNotes: string | null;
    outcomeAt: string | null;
  }) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().split("T")[0];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function JobOutcomeSection({
  jobId,
  currentStage,
  currentOutcome,
  currentOutcomeNotes,
  currentOutcomeAt,
  onOutcomeChange,
}: JobOutcomeSectionProps) {
  // ---- UI state ----
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // ---- Form state ----
  const [outcome, setOutcome] = useState(currentOutcome ?? "");
  const [outcomeNotes, setOutcomeNotes] = useState(currentOutcomeNotes ?? "");
  const [outcomeAt, setOutcomeAt] = useState(toDateInput(currentOutcomeAt));

  // ---- Confirmation state ----
  // "save-outcome" | "clear-outcome" | "restore" | null
  const [confirmAction, setConfirmAction] = useState<
    "save-outcome" | "clear-outcome" | "restore" | null
  >(null);

  // ---- Restore state ----
  const [restoreTarget, setRestoreTarget] = useState("Interested");
  const [isLoadingTarget, setIsLoadingTarget] = useState(false);

  // ---- Loading state ----
  const [isSaving, setIsSaving] = useState(false);

  // ---- Derived booleans ----
  const isFinalStage = currentStage === "Archived" || currentStage === "Rejected";
  const hasSavedOutcome = !!currentOutcome;

  // =========================================================================
  // HANDLER: Save outcome (called AFTER user confirms)
  // =========================================================================
  async function confirmSaveOutcome() {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome: outcome || null,
          outcomeNotes: outcomeNotes || null,
          outcomeAt: outcomeAt || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save outcome.");
        return;
      }
      // Tell parent to update its state
      onOutcomeChange({
        stage: data.job.stage,
        outcome: data.job.outcome,
        outcomeNotes: data.job.outcomeNotes,
        outcomeAt: data.job.outcomeAt,
      });
      setConfirmAction(null);
      setIsEditing(false);
      toast.success(
        `Outcome set to "${outcome}". Stage moved to "${outcomeToStage[outcome] ?? data.job.stage}".`
      );
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // =========================================================================
  // HANDLER: Clear outcome (called AFTER user confirms)
  // =========================================================================
  async function confirmClearOutcome() {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome: null,
          outcomeNotes: null,
          outcomeAt: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to clear outcome.");
        return;
      }
      setOutcome("");
      setOutcomeNotes("");
      setOutcomeAt("");
      setConfirmAction(null);
      setIsEditing(false);
      onOutcomeChange({
        stage: data.job.stage,
        outcome: null,
        outcomeNotes: null,
        outcomeAt: null,
      });
      toast.success("Outcome cleared.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // =========================================================================
  // HANDLER: Restore job (fetch previous stage, then confirm, then execute)
  // =========================================================================
  async function startRestore() {
    setIsLoadingTarget(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/previous-stage`);
      if (res.ok) {
        const data = await res.json();
        setRestoreTarget(data.previousStage);
      } else {
        setRestoreTarget("Interested");
      }
    } catch {
      setRestoreTarget("Interested");
    } finally {
      setIsLoadingTarget(false);
      setConfirmAction("restore");
    }
  }

  async function confirmRestore() {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: restoreTarget }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to restore job.");
        return;
      }
      // Reset local form since outcome is cleared on restore
      setOutcome("");
      setOutcomeNotes("");
      setOutcomeAt("");
      setConfirmAction(null);
      onOutcomeChange({
        stage: data.job.stage,
        outcome: data.job.outcome ?? null,
        outcomeNotes: data.job.outcomeNotes ?? null,
        outcomeAt: data.job.outcomeAt ?? null,
      });
      toast.success(`Job restored to "${restoreTarget}" stage.`);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // =========================================================================
  // HANDLER: User clicks "Save Outcome" button → show confirmation first
  // =========================================================================
  function handleSaveClick() {
    if (!outcome) {
      toast.error("Please select an outcome.");
      return;
    }
    setConfirmAction("save-outcome");
  }

  // =========================================================================
  // HANDLER: User clicks "Change Outcome" → open form for editing
  // =========================================================================
  function startEditing() {
    setOutcome(currentOutcome ?? "");
    setOutcomeNotes(currentOutcomeNotes ?? "");
    setOutcomeAt(toDateInput(currentOutcomeAt));
    setIsEditing(true);
    setConfirmAction(null);
  }

  // Cancel any in-progress action
  function cancelAction() {
    setConfirmAction(null);
    if (hasSavedOutcome) {
      // Reset form back to saved values
      setOutcome(currentOutcome ?? "");
      setOutcomeNotes(currentOutcomeNotes ?? "");
      setOutcomeAt(toDateInput(currentOutcomeAt));
      setIsEditing(false);
    }
  }

  // =========================================================================
  // RENDER
  // =========================================================================
  return (
    <Card className="shadow-sm">
      {/* ---- Collapsible Header ---- */}
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Job Outcome</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            aria-label={isCollapsed ? "Expand job outcome" : "Collapse job outcome"}
            onClick={() => setIsCollapsed((prev) => !prev)}
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>

      {/* ---- Collapsible Content ---- */}
      {!isCollapsed && (
        <CardContent>
          {/* ============================================================= */}
          {/* STATE: Job is in a final stage (Archived / Rejected) — LOCKED */}
          {/* ============================================================= */}
          {isFinalStage ? (
            <div className="space-y-4">
              {/* Status banner */}
              <div
                className={`rounded-md p-3 ${
                  currentStage === "Archived"
                    ? "bg-gray-100 text-gray-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                <div className="flex items-center gap-2">
                  {currentStage === "Archived" ? (
                    <Archive className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <span className="text-sm font-medium">
                    {currentStage === "Archived" ? "This job is archived" : "This job was rejected"}
                  </span>
                </div>
                {currentOutcomeAt && (
                  <p className="mt-1 text-xs opacity-75">Since {formatDate(currentOutcomeAt)}</p>
                )}
              </div>

              {/* Show saved outcome details if they exist */}
              {hasSavedOutcome && outcomeConfig[currentOutcome!] && (
                <div className={`rounded-md border p-3 ${outcomeConfig[currentOutcome!].bg}`}>
                  <div className="flex items-center gap-2">
                    {(() => {
                      const Icon = outcomeConfig[currentOutcome!].icon;
                      return <Icon className={`h-4 w-4 ${outcomeConfig[currentOutcome!].color}`} />;
                    })()}
                    <span className={`text-sm font-medium ${outcomeConfig[currentOutcome!].color}`}>
                      Outcome: {currentOutcome}
                    </span>
                  </div>
                  {currentOutcomeNotes && (
                    <p className="mt-1.5 text-xs opacity-75">{currentOutcomeNotes}</p>
                  )}
                </div>
              )}

              {/* Locked message */}
              <p className="text-muted-foreground text-xs">
                Restore this job to the active pipeline before changing the outcome.
              </p>

              {/* Restore button → confirmation */}
              {confirmAction === "restore" ? (
                <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3">
                  <p className="text-sm text-blue-800">Restore this job to your active pipeline?</p>
                  <p className="text-xs text-blue-600">
                    It will move back to &quot;{restoreTarget}&quot; stage. Outcome data will be
                    cleared so you can set a new one. All history is preserved.
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" disabled={isSaving} onClick={confirmRestore}>
                      {isSaving ? (
                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-1 h-3.5 w-3.5" />
                      )}
                      Yes, Restore
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => setConfirmAction(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={isLoadingTarget}
                  onClick={startRestore}
                >
                  {isLoadingTarget ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="mr-2 h-4 w-4" />
                  )}
                  {isLoadingTarget ? "Loading…" : "Restore to Active Pipeline"}
                </Button>
              )}
            </div>
          ) : (
            /* ============================================================= */
            /* STATE: Job is ACTIVE                                          */
            /* ============================================================= */
            <div className="space-y-4">
              {/* Show saved outcome banner (when not editing) */}
              {hasSavedOutcome && !isEditing && outcomeConfig[currentOutcome!] && (
                <div>
                  <div className={`rounded-md border p-3 ${outcomeConfig[currentOutcome!].bg}`}>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const Icon = outcomeConfig[currentOutcome!].icon;
                        return (
                          <Icon className={`h-4 w-4 ${outcomeConfig[currentOutcome!].color}`} />
                        );
                      })()}
                      <span
                        className={`text-sm font-medium ${outcomeConfig[currentOutcome!].color}`}
                      >
                        {currentOutcome}
                      </span>
                      {currentOutcomeAt && (
                        <span className="text-xs opacity-75">— {formatDate(currentOutcomeAt)}</span>
                      )}
                    </div>
                    {currentOutcomeNotes && (
                      <p className="mt-1.5 text-xs opacity-75">{currentOutcomeNotes}</p>
                    )}
                  </div>

                  {/* Change / Clear buttons */}
                  {confirmAction === "clear-outcome" ? (
                    <div className="mt-3 space-y-2 rounded-md border border-red-200 bg-red-50 p-3">
                      <p className="text-sm text-red-700">Clear the outcome for this job?</p>
                      <p className="text-xs text-red-500">
                        The stage will remain at &quot;{currentStage}&quot; but the outcome record
                        will be removed.
                      </p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isSaving}
                          onClick={confirmClearOutcome}
                        >
                          {isSaving ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="mr-1 h-3.5 w-3.5" />
                          )}
                          Yes, Clear
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSaving}
                          onClick={() => setConfirmAction(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <Button variant="outline" size="sm" onClick={startEditing}>
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Change Outcome
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => setConfirmAction("clear-outcome")}
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" />
                        Clear
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Outcome form — show when no saved outcome OR when editing */}
              {(!hasSavedOutcome || isEditing) && (
                <div className="space-y-4">
                  {!hasSavedOutcome && (
                    <p className="text-muted-foreground text-sm">
                      Record the final result of this job application.
                    </p>
                  )}

                  {/* Outcome dropdown */}
                  <div>
                    <Label htmlFor="outcomeSelect">Outcome</Label>
                    <select
                      id="outcomeSelect"
                      className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      value={outcome}
                      onChange={(e) => {
                        setOutcome(e.target.value);
                        setConfirmAction(null); // reset any pending confirmation
                      }}
                    >
                      <option value="">— Select outcome —</option>
                      {OUTCOMES.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    {/* Stage hint */}
                    {outcome && outcomeToStage[outcome] && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        This will move the job to{" "}
                        <strong>&quot;{outcomeToStage[outcome]}&quot;</strong> stage.
                      </p>
                    )}
                  </div>

                  {/* Date picker */}
                  <div>
                    <Label htmlFor="outcomeDate">Outcome Date</Label>
                    <Input
                      id="outcomeDate"
                      type="date"
                      className="mt-1"
                      value={outcomeAt}
                      onChange={(e) => setOutcomeAt(e.target.value)}
                    />
                    <p className="text-muted-foreground mt-1 text-xs">
                      Defaults to today if left empty.
                    </p>
                  </div>

                  {/* Notes */}
                  <div>
                    <Label htmlFor="outcomeNotes">Notes</Label>
                    <textarea
                      id="outcomeNotes"
                      className="border-input bg-background mt-1 min-h-[80px] w-full rounded-md border px-3 py-2 text-sm"
                      placeholder="e.g. Recruiter mentioned they went with another candidate..."
                      value={outcomeNotes}
                      onChange={(e) => setOutcomeNotes(e.target.value)}
                    />
                  </div>

                  {/* ---- Confirmation step for saving ---- */}
                  {confirmAction === "save-outcome" ? (
                    <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3">
                      <p className="text-sm text-blue-800">Set outcome to &quot;{outcome}&quot;?</p>
                      <p className="text-xs text-blue-600">
                        This will move the job to &quot;{outcomeToStage[outcome]}&quot; stage.{" "}
                        {outcomeNotes && "Your notes will be saved."}
                      </p>
                      <div className="flex gap-2">
                        <Button size="sm" disabled={isSaving} onClick={confirmSaveOutcome}>
                          {isSaving ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          )}
                          Yes, Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSaving}
                          onClick={cancelAction}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button className="flex-1" disabled={!outcome} onClick={handleSaveClick}>
                        <Save className="mr-2 h-4 w-4" />
                        Save Outcome
                      </Button>
                      {isEditing && (
                        <Button variant="outline" onClick={cancelAction}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
