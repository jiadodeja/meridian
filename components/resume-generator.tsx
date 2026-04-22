"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface ResumeGeneratorProps {
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  hasProfile: boolean;
  hasDescription?: boolean;
  /** When set, pre-loads this content into the draft (e.g. clicking a saved doc) */
  savedDraft?: { name: string; content: string; documentId?: string } | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function defaultName(jobTitle: string, jobCompany: string): string {
  const date = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `Resume — ${jobTitle} at ${jobCompany} (${date})`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function ResumeGenerator({
  jobId,
  jobTitle,
  jobCompany,
  hasProfile,
  hasDescription,
  savedDraft,
}: ResumeGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRewriting, setIsRewriting] = useState(false);
  const [draft, setDraft] = useState<string>("");
  const [docName, setDocName] = useState<string>("");
  const [instructions, setInstructions] = useState<string>("");
  const [rewrittenDraft, setRewrittenDraft] = useState<string>("");
  // Track the saved document ID so we can append new versions to it
  const [savedDocumentId, setSavedDocumentId] = useState<string | null>(null);

  // When parent passes a saved doc to load, populate the draft
  useEffect(() => {
    if (savedDraft) {
      setDraft(savedDraft.content);
      setDocName(savedDraft.name);
      setRewrittenDraft("");
      setSavedDocumentId(savedDraft.documentId ?? null);
    }
  }, [savedDraft]);

  // -------------------------------------------------------------------------
  // Generate
  // -------------------------------------------------------------------------
  async function handleGenerate() {
    setIsGenerating(true);
    setDraft("");
    setRewrittenDraft("");
    setDocName(defaultName(jobTitle, jobCompany));
    // Generating fresh clears the link to a previous document so the user
    // can choose whether to save as a new document or a new version.
    setSavedDocumentId(null);
    try {
      const res = await fetch(`/api/jobs/${jobId}/ai/resume`, { method: "POST" });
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
  // Rewrite
  // -------------------------------------------------------------------------
  async function handleRewrite() {
    setIsRewriting(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/ai/rewrite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft, type: "resume", instructions }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to improve draft.");
        return;
      }
      setRewrittenDraft(data.improved);
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsRewriting(false);
    }
  }

  // -------------------------------------------------------------------------
  // Save as new document (v1)
  // -------------------------------------------------------------------------
  async function handleSaveNew() {
    const nameToSave = docName.trim() || defaultName(jobTitle, jobCompany);
    setIsSaving(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nameToSave, type: "resume", content: draft }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save draft.");
        return;
      }
      setSavedDocumentId(data.document.id);
      toast.success("Resume saved to Document Library as v1.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  // -------------------------------------------------------------------------
  // Save as new version on existing document
  // -------------------------------------------------------------------------
  async function handleSaveNewVersion() {
    if (!savedDocumentId) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/documents/${savedDocumentId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft, jobId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save new version.");
        return;
      }
      toast.success(`Resume saved as ${data.version.label}.`);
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
        <CardTitle className="text-base">AI Resume Draft</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Profile incomplete warning */}
        {!hasProfile && (
          <p className="text-muted-foreground text-sm">
            Complete your profile (name and at least one experience entry) before generating a
            resume draft.
          </p>
        )}

        {/* No description warning */}
        {hasProfile && !hasDescription && (
          <p className="rounded-md bg-yellow-50 px-3 py-2 text-xs text-yellow-700">
            No job description found — add one on the Overview tab for a more tailored result.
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
              ? "Regenerate Resume Draft"
              : "Generate Resume Draft"}
        </Button>

        {/* Draft area */}
        {draft && (
          <>
            {rewrittenDraft ? (
              /* ------- Compare mode ------- */
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium">Current</p>
                    <textarea
                      readOnly
                      className="border-input bg-muted min-h-[500px] w-full rounded-md border px-3 py-2 font-mono text-sm"
                      value={draft}
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-green-600">Improved</p>
                    <textarea
                      readOnly
                      className="border-input bg-muted min-h-[500px] w-full rounded-md border px-3 py-2 font-mono text-sm"
                      value={rewrittenDraft}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => setRewrittenDraft("")}
                  >
                    Keep Current
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => {
                      setDraft(rewrittenDraft);
                      setRewrittenDraft("");
                    }}
                  >
                    Use Improved Version
                  </Button>
                </div>
              </>
            ) : (
              /* ------- Normal editing mode ------- */
              <>
                <textarea
                  className="border-input bg-background min-h-[600px] w-full rounded-md border px-3 py-2 font-mono text-sm"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />

                {/* Improve section */}
                <div className="space-y-2">
                  <input
                    type="text"
                    className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
                    placeholder='Improvement instructions, e.g. "make it more concise" (optional)'
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    onClick={handleRewrite}
                    disabled={isRewriting}
                    className="w-full"
                  >
                    {isRewriting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="mr-2 h-4 w-4" />
                    )}
                    {isRewriting ? "Improving…" : "Improve with AI"}
                  </Button>
                </div>

                {/* Save section */}
                <div className="space-y-2">
                  {savedDocumentId ? (
                    /* Already linked to a document — offer versioning */
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={handleSaveNewVersion}
                        disabled={isSaving}
                        className="flex-1"
                      >
                        {isSaving ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="mr-2 h-4 w-4" />
                        )}
                        {isSaving ? "Saving…" : "Save as New Version"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setSavedDocumentId(null)}
                        disabled={isSaving}
                        className="flex-1"
                        title="Save as a separate new document instead"
                      >
                        Save as New Document
                      </Button>
                    </div>
                  ) : (
                    /* No linked document yet — standard save */
                    <>
                      <Label htmlFor="resumeDocName">Document name</Label>
                      <Input
                        id="resumeDocName"
                        value={docName}
                        onChange={(e) => setDocName(e.target.value)}
                        placeholder={defaultName(jobTitle, jobCompany)}
                      />
                      <Button
                        variant="outline"
                        onClick={handleSaveNew}
                        disabled={isSaving}
                        className="w-full"
                      >
                        {isSaving ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="mr-2 h-4 w-4" />
                        )}
                        {isSaving ? "Saving…" : "Save to Document Library"}
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
