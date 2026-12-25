# Principals Connect AI — Global School Leadership Network

**Connecting School Leaders. Empowering Global Education.**
A Nilaa AI × Go4Guru platform: LinkedIn + Education Marketplace + AI-powered School Management.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · Better Auth (email/password + optional Google) · PostgreSQL · Google Gemini

## What's included

| Area | Features |
|---|---|
| Landing page | Hero, ecosystem, all modules, AI examples, audiences |
| Auth | Google sign-in / sign-up (Better Auth), profile onboarding (role, school, location, details), protected routes |
| Dashboard | Overview, stats, every module, suggestions, quick AI box |
| Community feed | LinkedIn-style Home feed for every role: posts, photos (up to 6), videos (Vercel Blob upload or YouTube link), articles, likes, comments, For you / Network tabs, infinite scroll |
| Principals Network | Feed (post / like), find people, follow, direct messages |
| Global Job Portal | Browse & filter (incl. accommodation), apply, post vacancies, manage applicants |
| Vendor Marketplace | Browse, request quotations, vendors list products and see leads |
| School ERP | Admissions, students, fees, attendance, academics, HR & staff, transport (private per account) |
| AI Teacher | Gemini tutor for NCERT/CBSE, ICSE, IB, IGCSE, NEET and IIT-JEE |
| Competitive Exams, Tours, Teacher Development, Partnerships, Events | Filter, register / enquire / enrol / RSVP, post opportunities, host events |

## Role dashboards & AI

Each member gets a dashboard for their role (set at sign-up / onboarding):

| Principal | Teacher | Vendor |
|---|---|---|
| Profile · Start a Post · Jobs That Match You · Post a Job · Manage Job Posts · Connections · Messaging · Notifications · Vendors · Events · My School | Home · Profile · Start a Post · Jobs That Match You · My Applications · Connections · Messaging · Training · MyTuty · Notifications | Home · Company Profile · Products & Services · Offers · Free Items · School Requirements · Submit Quotation · Connections · Messaging · Notifications · Reach Schools |

AI engines (`src/lib/matching.ts`, `src/lib/moderation.ts`); every match shows the reasons it was made:

- **Job Matching AI**: ranks vacancies for each member (role, subject, board, city, experience), suggests candidates under Manage Job Posts, and notifies strong matches when a job is posted.
- **Job Discovery AI**: live vacancies worldwide found by Google Gemini with Google Search grounding (title, employer, salary, description, requirements, dates, checked apply links), cached 6 hours.
- **Vendor Matching AI**: schools post requirements; matching suppliers are notified, quote, and the school shortlists or accepts.
- **Connection AI**: suggests people by mutual connections, city, board, role and subject.
- **Education AI**: recommends courses, and competitions that fit the grades in the school's ERP.
- **Content Moderation AI**: rules + Gemini screen posts, jobs, listings, offers, requirements and messages to strangers. Abuse is blocked; suspected spam/scams are held for the admin queue (Admin → Moderation), which also lists suspicious accounts.
- **Marketing AI**: ranks schools for each vendor, sends an offer to them (once per 24 h), and writes outreach copy.

## School ERP bulk import

Every School ERP list can be filled from an Excel (.xlsx) or CSV file: **Students, Admissions, Fees, Attendance, HR & Staff and Transport** (Academics is built from Students + Attendance).
Each tab has *Import from Excel / CSV* with downloadable templates. Headings are matched flexibly ("Name of Student", "Class", "Mobile No.", "Father's Name"…),
grades like `V`, `5th`, `Std 5` become `Class 5`, Indian dates (22/12/2026) and ₹/comma amounts are understood, and every row is previewed and validated
before saving. Re-importing a file updates existing records instead of duplicating them. Logic: `src/lib/erp-import.ts`, `src/app/dashboard/erp/import-actions.ts`.

## Academic Planner

School ERP → Academics → **Plan academics** opens `/dashboard/erp/planner`: pick a class, subject, board, date range and timetable, and Gemini builds a
structured **scheme of work** (units, week-by-week or month-by-month schedule, assessment plan, resources, sample lessons) or detailed **lesson plans**
for a topic. Plans are saved per school and download as an A4 PDF (rendered in the browser with `@react-pdf/renderer`; Noto Sans + Noto Sans Devanagari
in `public/fonts` so Hindi/Sanskrit plans render correctly).

## Run locally

```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL, BETTER_AUTH_SECRET, GEMINI_API_KEY
npm run db:migrate              # creates/updates all Better Auth + app tables
npm run dev                     # http://localhost:3000
```

`npm run db:migrate` is safe to run again. The site starts empty: real listings come from members and the admin panel.

## Deploy to Vercel

1. Push this folder to GitHub and import the repo in Vercel.
2. Add the environment variables from `.env.example` in Vercel → Settings → Environment Variables
   (set `BETTER_AUTH_URL` to your production URL).
3. Run `npm run db:migrate` once against the production `DATABASE_URL` (from your machine).
4. For Google sign-in, add `https://YOUR-DOMAIN/api/auth/callback/google` as an authorised redirect URI.

## Admin panel

Put your email in `ADMIN_EMAILS` (comma-separated for several admins). Admins get an **Admin** link in the sidebar
(`/dashboard/admin`) to:

- publish exams/olympiads/scholarships, educational tours, training courses and official events
- follow up tour enquiries (with the member's contact details) and see exam registrations, course enrolments and RSVPs
- remove any job, vendor listing, partnership post or network post (moderation)
- see member counts and the member list

Jobs, vendor listings, partnership opportunities, events and network posts are also created directly by members.

## Deleting all members

`npm run db:delete-users -- --confirm` permanently removes every account and everything members created
(admin-published exams, tours and trainings are kept). It runs against `DATABASE_URL` in `.env.local`.

## Notes

- Never commit `.env.local`; it is git-ignored.
- AI requests are limited to 15 messages per user per minute (`src/app/api/ai/route.ts`).
- `/api/health` returns `{ ok, db }` publicly; signed-in admins also see which settings are configured.

## Project layout

```
src/app/page.tsx                 Landing page
src/app/sign-in, sign-up, onboarding
src/app/dashboard/*              Dashboard + one folder per module
src/app/dashboard/actions.ts     All server actions (every write checks the session)
src/app/api/ai/route.ts          Gemini endpoint (MyTuty, teachers only)
src/lib/auth.ts                  Better Auth config (profile fields)
src/lib/ai-tools.ts              Tools Gemini calls to match requests to platform data
db/schema.sql                    App tables
scripts/migrate.ts               Migration runner
```
