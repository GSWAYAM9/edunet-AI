-- Principals Connect AI — application tables.
-- Better Auth's own tables ("user", "session", "account", "verification")
-- are created by `npm run db:migrate` before this file runs.

-- ───────────── Principals Network ─────────────
CREATE TABLE IF NOT EXISTS posts (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  tag         TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS posts_created_idx ON posts (created_at DESC);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id  INT  NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  following_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id           SERIAL PRIMARY KEY,
  sender_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  receiver_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  body         TEXT NOT NULL,
  read         BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_pair_idx ON messages (sender_id, receiver_id, created_at);

-- ───────────── Global Job Portal ─────────────
CREATE TABLE IF NOT EXISTS jobs (
  id              SERIAL PRIMARY KEY,
  posted_by       TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  category        TEXT NOT NULL,          -- principal | vice-principal | teacher | administrative
  subject         TEXT,
  school_name     TEXT NOT NULL,
  country         TEXT NOT NULL,
  city            TEXT,
  board           TEXT,
  salary          TEXT,
  accommodation   BOOLEAN NOT NULL DEFAULT false,
  experience_min  INT NOT NULL DEFAULT 0,
  description     TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_applications (
  id          SERIAL PRIMARY KEY,
  job_id      INT  NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  cover_note  TEXT,
  status      TEXT NOT NULL DEFAULT 'submitted',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, user_id)
);

-- ───────────── Vendor Marketplace ─────────────
CREATE TABLE IF NOT EXISTS vendor_listings (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  company      TEXT NOT NULL,
  category     TEXT NOT NULL,   -- ERP Software | Smart Classroom | Furniture | Uniforms | Lab Equipment | ...
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  price_range  TEXT,
  country      TEXT,
  rating       NUMERIC(2,1) DEFAULT 4.5,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generic enquiry table: quotations, tour bookings, admissions counselling,
-- partnership requests. item_type tells which module it belongs to.
CREATE TABLE IF NOT EXISTS enquiries (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL,     -- quote | tour | abroad | partnership
  item_id     INT  NOT NULL,
  details     TEXT,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  status      TEXT NOT NULL DEFAULT 'open',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generic enrolment table: training courses, exam registrations, event RSVPs.
CREATE TABLE IF NOT EXISTS enrollments (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL,     -- training | exam | event
  item_id     INT  NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

-- ───────────── School ERP (scoped to the signed-in school account) ─────────────
CREATE TABLE IF NOT EXISTS erp_students (
  id                SERIAL PRIMARY KEY,
  owner_id          TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  grade             TEXT NOT NULL,
  section           TEXT,
  guardian          TEXT,
  phone             TEXT,
  admission_status  TEXT NOT NULL DEFAULT 'enrolled',   -- applied | enrolled | withdrawn
  fee_total         NUMERIC(12,2) NOT NULL DEFAULT 0,
  fee_paid          NUMERIC(12,2) NOT NULL DEFAULT 0,
  transport_route   TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS erp_attendance (
  student_id  INT  NOT NULL REFERENCES erp_students(id) ON DELETE CASCADE,
  day         DATE NOT NULL,
  status      TEXT NOT NULL,   -- present | absent | late
  PRIMARY KEY (student_id, day)
);

CREATE TABLE IF NOT EXISTS erp_staff (
  id          SERIAL PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL,
  department  TEXT,
  salary      NUMERIC(12,2) DEFAULT 0,
  phone       TEXT,
  joined_on   DATE DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS erp_routes (
  id          SERIAL PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  vehicle     TEXT,
  driver      TEXT,
  stops       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────── Catalogue modules ─────────────
CREATE TABLE IF NOT EXISTS exams (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,   -- Space Science | AI | Mathematics | Science | Olympiad | Scholarship
  grades       TEXT NOT NULL,   -- e.g. "6-10"
  grade_min    INT NOT NULL,
  grade_max    INT NOT NULL,
  organizer    TEXT NOT NULL,
  exam_date    DATE,
  fee          TEXT,
  mode         TEXT,
  description  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tours (
  id                 SERIAL PRIMARY KEY,
  title              TEXT NOT NULL,
  destination        TEXT NOT NULL,
  region             TEXT NOT NULL,   -- USA | India | Europe | Asia | Exchange
  duration_days      INT NOT NULL,
  price_per_student  TEXT NOT NULL,
  min_group          INT NOT NULL DEFAULT 20,
  grades             TEXT,
  highlights         TEXT NOT NULL,
  description        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trainings (
  id             SERIAL PRIMARY KEY,
  title          TEXT NOT NULL,
  provider       TEXT NOT NULL,
  audience       TEXT NOT NULL,   -- Principals | Teachers | Admin staff
  format         TEXT NOT NULL,   -- Online | In-person | Hybrid
  duration       TEXT NOT NULL,
  certification  BOOLEAN NOT NULL DEFAULT true,
  price          TEXT,
  description    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS universities (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  country      TEXT NOT NULL,
  programs     TEXT NOT NULL,
  intake       TEXT,
  tuition      TEXT,
  ranking      TEXT,
  description  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS partnerships (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  school_name  TEXT NOT NULL,
  country      TEXT NOT NULL,
  kind         TEXT NOT NULL,   -- Sister School | Student Exchange | Cultural Exchange | Teacher Exchange | Joint Project
  grades       TEXT,
  description  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  kind         TEXT NOT NULL,   -- Conference | Webinar | Workshop
  starts_at    TIMESTAMPTZ NOT NULL,
  location     TEXT NOT NULL,   -- city or "Online"
  organizer    TEXT NOT NULL,
  description  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────── AI usage log ─────────────
CREATE TABLE IF NOT EXISTS ai_messages (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  channel     TEXT NOT NULL,   -- assistant | teacher
  role        TEXT NOT NULL,   -- user | model
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_messages_user_idx ON ai_messages (user_id, channel, created_at);

-- ───────────── Production additions ─────────────
-- Official website / registration link for admin-published listings.
ALTER TABLE exams        ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE tours        ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE trainings    ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE universities ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE events       ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE exams        ALTER COLUMN exam_date DROP NOT NULL;

-- Status for enquiries handled by the platform team (tours, abroad counselling).
CREATE INDEX IF NOT EXISTS enquiries_type_idx ON enquiries (item_type, created_at DESC);
CREATE INDEX IF NOT EXISTS enrollments_type_idx ON enrollments (item_type, item_id);

-- One-off data tasks that have already run.
CREATE TABLE IF NOT EXISTS app_meta (
  key         TEXT PRIMARY KEY,
  done_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Cache of live external job searches (Adzuna / Google Search), kept for a few hours.
CREATE TABLE IF NOT EXISTS ext_job_cache (
  key         TEXT PRIMARY KEY,
  data        JSONB NOT NULL,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
