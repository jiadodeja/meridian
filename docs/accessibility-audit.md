# Accessibility Audit — S3-019

## Audit Method

Tool: Lighthouse 13.0.2 (Chrome DevTools)
Device emulation: Moto G Power (mobile)
Network throttling: Slow 4G
Session type: Initial page load, single page session
Dates: 2026-04-27 (job detail, local), 2026-04-28 (dashboard, deployed)

---

## Pages Audited

| Page       | URL          | Before (Accessibility) | After (Performance) | After (Accessibility) | After (Best Practices) | After (SEO) |
| ---------- | ------------ | ---------------------- | ------------------- | --------------------- | ---------------------- | ----------- |
| Dashboard  | `/dashboard` | 88                     | 99                  | 96                    | 100                    | 100         |
| Job Detail | `/jobs/[id]` | 83                     | 100                 | 100                   | 100                    | 100         |

> Post-fix scores captured on deployed app (meridian-1159.vercel.app).

---

## Issues Found

### 1. Buttons without accessible name (Critical)

Icon-only buttons rendered no text and no `aria-label`, so screen readers announced them as "button" with no context.

Failing elements:

- Job Outcome section collapse/expand toggle (chevron icon, no label)
- Edit and Delete buttons in the Follow-up tracker (Pencil/Trash icons, no label)
- Edit and Delete buttons in the Interview tracker (Pencil/Trash icons, no label)
- Close button on the document link picker

### 2. Form elements without associated labels (Serious)

Several `<input>` and `<select>` elements inside React Hook Form fields were not programmatically associated with their visible labels. The shadcn `FormControl` wrapper placed the generated `id` on a `<div>`, not on the input element itself, so `<label htmlFor="...">` pointed to the wrong element.

Failing elements:

- `input[name="title"]`
- `input[name="company"]`
- `input[name="appliedAt"]`
- `input[name="deadline"]`
- Stage, Source, and Experience Level `<select>` elements
- Priority and Remote `<input type="checkbox">`

### 3. Heading hierarchy skipped a level (Moderate)

The "Overview" card title on the job detail page was rendered as `<h3>` while no `<h2>` existed between the page `<h1>` and that heading. On the dashboard, job card titles were rendered as `<h3>` with only a `<h1>` ("Dashboard") above them, also skipping a level. Both break sequential heading order for screen reader navigation.

### 4. Unlabeled filter/sort select elements on dashboard (Serious)

Three `<select>` elements in the job list controls (Stage filter, Deadline filter, Sort by) had no programmatic label. Each had a visible `<span>` label beside it but no `aria-label` or `<label for>` association.

### 5. Insufficient color contrast on dashboard stat cards (Moderate)

Several stat card elements use light-colored text on matching light backgrounds (e.g. `text-blue-500` on `bg-blue-100`, `text-yellow-500` on `bg-yellow-100`) that do not meet WCAG AA contrast minimums for small text. Deferred — see below.

---

## Fixes Applied

All fixes were applied in branch `feature/s3-019-accessibility`.

| Issue                                                                                  | File                                 | Fix                                                                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Select elements (Stage, Source, Experience Level) have no label association            | `app/(dashboard)/jobs/[id]/page.tsx` | Added `aria-label` to each `<select>`                                                                                 |
| Checkbox inputs (Priority, Remote) have no label association                           | `app/(dashboard)/jobs/[id]/page.tsx` | Added `aria-label` to each `<input type="checkbox">`                                                                  |
| Close button on link picker has no accessible name                                     | `app/(dashboard)/jobs/[id]/page.tsx` | Added `aria-label="Close"`                                                                                            |
| "Overview" card heading was `<h3>`                                                     | `app/(dashboard)/jobs/[id]/page.tsx` | Replaced `<CardTitle>` with `<h2>`                                                                                    |
| Job Outcome collapse toggle is icon-only                                               | `components/job-outcome-section.tsx` | Added dynamic `aria-label` ("Expand/Collapse job outcome")                                                            |
| Edit/Delete buttons in follow-up list are icon-only                                    | `components/follow-up-tracker.tsx`   | Added `aria-label="Edit follow-up"` and `aria-label="Delete follow-up"`                                               |
| Edit/Delete buttons in interview list are icon-only                                    | `components/interview-tracker.tsx`   | Added `aria-label="Edit interview"` and `aria-label="Delete interview"`                                               |
| Form input label association broken — `id` placed on wrapper `<div>` not the `<input>` | `components/ui/form.tsx`             | Updated `FormControl` to use `React.cloneElement` so the generated `id` is passed directly to the child input element |
| Filter/sort selects (Stage, Deadline, Sort) have no label association                  | `components/job-controls.tsx`        | Added `aria-label` to each `<select>`                                                                                 |
| Job card title was `<h3>` skipping `<h2>`                                              | `app/(dashboard)/dashboard/page.tsx` | Changed `<h3>` to `<h2>`                                                                                              |

---

## Deferred Items

| Issue                                               | Reason                                                                                                                                                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Insufficient color contrast on dashboard stat cards | Stat cards use light-colored text on matching light backgrounds (e.g. `text-blue-500` on `bg-blue-100`). Fixing requires changing the color scheme. Deferred to avoid visual design regression. |
| Manual keyboard navigation testing                  | Lighthouse automated checks cover a subset of accessibility issues. Full keyboard-only walkthrough was not completed this sprint.                                                               |

---

## Notes

Lighthouse automated checks cover approximately 30–40% of WCAG issues. The fixes applied here address the issues surfaced by the automated audit. Manual testing with a screen reader (VoiceOver/NVDA) and keyboard-only navigation would be required for full WCAG 2.1 AA compliance, which is out of scope for this sprint.
