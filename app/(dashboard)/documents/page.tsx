"use client";

import { useEffect, useRef, useState } from "react";
import {
  Archive,
  FileText,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  History,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = [".pdf", ".docx"];
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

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

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Fetches download instructions from the API and triggers a browser download.
// For file-backed versions: opens the signed URL in a new tab.
// For text-based versions: creates a Blob and uses a temporary <a> element.
async function downloadVersion(
  documentId: string,
  versionId: string,
  onError: (msg: string) => void
) {
  try {
    const res = await fetch(`/api/documents/${documentId}/versions/${versionId}/download`);
    const json = await res.json();

    if (!res.ok) {
      onError(json.error ?? "Download failed. Please try again.");
      return;
    }

    if (json.type === "url") {
      // Signed URL — open in a new tab so the browser handles it
      window.open(json.url, "_blank", "noopener,noreferrer");
    } else if (json.type === "text") {
      // Text content — create a temporary download link
      const blob = new Blob([json.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = json.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      onError("Download failed. Please try again.");
    }
  } catch {
    onError("Network error. Please check your connection and try again.");
  }
}

// ---------------------------------------------------------------------------
// UploadDialog
// Modal for selecting a file, entering a name, choosing document type, and
// submitting the upload.
// ---------------------------------------------------------------------------
function UploadDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [docType, setDocType] = useState("resume");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }

    // Client-side validation — mirrors server constraints
    const ext = selected.name.slice(selected.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setFileError(`Only ${ALLOWED_EXTENSIONS.join(", ")} files are supported.`);
      setFile(null);
      e.target.value = "";
      return;
    }

    if (!ALLOWED_MIME_TYPES.includes(selected.type)) {
      setFileError("Unsupported file type. Please upload a PDF or DOCX.");
      setFile(null);
      e.target.value = "";
      return;
    }

    if (selected.size === 0) {
      setFileError("File is empty.");
      setFile(null);
      e.target.value = "";
      return;
    }

    if (selected.size > MAX_FILE_SIZE_BYTES) {
      setFileError("File exceeds the 5 MB size limit.");
      setFile(null);
      e.target.value = "";
      return;
    }

    setFile(selected);
    // Pre-fill name from filename (strip extension)
    if (!name) {
      const baseName = selected.name.slice(0, selected.name.lastIndexOf("."));
      setName(baseName);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped) return;

    // Simulate a change event by triggering validation directly
    const fakeEvent = {
      target: { files: [dropped], value: "" },
    } as unknown as React.ChangeEvent<HTMLInputElement>;
    handleFileChange(fakeEvent);
  }

  async function handleSubmit() {
    if (!file) {
      setFileError("Please select a file.");
      return;
    }
    if (!name.trim()) {
      setSubmitError("Document name is required.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const form = new FormData();
    form.append("file", file);
    form.append("name", name.trim());
    form.append("type", docType);

    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        body: form,
      });

      const json = await res.json();

      if (!res.ok) {
        setSubmitError(json.error ?? "Upload failed. Please try again.");
        return;
      }

      onSuccess();
    } catch {
      setSubmitError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-background w-full max-w-md rounded-xl shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-base font-semibold">Upload Document</h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 px-6 py-5">
          {/* Drop zone */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            className={`border-input flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
              file ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={handleFileChange}
            />
            <Upload className="text-muted-foreground h-8 w-8" />
            {file ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">{file.name}</span>
                <span className="text-muted-foreground text-xs">{formatFileSize(file.size)}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Click to select or drag and drop</span>
                <span className="text-muted-foreground text-xs">PDF or DOCX · max 5 MB</span>
              </div>
            )}
          </div>

          {fileError && <p className="text-sm text-red-600">{fileError}</p>}

          {/* Document name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="doc-name">
              Document Name
            </label>
            <input
              id="doc-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Software Engineer Resume"
              className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
            />
          </div>

          {/* Document type */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="doc-type">
              Document Type
            </label>
            <select
              id="doc-type"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="border-input bg-background focus-visible:ring-ring rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
            >
              <option value="resume">Resume</option>
              <option value="cover_letter">Cover Letter</option>
            </select>
          </div>

          {submitError && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</p>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 border-t pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={isSubmitting || !file}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  Uploading…
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-3 w-3" />
                  Upload
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// EditDocumentDialog
// Lets the user rename the document and change its status in one place.
// ---------------------------------------------------------------------------
function EditDocumentDialog({
  documentId,
  currentName,
  currentStatus,
  onClose,
  onSuccess,
}: {
  documentId: string;
  currentName: string;
  currentStatus: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(currentName);
  const [status, setStatus] = useState(currentStatus);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Document name is required.");
      return;
    }

    const nameChanged = trimmedName !== currentName;
    const statusChanged = status !== currentStatus;

    if (!nameChanged && !statusChanged) {
      onClose();
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const body: Record<string, string> = {};
      if (nameChanged) body.name = trimmedName;
      if (statusChanged) body.status = status;

      const res = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Update failed. Please try again.");
        return;
      }
      onSuccess();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const STATUS_OPTIONS = [
    { value: "Draft", label: "Draft", desc: "Still being worked on" },
    { value: "Active", label: "Active", desc: "Ready to use / current version" },
    { value: "Archived", label: "Archived", desc: "Retired — kept for reference" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-background w-full max-w-sm rounded-xl shadow-xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-base font-semibold">Edit Document</h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 px-6 py-5">
          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="edit-name">
              Name
            </label>
            <input
              id="edit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onClose();
              }}
              autoFocus
              className="border-input bg-background focus-visible:ring-ring rounded-md border px-3 py-2 text-sm focus-visible:ring-1 focus-visible:outline-none"
            />
          </div>

          {/* Status */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Status</label>
            {STATUS_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                  status === opt.value
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/50"
                }`}
              >
                <input
                  type="radio"
                  name="doc-status"
                  value={opt.value}
                  checked={status === opt.value}
                  onChange={() => setStatus(opt.value)}
                  className="accent-primary"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{opt.label}</span>
                  <span className="text-muted-foreground text-xs">{opt.desc}</span>
                </div>
              </label>
            ))}
          </div>

          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 border-t pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save"
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownload(e: React.MouseEvent, versionId: string) {
    e.stopPropagation();
    setDownloadingId(versionId);
    setDownloadError(null);
    await downloadVersion(documentId, versionId, setDownloadError);
    setDownloadingId(null);
  }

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
          const isDownloadable = !!(v.storagePath || v.content);
          const isDownloading = downloadingId === v.id;
          return (
            <div
              key={v.id}
              onClick={() => setSelectedVersionId(v.id)}
              className={`flex cursor-pointer items-start justify-between rounded-md px-3 py-2 text-sm transition-colors ${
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
                  {v.status && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        v.status === "Draft"
                          ? "bg-muted text-muted-foreground"
                          : v.status === "Active"
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {v.status}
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
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs opacity-60">{formatDateTime(v.createdAt)}</span>
                {isDownloadable && (
                  <button
                    onClick={(e) => handleDownload(e, v.id)}
                    disabled={isDownloading}
                    title="Download this version"
                    className="text-muted-foreground hover:text-foreground rounded p-1 transition-colors disabled:opacity-40"
                    aria-label={`Download ${v.label}`}
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {downloadError && <p className="mb-3 text-sm text-red-600">{downloadError}</p>}

      {/* Content preview — only for text-based versions */}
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
      ) : selectedVersion?.storagePath ? (
        <p className="text-muted-foreground text-sm">
          This version is a file upload. No text preview available.
        </p>
      ) : null}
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
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterTag, setFilterTag] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("updatedAt_desc");
  const [renamingDoc, setRenamingDoc] = useState<{
    id: string;
    name: string;
    status: string;
  } | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  function handleUploadSuccess() {
    setShowUploadDialog(false);
    loadDocuments();
  }

  async function handleDuplicate(docId: string) {
    setDuplicatingId(docId);
    try {
      const res = await fetch(`/api/documents/${docId}/duplicate`, { method: "POST" });
      if (res.ok) await loadDocuments();
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleArchive(docId: string) {
    setArchivingId(docId);
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Archived" }),
      });
      if (res.ok) await loadDocuments();
    } finally {
      setArchivingId(null);
    }
  }

  async function handleRestore(docId: string) {
    setArchivingId(docId);
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Draft" }),
      });
      if (res.ok) await loadDocuments();
    } finally {
      setArchivingId(null);
    }
  }

  async function handleDelete(docId: string) {
    setDeletingId(docId);
    try {
      const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDeleteId(null);
        await loadDocuments();
      }
    } finally {
      setDeletingId(null);
    }
  }

  const allTags = Array.from(new Set(documents.flatMap((d) => d.tags)));
  const filteredDocuments = documents
    .filter((doc) => filterType === "all" || doc.type === filterType)
    .filter((doc) => filterStatus === "all" || doc.status === filterStatus)
    .filter((doc) => filterTag === "all" || doc.tags.includes(filterTag))
    .sort((a, b) => {
      switch (sortBy) {
        case "updatedAt_asc":
          return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        case "name_asc":
          return a.name.localeCompare(b.name);
        case "name_desc":
          return b.name.localeCompare(a.name);
        default:
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
    });

  return (
    <div className="flex flex-col gap-6">
      {/* Upload dialog */}
      {showUploadDialog && (
        <UploadDialog onClose={() => setShowUploadDialog(false)} onSuccess={handleUploadSuccess} />
      )}

      {renamingDoc && (
        <EditDocumentDialog
          documentId={renamingDoc.id}
          currentName={renamingDoc.name}
          currentStatus={renamingDoc.status}
          onClose={() => setRenamingDoc(null)}
          onSuccess={() => {
            setRenamingDoc(null);
            loadDocuments();
          }}
        />
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Document Library</h1>
          <p className="text-muted-foreground text-sm">
            Manage your resumes, cover letters, and other application documents.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowUploadDialog(true)} className="shrink-0">
          <Upload className="mr-2 h-4 w-4" />
          Upload
        </Button>
      </div>

      {/* ---- Filter & Sort bar ---- */}
      {!isLoading && !isError && documents.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-muted-foreground text-xs font-medium">Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="border-input bg-background rounded-md border px-3 py-1.5 text-sm"
            >
              <option value="all">All </option>
              <option value="resume">Resume</option>
              <option value="cover_letter">Cover Letter</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-muted-foreground text-xs font-medium">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border-input bg-background rounded-md border px-3 py-1.5 text-sm"
            >
              <option value="all">All</option>
              <option value="Draft">Draft</option>
              <option value="Active">Active</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-col gap-1">
              <label className="text-muted-foreground text-xs font-medium">Tag</label>
              <select
                value={filterTag}
                onChange={(e) => setFilterTag(e.target.value)}
                className="border-input bg-background rounded-md border px-3 py-1.5 text-sm"
              >
                <option value="all">All Tags</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-muted-foreground text-xs font-medium">Sort By</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="border-input bg-background rounded-md border px-3 py-1.5 text-sm"
            >
              <option value="updatedAt_desc">Updated (Newest first)</option>
              <option value="updatedAt_asc">Updated (Oldest first)</option>
              <option value="name_asc">Name (A → Z)</option>
              <option value="name_desc">Name (Z → A)</option>
            </select>
          </div>

          {(filterType !== "all" ||
            filterStatus !== "all" ||
            filterTag !== "all" ||
            sortBy !== "updatedAt_desc") && (
            <button
              onClick={() => {
                setFilterType("all");
                setFilterStatus("all");
                setFilterTag("all");
                setSortBy("updatedAt_desc");
              }}
              className="text-muted-foreground hover:text-foreground mt-4 text-xs underline underline-offset-2"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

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
            No documents yet. Upload a resume or cover letter, or generate one from a job page.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredDocuments.length === 0 ? (
            <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
              <p className="text-muted-foreground text-sm">
                No documents match your current filters.{" "}
                <button
                  onClick={() => {
                    setFilterType("all");
                    setFilterStatus("all");
                    setFilterTag("all");
                    setSortBy("updatedAt_desc");
                  }}
                  className="underline underline-offset-2"
                >
                  Reset filters
                </button>
              </p>
            </div>
          ) : (
            filteredDocuments.map((doc) => {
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
                              <span
                                className={`rounded border px-2 py-0.5 text-xs font-medium ${
                                  doc.status === "Archived"
                                    ? "border-gray-300 bg-gray-100 text-gray-500"
                                    : doc.status === "Active"
                                      ? "border-green-300 bg-green-50 text-green-700"
                                      : "border-border text-muted-foreground"
                                }`}
                              >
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
                        {/* Pencil → opens Edit dialog (rename + status) */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          title="Edit name and status"
                          onClick={() =>
                            setRenamingDoc({ id: doc.id, name: doc.name, status: doc.status })
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {/* Duplicate */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          title="Duplicate"
                          disabled={duplicatingId === doc.id}
                          onClick={() => handleDuplicate(doc.id)}
                        >
                          {duplicatingId === doc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        {/* Archive / Restore */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          title={doc.status === "Archived" ? "Restore to Draft" : "Archive"}
                          disabled={archivingId === doc.id}
                          onClick={() =>
                            doc.status === "Archived"
                              ? handleRestore(doc.id)
                              : handleArchive(doc.id)
                          }
                        >
                          {archivingId === doc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : doc.status === "Archived" ? (
                            <RotateCcw className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        {/* Delete — inline confirmation */}
                        {confirmDeleteId === doc.id ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                              disabled={deletingId === doc.id}
                              onClick={() => handleDelete(doc.id)}
                            >
                              {deletingId === doc.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Delete"
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={deletingId === doc.id}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 hover:text-red-600"
                            title="Delete"
                            onClick={() => setConfirmDeleteId(doc.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}

                        {/* Expand / Collapse */}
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
            })
          )}
        </div>
      )}
    </div>
  );
}
