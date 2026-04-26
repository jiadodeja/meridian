"use client";

import { usePathname } from "next/navigation";
import { LayoutDashboard, FileText, User, Settings } from "lucide-react";
import Link from "next/link";
import LogoutButton from "@/components/logout-button";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { label: "Document Library", icon: FileText, href: "/documents" },
  { label: "Profile", icon: User, href: "/profile" },
  { label: "Settings", icon: Settings, href: "/settings" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="bg-card flex h-full w-60 flex-col border-r">
      {/* Wordmark */}
      <div className="flex h-16 items-center border-b px-5">
        <div className="flex flex-col">
          <span className="text-base font-bold tracking-tight">Meridian</span>
          <span className="text-muted-foreground text-xs">The compass for your career.</span>
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {navItems.map(({ label, icon: Icon, href }) => {
          const isActive = pathname === href || pathname.startsWith(href + "/");

          return (
            <Link
              key={label}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Logout pinned to bottom */}
      <div className="border-t p-3">
        <LogoutButton />
      </div>
    </aside>
  );
}
