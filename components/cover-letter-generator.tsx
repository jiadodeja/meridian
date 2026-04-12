"use client";

import { useState } from "react";
import { Loader2, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface CoverLetterGeneratorProps {
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  hasProfile: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function CoverLetterGenerator({
  jobId,
  jobTitle,
  jobCompany,
  hasProfile,
}: CoverLetterGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [draft, setDraft] = useState<string>("");

  // -------------------------------------------------------------------------
  // Generate
  // -------------------------------------------------------------------------
  async function handleGenerate() {
    setIsGenerating(true);
    setDraft("");
    try {
      const res = await fetch(`/api/jobs/${jobId}/ai/cover-letter`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to generate cover letter draft.");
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
  // Save
  // -------------------------------------------------------------------------
  async function handleSave() {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Cover Letter — ${jobTitle} at ${jobCompany}`,
          type: "cover_letter",
          content: draft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save draft.");
        return;
      }
      toast.success("Cover letter draft saved to Document Library.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">AI Cover Letter Draft</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Profile incomplete warning */}
        {!hasProfile && (
          <p className="text-muted-foreground text-sm">
            Complete your profile (name and at least one experience entry) before generating a cover
            letter draft.
          </p>
        )}

        {/* Generate button */}
        <Button onClick={handleGenerate} disabled={isGenerating || !hasProfile} className="w-full">
          {isGenerating ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {isGenerating
            ? "Generating…"
            : draft
              ? "Regenerate Cover Letter Draft"
              : "Generate Cover Letter Draft"}
        </Button>

        {/* Editable draft textarea — only shown after a successful generation */}
        {draft && (
          <>
            <textarea
              className="border-input bg-background min-h-[400px] w-full rounded-md border px-3 py-2 text-sm"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />

            {/* Save button */}
            <Button
              variant="outline"
              onClick={handleSave}
              disabled={isSaving}
              className="w-full"
            >
              {isSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {isSaving ? "Saving…" : "Save Draft to Document Library"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
