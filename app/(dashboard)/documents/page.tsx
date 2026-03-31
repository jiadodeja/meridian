export default function DocumentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Document Library</h1>
        <p className="text-muted-foreground text-sm">
          Manage your resumes, cover letters, and other application documents.
        </p>
      </div>

      <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
        <p className="text-muted-foreground text-sm">
          Your documents will appear here. Document management is planned for a future sprint.
        </p>
      </div>
    </div>
  );
}
