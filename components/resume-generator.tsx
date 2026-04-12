"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface ResumeGeneratorProps {
  jobId: string;
  hasProfile: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function ResumeGenerator({ jobId, hasProfile }: ResumeGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [draft, setDraft] = useState<string>("");

  // -------------------------------------------------------------------------
  // Generate
  // -------------------------------------------------------------------------
  async function handleGenerate() {
    setIsGenerating(true);
    setDraft("");
    try {
      const res = await fetch(`/api/jobs/${jobId}/ai/resume`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to generate resume draft.");
        return;
      }
      setDraft(data.draft);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsGenerating(false);
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">AI Resume Draft</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Profile incomplete warning */}
        {!hasProfile && (
          <p className="text-muted-foreground text-sm">
            Complete your profile (name and at least one experience entry)
            before generating a resume draft.
          </p>
        )}

        {/* Generate button */}
        <Button
          onClick={handleGenerate}
          disabled={isGenerating || !hasProfile}
          className="w-full"
        >
          {isGenerating ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {isGenerating
            ? "Generating…"
            : draft
              ? "Regenerate Resume Draft"
              : "Generate Resume Draft"}
        </Button>

        {/* Editable draft textarea — only shown after a successful generation */}
        {draft && (
          <textarea
            className="border-input bg-background min-h-[600px] w-full rounded-md border px-3 py-2 font-mono text-sm"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        )}
      </CardContent>
    </Card>
  );
}
