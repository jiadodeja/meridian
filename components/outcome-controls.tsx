"use client";

import { useState } from "react";
import { Archive, RotateCcw, XCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface OutcomeControlsProps {
  jobId: string;
  currentStage: string;
  outcomeAt: string | null;
  onOutcomeChange: (updatedJob: { stage: string; outcomeAt: string | null }) => void;
}

// ---------------------------------------------------------------------------
// Helper — format date for display
// ---------------------------------------------------------------------------
function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString(undefined, {
    dateStyle: "medium",
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function OutcomeControls({
  jobId,
  currentStage,
  outcomeAt,
  onOutcomeChange,
}: OutcomeControlsProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"archive" | "reject" | "restore" | null>(null);
  const [restoreTarget, setRestoreTarget] = useState("Interested");
  const [isLoadingTarget, setIsLoadingTarget] = useState(false);

  const isFinalStage = currentStage === "Archived" || currentStage === "Rejected";

  // ---------------------------------------------------------------------------
  // Call PATCH /api/jobs/[id] to change the stage
  // ---------------------------------------------------------------------------
  async function changeStage(newStage: string) {
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: newStage }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update job.");
        return;
      }
      onOutcomeChange({
        stage: data.job.stage,
        outcomeAt: data.job.outcomeAt,
      });
      setConfirmAction(null);

      if (newStage === "Archived") {
        toast.success("Job archived. All history preserved.");
      } else if (newStage === "Rejected") {
        toast.success("Job marked as rejected.");
      } else {
        toast.success(`Job restored to "${newStage}" stage.`);
      }
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsUpdating(false);
    }
  }

  // ---------------------------------------------------------------------------
  // When user clicks "Restore", fetch the previous stage first so we can
  // show them WHERE the job will be restored to before they confirm.
  // ---------------------------------------------------------------------------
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

  function handleRestore() {
    changeStage(restoreTarget);
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Outcome</CardTitle>
      </CardHeader>
      <CardContent>
        {/* ---- Show outcome info if job is in a final stage ---- */}
        {isFinalStage ? (
          <div className="space-y-4">
            {/* Status banner */}
            <div
              className={`rounded-md p-3 ${
                currentStage === "Archived" ? "bg-gray-100 text-gray-700" : "bg-red-50 text-red-700"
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
              {outcomeAt && (
                <p className="mt-1 text-xs opacity-75">Since {formatDate(outcomeAt)}</p>
              )}
            </div>

            {/* Restore button with confirmation */}
            {confirmAction === "restore" ? (
              <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3">
                <p className="text-sm text-blue-800">Restore this job to your active pipeline?</p>
                <p className="text-xs text-blue-600">
                  It will move back to &quot;{restoreTarget}&quot; stage. All history is preserved.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" disabled={isUpdating} onClick={handleRestore}>
                    {isUpdating ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="mr-1 h-3.5 w-3.5" />
                    )}
                    Yes, Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isUpdating}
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
          /* ---- Job is active — show archive/reject options ---- */
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              Move this job to a final outcome when it&apos;s no longer active.
            </p>

            {/* Archive with confirmation */}
            {confirmAction === "archive" ? (
              <div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3">
                <p className="text-sm text-gray-700">
                  Archive &quot;{currentStage}&quot; → &quot;Archived&quot;?
                </p>
                <p className="text-xs text-gray-500">
                  All interviews, follow-ups, notes, and documents will be preserved.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" disabled={isUpdating} onClick={() => changeStage("Archived")}>
                    {isUpdating ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Archive className="mr-1 h-3.5 w-3.5" />
                    )}
                    Yes, Archive
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isUpdating}
                    onClick={() => setConfirmAction(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : confirmAction === "reject" ? (
              <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3">
                <p className="text-sm text-red-700">Mark as rejected?</p>
                <p className="text-xs text-red-500">
                  All history will be preserved. You can restore it later.
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isUpdating}
                    onClick={() => changeStage("Rejected")}
                  >
                    {isUpdating ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <XCircle className="mr-1 h-3.5 w-3.5" />
                    )}
                    Yes, Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isUpdating}
                    onClick={() => setConfirmAction(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setConfirmAction("archive")}
                >
                  <Archive className="mr-2 h-4 w-4" />
                  Archive Job
                </Button>
                <Button
                  variant="outline"
                  className="w-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setConfirmAction("reject")}
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Mark as Rejected
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
