import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/register");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground text-sm">Welcome back, {user.email}</p>
      </div>

      {/* Placeholder stat cards — will be implemented in Sprint 1 */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Total Applications", value: "0" },
          { label: "Interviews", value: "0" },
          { label: "Offers", value: "0" },
          { label: "Saved Jobs", value: "0" },
        ].map((stat) => (
          <div key={stat.label} className="bg-card ring-foreground/10 rounded-xl p-4 ring-1">
            <p className="text-muted-foreground text-xs">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-card ring-foreground/10 rounded-xl p-6 ring-1">
        <p className="text-muted-foreground text-sm">
          Your job board will appear here. Add your first job to get started.
        </p>
      </div>
    </div>
  );
}
