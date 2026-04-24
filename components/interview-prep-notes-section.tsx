"use client";

import { useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface InterviewPrepNotesSectionProps {
  jobId: string;
  initialNotes: string | null;
}

type PrepNotes = {
  companyResearch: string;
  likelyQuestions: string;
  interviewerQuestions: string;
  keyStories: string;
  logistics: string;
};

const emptyNotes: PrepNotes = {
  companyResearch: "",
  likelyQuestions: "",
  interviewerQuestions: "",
  keyStories: "",
  logistics: "",
};

function parsePrepNotes(value: string | null): PrepNotes {
  if (!value) return emptyNotes;

  try {
    const parsed = JSON.parse(value) as Partial<PrepNotes>;
    return {
      companyResearch: parsed.companyResearch ?? "",
      likelyQuestions: parsed.likelyQuestions ?? "",
      interviewerQuestions: parsed.interviewerQuestions ?? "",
      keyStories: parsed.keyStories ?? "",
      logistics: parsed.logistics ?? "",
    };
  } catch {
    return { ...emptyNotes, companyResearch: value };
  }
}

function hasAnyNote(notes: PrepNotes): boolean {
  return Object.values(notes).some((value) => value.trim());
}

export function InterviewPrepNotesSection({ jobId, initialNotes }: InterviewPrepNotesSectionProps) {
  const parsedInitialNotes = useMemo(() => parsePrepNotes(initialNotes), [initialNotes]);
  const [notes, setNotes] = useState<PrepNotes>(parsedInitialNotes);
  const [isSaving, setIsSaving] = useState(false);

  function updateField(field: keyof PrepNotes, value: string) {
    setNotes((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const trimmedNotes: PrepNotes = {
        companyResearch: notes.companyResearch.trim(),
        likelyQuestions: notes.likelyQuestions.trim(),
        interviewerQuestions: notes.interviewerQuestions.trim(),
        keyStories: notes.keyStories.trim(),
        logistics: notes.logistics.trim(),
      };

      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewPrepNotes: hasAnyNote(trimmedNotes) ? JSON.stringify(trimmedNotes) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save interview prep notes.");
        return;
      }
      setNotes(trimmedNotes);
      toast.success("Interview prep notes saved.");
    } catch {
      toast.error("Unable to reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Interview Preparation Notes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <PrepTextarea
          id="prep-company-research"
          label="Company research"
          placeholder="Products, competitors, recent news, culture notes..."
          value={notes.companyResearch}
          onChange={(value) => updateField("companyResearch", value)}
        />
        <PrepTextarea
          id="prep-likely-questions"
          label="Likely interview questions"
          placeholder="Role-specific, behavioral, technical, or screening questions..."
          value={notes.likelyQuestions}
          onChange={(value) => updateField("likelyQuestions", value)}
        />
        <PrepTextarea
          id="prep-interviewer-questions"
          label="Questions to ask interviewer"
          placeholder="Team, success metrics, roadmap, process, expectations..."
          value={notes.interviewerQuestions}
          onChange={(value) => updateField("interviewerQuestions", value)}
        />
        <PrepTextarea
          id="prep-key-stories"
          label="Key stories / examples"
          placeholder="STAR stories, project wins, conflict examples, leadership moments..."
          value={notes.keyStories}
          onChange={(value) => updateField("keyStories", value)}
        />
        <PrepTextarea
          id="prep-logistics"
          label="Logistics / reminders"
          placeholder="Interview time, links, names, follow-up reminders..."
          value={notes.logistics}
          onChange={(value) => updateField("logistics", value)}
        />

        <Button variant="outline" onClick={handleSave} disabled={isSaving} className="w-full">
          {isSaving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {isSaving ? "Saving..." : "Save Interview Prep Notes"}
        </Button>
      </CardContent>
    </Card>
  );
}

interface PrepTextareaProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

function PrepTextarea({ id, label, placeholder, value, onChange }: PrepTextareaProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring min-h-[96px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
