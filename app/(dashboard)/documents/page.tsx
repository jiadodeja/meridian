"use client";

import { useEffect, useState } from "react";
import {
  FileText,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Sparkles,
} from "lucide-react";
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
  storagePath: string | null;
  isAiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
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
  _count: { versions: number };
  versions: DocumentVersion[]; // latest version only (from list endpoint)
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

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---------------------------------------------------------------------------
// VersionHistoryPanel
// Fetches and displays all versions for a document. Lets the user click a
// version to preview its content in the textarea below.
// ---------------------------------------------------------------------------
function VersionHistoryPanel({
  documentId,
  initialVersion,
}: {
  documentId: string;
  initialVersion: DocumentVersion | undefined;
}) {
  const router = useRouter();
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    initialVersion?.id ?? null
  );

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setIsError(false);
      try {
        const res = await fetch(`/api/documents/${documentId}/versions`);
        if (!res.ok) {
          setIsError(true);
          return;
        }
        const data = await res.json();
        setVersions(data.versions);
        // Default to newest version
        if (!selectedVersionId && data.versions.length > 0) {
          setSelectedVersionId(data.versions[0].id);
        }
      } catch {
        setIsError(true);
      } finally {
        setIsLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  const selectedVersion = versions.find((v) => v.id === selectedVersionId);

  if (isLoading) {
    return (
      <div className="mt-4 flex items-center gap-2 border-t pt-4 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-muted-foreground">Loading version history…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mt-4 border-t pt-4">
        <p className="text-sm text-red-600">Failed to load version history.</p>
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="mt-4 border-t pt-4">
        <p className="text-muted-foreground text-sm">No versions found.</p>
      </div>
    );
  }

  return (
    <div className="mt-4 border-t pt-4">
      {/* Version list */}
      <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
        Version History
      </p>
      <div className="mb-4 flex flex-col gap-1">
        {versions.map((v, idx) => {
          const isSelected = v.id === selectedVersionId;
          const linkedJob = v.jobDocumentLinks[0]?.job;
          return (
            <button
              key={v.id}
              onClick={() => setSelectedVersionId(v.id)}
              className={`flex items-start justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                isSelected
                  ? "bg-primary/10 text-foreground"
                  : "hover:bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{v.label}</span>
                  {idx === 0 && (
                    <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[10px] font-medium">
                      Latest
                    </span>
                  )}
                  {v.isAiGenerated && <Sparkles className="text-muted-foreground h-3 w-3" />}
                </div>
                {linkedJob && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(`/jobs/${linkedJob.id}`);
                    }}
                    className="flex items-center gap-1 text-xs opacity-70 hover:opacity-100"
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                    {linkedJob.title} at {linkedJob.company}
                  </button>
                )}
              </div>
              <span className="shrink-0 text-xs opacity-60">{formatDateTime(v.createdAt)}</span>
            </button>
          );
        })}
      </div>

      {/* Content preview */}
      {selectedVersion?.content ? (
        <>
          <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
            Preview — {selectedVersion.label}
          </p>
          <textarea
            readOnly
            className="border-input bg-muted min-h-[400px] w-full rounded-md border px-3 py-2 font-mono text-sm"
            value={selectedVersion.content}
          />
        </>
      ) : (
        <p className="text-muted-foreground text-sm">No text content for this version.</p>
      )}
    </div>
  );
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
            const versionCount = doc._count.versions;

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
                          {versionCount > 0 && (
                            <span className="border-border text-muted-foreground flex items-center gap-1 rounded border px-2 py-0.5 text-xs">
                              <History className="h-3 w-3" />
                              {versionCount} {versionCount === 1 ? "version" : "versions"}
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
                    </div>
                  </div>

                  {/* ---- Expanded: version history + content preview ---- */}
                  {isExpanded && (
                    <VersionHistoryPanel documentId={doc.id} initialVersion={latestVersion} />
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
