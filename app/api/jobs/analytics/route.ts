import { NextResponse } from "next/server";

import { withHandler } from "@/lib/api";
import { buildDashboardAnalytics } from "@/lib/dashboard-analytics";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const GET = withHandler(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await prisma.job.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      stage: true,
      createdAt: true,
      stageHistory: {
        select: {
          toStage: true,
          changedAt: true,
        },
        orderBy: { changedAt: "asc" },
      },
    },
  });

  return NextResponse.json({ analytics: buildDashboardAnalytics(jobs) });
});
