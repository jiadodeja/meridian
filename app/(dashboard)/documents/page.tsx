"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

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
  content: string | null;
  isAiGenerated: boolean;
  createdAt: string;
  jobDocumentLinks: { job: LinkedJob }[];
}

interface Document {
  id: string;
  name: string;
  type: string;
  status: string;
  tags: string[];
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
  const router = useRouter();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  async function loadDocuments() {
    setIsLoading(true);
    setIsError(false);
    try {
      const res = await fetch("/api/documents");
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) {
        setIsError(true);
        return;
      }
      const data = await res.json();
      setDocuments(data.documents);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      ) : isError ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-800">Failed to load documents.</p>
          <p className="mt-1 text-xs text-red-600">Please check your connection and try again.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={loadDocuments}>
            Retry
          </Button>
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
            const isExpanded = expandedId === doc.id;

            return (
              <Card key={doc.id} className="shadow-sm">
                <CardContent className="py-4">
                  {/* ---- Header row ---- */}
                  <div className="flex items-start justify-between gap-4">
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
                          {doc.status && (
                            <span className="border-border rounded border px-2 py-0.5 text-xs">
                              {doc.status}
                            </span>
                          )}
                          {doc.tags.map((tag) => (
                            <span
                              key={tag}
                              className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        {/* Linked job — clickable */}
                        {linkedJob && (
                          <button
                            onClick={() => router.push(`/jobs/${linkedJob.id}`)}
                            className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs transition-colors"
                          >
                            <ExternalLink className="h-3 w-3" />
                            {linkedJob.title} at {linkedJob.company}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-muted-foreground text-xs">
                        {formatDate(doc.createdAt)}
                      </span>
                      {latestVersion?.content && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onClick={() => setExpandedId(isExpanded ? null : doc.id)}
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* ---- Expanded content ---- */}
                  {isExpanded && latestVersion?.content && (
                    <div className="mt-4 border-t pt-4">
                      <textarea
                        readOnly
                        className="border-input bg-muted min-h-[400px] w-full rounded-md border px-3 py-2 font-mono text-sm"
                        value={latestVersion.content}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
