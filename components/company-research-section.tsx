"use client";

import { useState } from "react";
import { Loader2, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CompanyResearchSectionProps {
  jobId: string;
  jobCompany: string;
  initialNotes: string | null;
}

export function CompanyResearchSection({
  jobId,
  jobCompany,
  initialNotes,
}: CompanyResearchSectionProps) {
  const [context, setContext] = useState("");
  const [draft, setDraft] = useState(initialNotes ?? "");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function handleGenerate() {
    setIsGenerating(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/ai/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: context.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Research generation failed.");
        return;
      }
      setDraft(data.draft);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyResearchNotes: draft.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save research notes.");
        return;
      }
      toast.success("Research notes saved.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Company Research — {jobCompany}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="research-context" className="text-sm font-medium">
            Research context
          </label>
          <textarea
            id="research-context"
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring min-h-[80px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
            placeholder={`e.g. What is ${jobCompany}'s engineering interview style? Any recent news?`}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            maxLength={1000}
          />
          <p className="text-muted-foreground text-xs">{context.length} / 1000</p>
        </div>

        <Button
          onClick={handleGenerate}
          disabled={isGenerating || !context.trim()}
          className="w-full"
        >
          {isGenerating ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {isGenerating ? "Generating…" : draft ? "Regenerate Research" : "Generate Research"}
        </Button>

        <div className="space-y-1.5">
          <label htmlFor="research-draft" className="text-sm font-medium">
            Research notes
          </label>
          <textarea
            id="research-draft"
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring min-h-[320px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
            placeholder="Generate research above, or write your own notes here."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>

        <Button
          variant="outline"
          onClick={handleSave}
          disabled={isSaving || !draft.trim()}
          className="w-full"
        >
          {isSaving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {isSaving ? "Saving…" : "Save Research Notes"}
        </Button>
      </CardContent>
    </Card>
  );
}
