"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const STAGES = [
  "Interested",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Archived",
] as const;

export type Stage = (typeof STAGES)[number];

export const stageBadgeColors: Record<Stage, string> = {
  Interested: "bg-blue-100 text-blue-800",
  Applied: "bg-yellow-100 text-yellow-800",
  Interview: "bg-purple-100 text-purple-800",
  Offer: "bg-green-100 text-green-800",
  Rejected: "bg-red-100 text-red-800",
  Archived: "bg-gray-100 text-gray-600",
};

interface UpdatedJob {
  id: string;
  stage: string;
  stageChangedAt: string | null;
  [key: string]: unknown;
}

interface StageSelectorProps {
  jobId: string;
  currentStage: string;
  onStageChange: (updatedJob: UpdatedJob) => void;
}

export function StageSelector({ jobId, currentStage, onStageChange }: StageSelectorProps) {
  const [isSaving, setIsSaving] = useState(false);

  async function handleChange(newStage: string) {
    if (newStage === currentStage) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: newStage }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update stage.");
        return;
      }
      onStageChange(data.job);
      toast.success(`Stage updated to ${newStage}.`);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  const colorClass = stageBadgeColors[currentStage as Stage] ?? "bg-gray-100 text-gray-600";

  return (
    <div className="relative inline-flex items-center gap-1">
      {isSaving && <Loader2 className="text-muted-foreground h-3.5 w-3.5 animate-spin" />}
      <select
        disabled={isSaving}
        value={currentStage}
        onChange={(e) => handleChange(e.target.value)}
        className={`focus:ring-ring cursor-pointer appearance-none rounded-full border-0 py-0.5 pr-6 pl-2.5 text-xs font-medium focus:ring-2 focus:outline-none disabled:opacity-50 ${colorClass}`}
        aria-label="Change stage"
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  );
}
