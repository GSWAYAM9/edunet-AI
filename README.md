# Principals Connect AI — Global School Leadership Network

**Connecting School Leaders. Empowering Global Education.**
A Nilaa AI × Go4Guru platform: LinkedIn + Education Marketplace + AI-powered School Management.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · Better Auth (email/password + optional Google) · PostgreSQL · Google Gemini

## What's included

| Area | Features |
|---|---|
| Landing page | Hero, ecosystem, all modules, AI examples, audiences |
| Auth | Sign in, 3-step registration (role → account → profile), Google sign-in + onboarding, protected routes |
| Dashboard | Overview, stats, every module, suggestions, quick AI box |
| AI Assistant | Gemini with function-calling over live platform data (members, jobs, vendors, partnerships, exams, tours, training, universities, events, your ERP); voice input; markdown replies |
| Principals Network | Feed (post / like), find people, follow, direct messages |
| Global Job Portal | Browse & filter (incl. accommodation), apply, post vacancies, manage applicants |
| Vendor Marketplace | Browse, request quotations, vendors list products and see leads |
| School ERP | Admissions, students, fees, attendance, academics, HR & staff, transport (private per account) |
| AI Teacher | Gemini tutor for NCERT/CBSE, ICSE, IB, IGCSE, NEET and IIT-JEE |
| Competitive Exams, Tours, Teacher Development, Abroad Studies, Partnerships, Events | Filter, register / enquire / enrol / RSVP, post opportunities, host events |

## Run locally

```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL, BETTER_AUTH_SECRET, GEMINI_API_KEY
npm run db:migrate              # creates Better Auth + app tables and loads sample data
npm run dev                     # http://localhost:3000
```

`npm run db:migrate` is safe to run again; sample data is only loaded into an empty database.

## Deploy to Vercel

1. Push this folder to GitHub and import the repo in Vercel.
2. Add the environment variables from `.env.example` in Vercel → Settings → Environment Variables
   (set `BETTER_AUTH_URL` to your production URL).
3. Run `npm run db:migrate` once against the production `DATABASE_URL` (from your machine).
4. For Google sign-in, add `https://YOUR-DOMAIN/api/auth/callback/google` as an authorised redirect URI.

## Notes

- Sample jobs, vendors, exams, tours, trainings, universities, partnerships and events in `db/seed.sql` are placeholders — replace them with real listings before launch.
- Never commit `.env.local`; it is git-ignored.
- AI requests are limited to 15 messages per user per minute (`src/app/api/ai/route.ts`).

## Project layout

```
src/app/page.tsx                 Landing page
src/app/sign-in, sign-up, onboarding
src/app/dashboard/*              Dashboard + one folder per module
src/app/dashboard/actions.ts     All server actions (every write checks the session)
src/app/api/ai/route.ts          Gemini endpoint (assistant + AI teacher)
src/lib/auth.ts                  Better Auth config (profile fields)
src/lib/ai-tools.ts              Tools Gemini calls to match requests to platform data
db/schema.sql, db/seed.sql       App tables and sample data
scripts/migrate.ts               Migration runner
```
