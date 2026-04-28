# Meridian

A candidate-facing Applicant Tracking System (ATS) built as a CS 490 Capstone Project.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui
- **Database:** PostgreSQL via Supabase
- **ORM:** Prisma
- **Auth:** Supabase Auth
- **AI:** Vercel AI SDK + Google Gemini
- **Forms:** react-hook-form + zod
- **Testing:** Jest + React Testing Library + Playwright
- **Package Manager:** pnpm

---

## Prerequisites

Make sure you have the following installed before starting:

- [Node.js](https://nodejs.org/) v18 or higher
- [pnpm](https://pnpm.io/installation): install with `npm install -g pnpm`
- A [Supabase](https://supabase.com/) account and project

---

## Getting Started

### 1. Clone the repository

```bash
git clone <repo-url>
cd ats
```

> **Note:** `pnpm create next-app` was used to bootstrap this project initially and is already committed to the repo. Teammates cloning the repo do not need to run it.

### 2. Install dependencies

```bash
pnpm install
```

This also runs `husky` automatically to set up git hooks.

### 3. Set up environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env.local
```

You also need a separate `.env` file for the Prisma CLI (it reads this file directly during migrations):

```bash
cp .env.example .env
```

Open both files and fill in the values. See [Environment Variables](#environment-variables) below for where to find each value.

> **Never commit `.env` or `.env.local`.** They are gitignored. Only `.env.example` is committed.

### 4. Generate the Prisma client

```bash
pnpm db:generate
```

This reads `prisma/schema.prisma` and generates the type-safe Prisma client into `node_modules/@prisma/client`. Run this whenever the schema changes.

### 5. Run database migrations

```bash
pnpm db:migrate
```

This connects to your Supabase database using `DIRECT_URL` and creates all tables defined in the Prisma schema. You will be prompted to name the migration (e.g. `init`).

### 6. Install Playwright browsers (for e2e tests)

```bash
pnpx playwright install
```

Only needs to be run once.

### 7. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

Both `.env` and `.env.local` must contain the same database variables. `.env` is read by the Prisma CLI. `.env.local` is read by Next.js at runtime.

| Variable                        | Where to find it                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase Dashboard → Project Settings → API                                                                   |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API                                                                   |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase Dashboard → Project Settings → API                                                                   |
| `DATABASE_URL`                  | Supabase Dashboard → Project Settings → Database → Connection string → **Transaction pooler** (port **6543**) |
| `DIRECT_URL`                    | Supabase Dashboard → Project Settings → Database → Connection string → **Direct connection** (port **5432**)  |
| `GOOGLE_GENERATIVE_AI_API_KEY`  | [aistudio.google.com](https://aistudio.google.com/)                                                           |
| `NEXT_PUBLIC_APP_URL`           | `http://localhost:3000` for local dev                                                                         |

### Important: Connection string format

Supabase provides two connection strings and both are required:

```env
# Runtime queries - Transaction pooler via PgBouncer, port 6543
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true&schema=public"

# Migrations only - Direct connection, port 5432
DIRECT_URL="postgresql://postgres:[password]@db.[project-ref].supabase.com:5432/postgres?schema=public"
```

> **Common mistake:** Using port `5432` on the pooler host (`pooler.supabase.com`) for `DATABASE_URL` will cause a `FATAL: Tenant or user not found` error. The pooler host only accepts connections on port `6543`.

---

## Available Scripts

### Development

```bash
pnpm dev              # Start development server
pnpm build            # Build for production
pnpm start            # Start production server
```

### Code quality

```bash
pnpm lint             # Run ESLint
pnpm lint:fix         # Run ESLint and auto-fix issues
pnpm format           # Format all files with Prettier
pnpm format:check     # Check formatting without writing
pnpm type-check       # Run TypeScript compiler check without emitting
```

### Testing

```bash
pnpm test             # Run unit tests
pnpm test:watch       # Run unit tests in watch mode
pnpm test:coverage    # Run unit tests with coverage report
pnpm test:e2e         # Run Playwright end-to-end tests
```

### Database

```bash
pnpm db:generate      # Regenerate Prisma client after schema changes
pnpm db:migrate       # Create and run a new migration (uses DIRECT_URL)
pnpm db:push          # Push schema changes without migration history (dev only)
pnpm db:studio        # Open Prisma Studio GUI to browse your database
```

---

## Project Structure

```
ats/
├── app/                  # Next.js App Router pages and layouts
├── prisma/
│   └── schema.prisma     # Database schema - all domain models defined here
├── public/               # Static assets
├── .env.example          # Environment variable template (safe to commit)
├── .husky/
│   └── pre-commit        # Runs lint-staged before every commit
├── jest.config.ts        # Jest configuration
├── jest.setup.ts         # Jest global setup (jest-dom matchers)
└── package.json
```

---

## Database Schema

The Prisma schema defines the following domain models:

| Model             | Description                                                  |
| ----------------- | ------------------------------------------------------------ |
| `User`            | App-level user, mirrors Supabase `auth.users` by UUID        |
| `Profile`         | Candidate background data (1:1 with User)                    |
| `Experience`      | Employment and project entries under a Profile               |
| `Education`       | Education entries under a Profile                            |
| `Skill`           | Skills with category and proficiency under a Profile         |
| `Job`             | A tracked job application with stage, priority, and deadline |
| `JobActivity`     | Timeline events per Job (interviews, notes, stage changes)   |
| `Document`        | A named resume or cover letter owned by a User               |
| `DocumentVersion` | A specific version of a Document                             |
| `JobDocumentLink` | Join table linking a Job to a DocumentVersion                |

After any changes to `prisma/schema.prisma`, run:

```bash
pnpm db:generate    # Regenerate the client
pnpm db:migrate     # Apply changes to the database
```

---

## Git Workflow

This project uses **husky** and **lint-staged** to enforce code quality on every commit.

On each commit, staged files are automatically:

- Linted and auto-fixed (`next lint --fix`) for `.ts` / `.tsx` files
- Formatted (`prettier --write`) for all file types

If lint errors cannot be auto-fixed, the commit will be blocked until they are resolved.

Recommended branch workflow:

1. Create a feature branch per story: `git checkout -b feature/your-story`
2. Commit your changes
3. Open a pull request
4. Merge only after CI checks pass

---

## Troubleshooting

**`FATAL: Tenant or user not found` during migration**

- Check that `DATABASE_URL` uses port `6543` (not `5432`) on the pooler host
- Check that `DIRECT_URL` uses the direct host (`db.[project-ref].supabase.com`) on port `5432`

**`P1001: Can't reach database server` during migration**

- Your Supabase project may be paused. Check the dashboard and restore it if needed.
- Check Project Settings → Network for IP restrictions and add your IP if needed

**`pnpm db:generate` fails**

- Make sure `pnpm install` has been run first
- Make sure `prisma/schema.prisma` exists

**Husky hooks not running**

- Run `pnpm prepare` once to initialize husky after cloning

---

## Production Database (S3-016)

The production database is a Supabase PostgreSQL project. The schema and all migrations are managed through Prisma.

### Applying migrations to production

When a new migration is merged to main, it needs to be applied to the production Supabase project:

1. Make sure your `.env` file has `DIRECT_URL` pointing at the **production** Supabase project (not your local dev project)
2. Run:
   ```bash
   pnpm db:migrate
   ```
3. To verify it worked, go to the Supabase dashboard → SQL Editor and run:
   ```sql
   SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5;
   ```
   You should see the new migration listed with a `finished_at` timestamp.

> **Tip:** After applying migrations, switch `DIRECT_URL` back to your dev project so you don't accidentally run future migrations against production.

### Rollback strategy

Prisma does not support automatic rollbacks. If a migration causes a problem in production:

1. **Before any migration**, take a manual backup: Supabase Dashboard → Database → Backups → Create backup
2. If something goes wrong after migrating, write a new migration that reverses the change (e.g. if you added a column, write one that drops it) and run `pnpm db:migrate` again
3. If the data is corrupted and a reverse migration won't help, restore from the backup taken in step 1 via the Supabase dashboard

---

## Deployment (S3-017)

The app is deployed to [Vercel](https://meridian-1159.vercel.app) and connected to this GitHub repository.

### How deployment works

- Every merge to the `main` branch automatically triggers a new production deployment on Vercel
- Vercel builds the app, runs checks, and only promotes the deployment to production if the build succeeds
- You can monitor deployment status and history in the Vercel dashboard

### CI pipeline

Before code reaches `main`, the GitHub Actions CI pipeline runs automatically on every push and pull request. It checks:

1. Dependencies install cleanly
2. Prisma client generates without errors
3. Code is formatted correctly
4. No ESLint errors
5. No TypeScript errors
6. Production build succeeds
7. All unit tests pass

If any of these steps fail, the CI check is marked as failed and the pull request should not be merged until it's fixed.

### Deploying a change

1. Create a feature branch and make your changes
2. Open a pull request. CI runs automatically.
3. Fix any CI failures.
4. Merge to `main`. Vercel deploys automatically.
5. Check the Vercel dashboard to confirm the deployment succeeded

---

## Demo Checklist (S3-022)

Run through this list before every demo or presentation to make sure everything is working.

### Before the demo

1. Make sure the latest code is deployed on Vercel
2. Make sure all migrations have been applied to the production database (see Production Database section above)
3. Open the app in a browser and log in
4. Check that there are no error messages or blank pages

### Smoke test

Walk through these steps in order. If any step fails, fix it before the demo.

1. Go to the home page and log in with a test account
2. Create a new job application on the dashboard
3. Change the job stage using the stage selector
4. Open the job detail page by clicking the job title
5. Fill in the job description and save it
6. Go to the Documents tab and generate a resume
7. Go to the Document Library page and confirm the resume appears there
8. Link the resume back to the job from the Documents tab
9. Go to the Research and Prep tab and generate company research
10. Go back to the dashboard and confirm the stat cards show the correct counts

If all 10 steps work without errors, the app is ready for the demo.
