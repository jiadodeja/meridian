import { LayoutDashboard, FileText, User, Settings } from "lucide-react";
import LogoutButton from "@/components/logout-button";

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Document Library", icon: FileText },
  { label: "Profile", icon: User },
  { label: "Settings", icon: Settings },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="bg-card flex w-60 flex-col border-r">
        {/* Wordmark */}
        <div className="flex h-16 items-center border-b px-5">
          <span className="text-base font-bold tracking-tight">ATS for Candidates</span>
        </div>

        {/* Nav items — no links yet, just structure */}
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {navItems.map(({ label, icon: Icon }) => (
            <div
              key={label}
              className="text-muted-foreground flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium"
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </div>
          ))}
        </nav>

        {/* Logout pinned to bottom */}
        <div className="border-t p-3">
          <LogoutButton />
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col">
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
