"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface LinkedJob {
  id: string;
  title: string;
  company: string;
}

interface DocumentVersion {
  id: string;
  label: string;
  status: string;
  isAiGenerated: boolean;
  createdAt: string;
  jobDocumentLinks: { job: LinkedJob }[];
}

interface Document {
  id: string;
  name: string;
  type: string;
  tag: string | null;
  createdAt: string;
  updatedAt: string;
  versions: DocumentVersion[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const TYPE_LABELS: Record<string, string> = {
  resume: "Resume",
  cover_letter: "Cover Letter",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadDocuments() {
      try {
        const res = await fetch("/api/documents");
        if (!res.ok) {
          toast.error("Failed to load documents.");
          return;
        }
        const data = await res.json();
        setDocuments(data.documents);
      } catch {
        toast.error("Unable to reach the server.");
      } finally {
        setIsLoading(false);
      }
    }
    loadDocuments();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Document Library</h1>
        <p className="text-muted-foreground text-sm">
          Manage your resumes, cover letters, and other application documents.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-muted-foreground">Loading documents…</span>
        </div>
      ) : documents.length === 0 ? (
        <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
          <p className="text-muted-foreground text-sm">
            No documents yet. Generate a resume or cover letter from a job page and save it here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {documents.map((doc) => {
            const latestVersion = doc.versions[0];
            const linkedJob = latestVersion?.jobDocumentLinks[0]?.job;

            return (
              <Card key={doc.id} className="shadow-sm">
                <CardContent className="flex items-start justify-between gap-4 py-4">
                  <div className="flex items-start gap-3">
                    <FileText className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" />
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium">{doc.name}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-xs font-medium">
                          {TYPE_LABELS[doc.type] ?? doc.type}
                        </span>
                        {latestVersion?.isAiGenerated && (
                          <span className="border-border rounded border px-2 py-0.5 text-xs">
                            AI Generated
                          </span>
                        )}
                        {latestVersion?.status && (
                          <span className="border-border rounded border px-2 py-0.5 text-xs">
                            {latestVersion.status}
                          </span>
                        )}
                      </div>
                      {linkedJob && (
                        <span className="text-muted-foreground text-xs">
                          {linkedJob.title} at {linkedJob.company}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {formatDate(doc.createdAt)}
                  </span>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
