"use client";

import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { STAGES, type Stage } from "@/components/stage-selector";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type StageFilter = Stage | "all";
export type DeadlineFilter = "all" | "overdue" | "due_soon" | "no_deadline";
export type SortField = "last_activity" | "deadline" | "company" | "created";
export type SortDirection = "asc" | "desc";

export interface FilterState {
  stage: StageFilter;
  location: string;
  deadlineFilter: DeadlineFilter;
  search: string;
}

export interface SortState {
  field: SortField;
  direction: SortDirection;
}

interface JobControlsProps {
  filter: FilterState;
  sort: SortState;
  onFilterChange: (filter: FilterState) => void;
  onSortChange: (sort: SortState) => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const DEADLINE_OPTIONS: { value: DeadlineFilter; label: string }[] = [
  { value: "all", label: "All deadlines" },
  { value: "overdue", label: "Overdue" },
  { value: "due_soon", label: "Due soon" },
  { value: "no_deadline", label: "No deadline" },
];

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: "last_activity", label: "Last activity" },
  { value: "deadline", label: "Deadline" },
  { value: "company", label: "Company" },
  { value: "created", label: "Created date" },
];

const SELECT_CLASS = "h-8 rounded-md border border-input bg-background px-2 text-xs";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function JobControls({
  filter,
  sort,
  onFilterChange,
  onSortChange,
}: JobControlsProps) {
  const hasActiveFilters =
    filter.stage !== "all" ||
    filter.location.trim() !== "" ||
    filter.deadlineFilter !== "all" ||
    filter.search.trim() !== "";

  return (
    <div className="bg-card flex flex-col gap-3 rounded-lg border p-4 shadow-sm">
      <Input
        className="h-8 text-sm"
        placeholder="Search by title or company…"
        value={filter.search}
        onChange={(e) => onFilterChange({ ...filter, search: e.target.value })}
      />
      <div className="flex flex-wrap items-center gap-3">
        {/* Stage */}
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground shrink-0 text-xs font-medium">Stage</span>
          <select
            aria-label="Filter by stage"
            className={SELECT_CLASS}
            value={filter.stage}
            onChange={(e) => onFilterChange({ ...filter, stage: e.target.value as StageFilter })}
          >
            <option value="all">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Location */}
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground shrink-0 text-xs font-medium">Location</span>
          <Input
            className="h-8 w-40 text-xs"
            placeholder="Filter by location…"
            value={filter.location}
            onChange={(e) => onFilterChange({ ...filter, location: e.target.value })}
          />
        </div>

        {/* Deadline */}
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground shrink-0 text-xs font-medium">Deadline</span>
          <select
            aria-label="Filter by deadline"
            className={SELECT_CLASS}
            value={filter.deadlineFilter}
            onChange={(e) =>
              onFilterChange({ ...filter, deadlineFilter: e.target.value as DeadlineFilter })
            }
          >
            {DEADLINE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground shrink-0 text-xs font-medium">Sort</span>
          <select
            aria-label="Sort by"
            className={SELECT_CLASS}
            value={sort.field}
            onChange={(e) => onSortChange({ ...sort, field: e.target.value as SortField })}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              onSortChange({ ...sort, direction: sort.direction === "asc" ? "desc" : "asc" })
            }
            className="border-input bg-background hover:bg-muted h-8 rounded-md border px-3 text-xs font-medium transition-colors"
          >
            {sort.direction === "asc" ? "↑ Asc" : "↓ Desc"}
          </button>
        </div>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() =>
              onFilterChange({ stage: "all", location: "", deadlineFilter: "all", search: "" })
            }
            className="text-muted-foreground hover:text-foreground ml-auto flex items-center gap-1 text-xs transition-colors"
          >
            <X className="h-3 w-3" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
