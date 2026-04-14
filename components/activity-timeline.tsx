"use client";

import { useEffect, useState } from "react";
import {
  Loader2,
  Sparkles,
  Send,
  MessageSquare,
  Gift,
  XCircle,
  Archive,
  Phone,
  Code,
  Users,
  ClipboardList,
  Flag,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TimelineEvent, TimelineEventKind } from "@/app/api/jobs/[id]/timeline/route";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
interface ActivityTimelineProps {
  jobId: string;
  /** Increment this value from the parent to force a timeline refresh. */
  refreshKey?: number;
}

// ---------------------------------------------------------------------------
// Stage → icon + colours
// ---------------------------------------------------------------------------
const stageConfig: Record<string, { icon: LucideIcon; dot: string; badge: string }> = {
  Interested: {
    icon: Sparkles,
    dot: "bg-blue-50 text-blue-600 ring-1 ring-blue-200",
    badge: "bg-blue-50 text-blue-700",
  },
  Applied: {
    icon: Send,
    dot: "bg-yellow-50 text-yellow-600 ring-1 ring-yellow-200",
    badge: "bg-yellow-50 text-yellow-700",
  },
  Interview: {
    icon: MessageSquare,
    dot: "bg-violet-50 text-violet-600 ring-1 ring-violet-200",
    badge: "bg-violet-50 text-violet-700",
  },
  Offer: {
    icon: Gift,
    dot: "bg-green-50 text-green-600 ring-1 ring-green-200",
    badge: "bg-green-50 text-green-700",
  },
  Rejected: {
    icon: XCircle,
    dot: "bg-red-50 text-red-500 ring-1 ring-red-200",
    badge: "bg-red-50 text-red-700",
  },
  Archived: {
    icon: Archive,
    dot: "bg-gray-100 text-gray-500 ring-1 ring-gray-200",
    badge: "bg-gray-100 text-gray-600",
  },
};

// ---------------------------------------------------------------------------
// Interview round type → icon
// ---------------------------------------------------------------------------
const roundIcon: Record<string, LucideIcon> = {
  "Phone Screen": Phone,
  Technical: Code,
  Behavioral: Users,
  "System Design": Users,
  "Take-Home": ClipboardList,
  Final: Flag,
  Other: MessageSquare,
};

// ---------------------------------------------------------------------------
// Fallback configs for interview + follow-up kinds
// ---------------------------------------------------------------------------
const interviewDotClass = "bg-blue-50 text-blue-600 ring-1 ring-blue-200";
const interviewBadgeClass = "bg-blue-50 text-blue-700";
const followupDotClass = "bg-amber-50 text-amber-600 ring-1 ring-amber-200";
const followupBadgeClass = "bg-amber-50 text-amber-700";

// ---------------------------------------------------------------------------
// Helper — pick dot class + icon for any event
// ---------------------------------------------------------------------------
function resolveEvent(event: TimelineEvent): {
  Icon: LucideIcon;
  dotClass: string;
  badgeClass: string;
  badgeText: string;
} {
  if (event.kind === "stage") {
    const stageName = event.stageName ?? "Archived";
    const cfg = stageConfig[stageName] ?? stageConfig["Archived"];
    return {
      Icon: cfg.icon,
      dotClass: cfg.dot,
      badgeClass: cfg.badge,
      badgeText: stageName,
    };
  }

  if (event.kind === "interview") {
    const Icon = roundIcon[event.label] ?? MessageSquare;
    return {
      Icon,
      dotClass: interviewDotClass,
      badgeClass: interviewBadgeClass,
      badgeText: "interview",
    };
  }

  // follow-up
  return {
    Icon: Clock,
    dotClass: followupDotClass,
    badgeClass: followupBadgeClass,
    badgeText: "follow-up",
  };
}

// ---------------------------------------------------------------------------
// Helper — format date
// ---------------------------------------------------------------------------
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function ActivityTimeline({ jobId, refreshKey = 0 }: ActivityTimelineProps) {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  async function loadTimeline() {
    setIsLoading(true);
    setIsError(false);
    try {
      const res = await fetch(`/api/jobs/${jobId}/timeline`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events);
      } else {
        setIsError(true);
      }
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadTimeline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, refreshKey]);

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Activity Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading timeline…
          </div>
        ) : isError ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3">
            <p className="text-sm text-red-800">Failed to load timeline.</p>
            <button
              className="mt-2 text-xs font-medium text-red-700 underline hover:text-red-900"
              onClick={loadTimeline}
            >
              Retry
            </button>
          </div>
        ) : events.length === 0 ? (
          <p className="text-muted-foreground text-sm">No activity recorded yet.</p>
        ) : (
          <ol className="flex flex-col">
            {events.map((event, idx) => {
              const { Icon, dotClass, badgeClass, badgeText } = resolveEvent(event);
              const isLast = idx === events.length - 1;
              return (
                <li key={event.id} className="flex gap-3">
                  {/* Spine */}
                  <div className="flex flex-col items-center">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${dotClass}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {!isLast && <div className="bg-border mt-1 w-px flex-1" />}
                  </div>

                  {/* Body */}
                  <div className={`min-w-0 flex-1 ${isLast ? "pb-0" : "pb-4"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm leading-snug font-medium">{event.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${badgeClass}`}
                      >
                        {badgeText}
                      </span>
                    </div>
                    {event.meta && (
                      <p className="text-muted-foreground mt-0.5 text-xs">{event.meta}</p>
                    )}
                    {event.description && (
                      <p className="text-muted-foreground mt-1 text-xs">{event.description}</p>
                    )}
                    <p className="text-muted-foreground mt-1 text-xs">{formatDate(event.date)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
