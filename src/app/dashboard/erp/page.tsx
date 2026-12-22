import Link from "next/link";
import { LayoutDashboard, Trash2 } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ImportPanel } from "./ImportPanel";
import { Empty, Field, FormPanel, PageHeader, Stat, Tabs, fmtDate, money, todayISO } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { erpAddRoute, erpAddStaff, erpAddStudent, erpDelete, erpRecordPayment, erpSaveAttendance, erpSetAdmission } from "../actions";

export const metadata = { title: "School ERP – Principals Connect AI" };

const TABS = [
  { id: "overview", label: "Overview" }, { id: "admissions", label: "Admissions" }, { id: "students", label: "Students" },
  { id: "fees", label: "Fees" }, { id: "attendance", label: "Attendance" }, { id: "academics", label: "Academics" },
  { id: "staff", label: "HR & Staff" }, { id: "transport", label: "Transport" },
];
const GRADES = ["Nursery", "LKG", "UKG", ...Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`)];

type Student = { id: number; name: string; grade: string; section: string | null; guardian: string | null; phone: string | null; admission_status: string; fee_total: string; fee_paid: string; transport_route: string | null; created_at: string };

export default async function ERPPage({ searchParams }: { searchParams: Promise<{ tab?: string; day?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? sp.tab! : "overview";
  const u = await requireUser();
  const students = await query<Student>(`SELECT * FROM erp_students WHERE owner_id=$1 ORDER BY CASE grade WHEN 'Nursery' THEN -2 WHEN 'LKG' THEN -1 WHEN 'UKG' THEN 0 ELSE COALESCE(substring(grade from '\\d+')::int, 99) END, grade, section, name`, [u.id]);
  const routes = await query<{ id: number; name: string; vehicle: string | null; driver: string | null; stops: string | null }>(`SELECT * FROM erp_routes WHERE owner_id=$1 ORDER BY name`, [u.id]);

  return (
    <>
      <PageHeader icon={LayoutDashboard} accent="bg-violet-500" title="School ERP"
        subtitle={`Admissions, fees, attendance, HR, transportation and academics${u.organization ? ` for ${u.organization}` : ""}. Your data is private to your account.`} />
      <Tabs base="/dashboard/erp" current={tab} tabs={TABS} />
      {tab === "overview" && <Overview userId={u.id} students={students} routes={routes.length} />}
      {tab === "admissions" && <Admissions students={students} routes={routes} />}
      {tab === "students" && <Students students={students} routes={routes} />}
      {tab === "fees" && <Fees students={students} />}
      {tab === "attendance" && <Attendance students={students} day={sp.day} />}
      {tab === "academics" && <Academics userId={u.id} />}
      {tab === "staff" && <Staff userId={u.id} />}
      {tab === "transport" && <Transport routes={routes} students={students} />}
    </>
  );
}

function StudentForm({ routes, status }: { routes: { name: string }[]; status: "applied" | "enrolled" }) {
  return (
    <>
      <input type="hidden" name="admission_status" value={status} />
      <Field label="Student name *"><input name="name" required className="input" /></Field>
      <Field label="Grade *"><select name="grade" required className="input">{GRADES.map((g) => <option key={g}>{g}</option>)}</select></Field>
      <Field label="Section"><input name="section" className="input" placeholder="A" /></Field>
      <Field label="Parent / guardian"><input name="guardian" className="input" /></Field>
      <Field label="Phone"><input name="phone" className="input" /></Field>
      <Field label="Annual fee (₹)"><input name="fee_total" type="number" min={0} className="input" placeholder="e.g. 85000" /></Field>
      <Field label="Fee paid now (₹)"><input name="fee_paid" type="number" min={0} defaultValue={0} className="input" /></Field>
      <Field label="Transport route">
        <select name="transport_route" className="input"><option value="">No transport</option>{routes.map((r) => <option key={r.name}>{r.name}</option>)}</select>
      </Field>
    </>
  );
}

async function Overview({ userId, students, routes }: { userId: string; students: Student[]; routes: number }) {
  const enrolled = students.filter((s) => s.admission_status === "enrolled");
  const billed = enrolled.reduce((a, s) => a + Number(s.fee_total), 0);
  const paid = enrolled.reduce((a, s) => a + Number(s.fee_paid), 0);
  const att = await queryOne<{ present: number; marked: number }>(
    `SELECT count(*) FILTER (WHERE a.status IN ('present','late'))::int AS present, count(*)::int AS marked
     FROM erp_attendance a JOIN erp_students s ON s.id=a.student_id WHERE s.owner_id=$1 AND a.day=$2`, [userId, todayISO()]);
  const staff = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM erp_staff WHERE owner_id=$1`, [userId]);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Enrolled students" value={enrolled.length} hint={`${students.filter((s) => s.admission_status === "applied").length} applications pending`} />
        <Stat label="Fees collected" value={money(paid)} hint={`${money(billed - paid)} outstanding`} />
        <Stat label="Attendance today" value={att?.marked ? `${Math.round((att.present / att.marked) * 100)}%` : "—"} hint={att?.marked ? `${att.present}/${att.marked} present` : "Not marked yet"} />
        <Stat label="Staff" value={staff?.n ?? 0} hint={`${routes} transport routes`} />
      </div>
      {students.length === 0 && (
        <Empty title="Set up your school in minutes" hint="Start in Admissions or Students to add your first students, then mark attendance and record fees." />
      )}
      {billed > 0 && (
        <div className="card p-5">
          <p className="text-sm font-semibold">Fee collection</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-paper-2">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (paid / billed) * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs text-ink-900/55">{Math.round((paid / billed) * 100)}% of {money(billed)} collected</p>
        </div>
      )}
    </div>
  );
}

function Admissions({ students, routes }: { students: Student[]; routes: { name: string }[] }) {
  const apps = students.filter((s) => s.admission_status === "applied");
  return (
    <>
      <ImportPanel kind="admissions" />
      <FormPanel title="＋ New admission enquiry / application" action={erpAddStudent} submit="Save application">
        <StudentForm routes={routes} status="applied" />
      </FormPanel>
      {apps.length === 0 ? <Empty title="No pending applications" /> : (
        <div className="card divide-y divide-ink-900/5">
          {apps.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex-1">
                <p className="font-semibold">{s.name} <span className="font-normal text-ink-900/55">· {s.grade}</span></p>
                <p className="text-xs text-ink-900/55">{[s.guardian, s.phone, `Applied ${fmtDate(s.created_at)}`].filter(Boolean).join(" · ")}</p>
              </div>
              <form action={erpSetAdmission}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value="enrolled" /><SubmitButton className="btn-primary btn-sm">Approve & enrol</SubmitButton></form>
              <form action={erpSetAdmission}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value="withdrawn" /><SubmitButton className="btn-ghost btn-sm">Decline</SubmitButton></form>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Students({ students, routes }: { students: Student[]; routes: { name: string }[] }) {
  const list = students.filter((s) => s.admission_status === "enrolled");
  return (
    <>
      <ImportPanel kind="students" defaultOpen={list.length === 0} />
      <FormPanel title="＋ Add one student manually" action={erpAddStudent} submit="Add student">
        <StudentForm routes={routes} status="enrolled" />
      </FormPanel>
      {list.length === 0 ? <Empty title="No students yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Guardian</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Transport</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-ink-900/5">
              {list.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium">{s.name}</td>
                  <td className="px-4 py-3">{s.grade}{s.section ? `-${s.section}` : ""}</td>
                  <td className="px-4 py-3">{s.guardian ?? "—"}</td>
                  <td className="px-4 py-3">{s.phone ?? "—"}</td>
                  <td className="px-4 py-3">{s.transport_route ?? "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <form action={erpDelete}><input type="hidden" name="kind" value="student" /><input type="hidden" name="id" value={s.id} />
                      <button className="rounded p-1 text-ink-900/35 hover:text-rose-600" title="Remove"><Trash2 size={15} /></button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Fees({ students }: { students: Student[] }) {
  const list = students.filter((s) => s.admission_status === "enrolled");
  if (!list.length) return <Empty title="No students yet" hint="Import or add students in the Students tab to start tracking fees." />;
  return (
    <>
    <ImportPanel kind="fees" />
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
          <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Annual fee</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Record payment</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5">
          {list.map((s) => {
            const due = Number(s.fee_total) - Number(s.fee_paid);
            return (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}<span className="block text-xs font-normal text-ink-900/50">{s.grade}</span></td>
                <td className="px-4 py-3">{money(s.fee_total)}</td>
                <td className="px-4 py-3 text-emerald-700">{money(s.fee_paid)}</td>
                <td className={`px-4 py-3 font-semibold ${due > 0 ? "text-rose-600" : "text-emerald-700"}`}>{due > 0 ? money(due) : "Paid"}</td>
                <td className="px-4 py-3">
                  {due > 0 && (
                    <form action={erpRecordPayment} className="flex gap-2">
                      <input type="hidden" name="id" value={s.id} />
                      <input name="amount" type="number" min={1} max={due} required placeholder="₹" className="input w-28 py-1.5" />
                      <SubmitButton className="btn-ghost btn-sm">Save</SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

async function Attendance({ students, day }: { students: Student[]; day?: string }) {
  const d = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : todayISO();
  const list = students.filter((s) => s.admission_status === "enrolled");
  if (!list.length) return <Empty title="No students yet" hint="Import or add students in the Students tab to start marking attendance." />;
  const marks = await query<{ student_id: number; status: string }>(
    `SELECT student_id, status FROM erp_attendance WHERE day=$1 AND student_id = ANY($2::int[])`, [d, list.map((s) => s.id)]);
  const m = new Map(marks.map((x) => [x.student_id, x.status]));
  return (
    <>
      <ImportPanel kind="attendance" />
      <form className="mb-4 flex items-end gap-2">
        <input type="hidden" name="tab" value="attendance" />
        <Field label="Date"><input type="date" name="day" defaultValue={d} className="input" /></Field>
        <button className="btn-ghost">Load</button>
      </form>
      <form action={erpSaveAttendance} className="card overflow-hidden">
        <input type="hidden" name="day" value={d} />
        <ul className="divide-y divide-ink-900/5">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <p className="min-w-40 flex-1 text-sm font-medium">{s.name} <span className="text-xs font-normal text-ink-900/50">{s.grade}{s.section ? `-${s.section}` : ""}</span></p>
              {(["present", "absent", "late"] as const).map((st) => (
                <label key={st} className="flex items-center gap-1.5 text-sm capitalize">
                  <input type="radio" name={`att_${s.id}`} value={st} defaultChecked={(m.get(s.id) ?? "present") === st} className="accent-ink-900" /> {st}
                </label>
              ))}
            </li>
          ))}
        </ul>
        <div className="border-t border-ink-900/5 p-4"><SubmitButton>Save attendance for {fmtDate(d)}</SubmitButton></div>
      </form>
    </>
  );
}

async function Academics({ userId }: { userId: string }) {
  const rows = await query<{ grade: string; section: string | null; students: number; att: number | null }>(
    `SELECT s.grade, s.section, count(DISTINCT s.id)::int AS students,
            round(100.0 * count(a.*) FILTER (WHERE a.status IN ('present','late')) / NULLIF(count(a.*),0))::int AS att
     FROM erp_students s LEFT JOIN erp_attendance a ON a.student_id=s.id AND a.day > $2::date - 30
     WHERE s.owner_id=$1 AND s.admission_status='enrolled' GROUP BY s.grade, s.section ORDER BY CASE s.grade WHEN 'Nursery' THEN -2 WHEN 'LKG' THEN -1 WHEN 'UKG' THEN 0 ELSE COALESCE(substring(s.grade from '\\d+')::int, 99) END, s.grade, s.section`, [userId, todayISO()]);
  if (!rows.length) return <Empty title="No classes yet" hint="Classes are built automatically from your students. Import your student list in the Students tab." />;
  return (
    <>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-violet-50 px-5 py-4">
      <p className="text-sm text-violet-950"><b>Academic Planner:</b> AI-built schemes of work and lesson plans for any class, ready to download as PDF.</p>
      <Link href="/dashboard/erp/planner" className="btn-primary btn-sm">Open planner →</Link>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <div key={`${r.grade}-${r.section}`} className="card p-5">
          <p className="text-lg font-bold">{r.grade}{r.section ? ` – ${r.section}` : ""}</p>
          <p className="mt-1 text-sm text-ink-900/60">{r.students} students</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-900/45">30-day attendance</p>
          <p className="h-display text-2xl font-semibold">{r.att !== null ? `${r.att}%` : "—"}</p>
          <a href={`/dashboard/erp/planner?grade=${encodeURIComponent(r.grade)}&section=${encodeURIComponent(r.section ?? "")}`} className="mt-3 inline-block text-sm font-semibold text-ink-700 hover:underline">Plan academics →</a>
        </div>
      ))}
    </div>
    </>
  );
}

async function Staff({ userId }: { userId: string }) {
  const staff = await query<{ id: number; name: string; role: string; department: string | null; salary: string; phone: string | null; joined_on: string }>(
    `SELECT * FROM erp_staff WHERE owner_id=$1 ORDER BY department, name`, [userId]);
  const payroll = staff.reduce((a, s) => a + Number(s.salary), 0);
  return (
    <>
      <ImportPanel kind="staff" defaultOpen={staff.length === 0} />
      <FormPanel title="＋ Add one staff member manually" action={erpAddStaff} submit="Add staff">
        <Field label="Name *"><input name="name" required className="input" /></Field>
        <Field label="Role *"><input name="role" required className="input" placeholder="e.g. PGT Mathematics" /></Field>
        <Field label="Department"><input name="department" className="input" placeholder="e.g. Science" /></Field>
        <Field label="Monthly salary (₹)"><input name="salary" type="number" min={0} className="input" /></Field>
        <Field label="Phone"><input name="phone" className="input" /></Field>
        <Field label="Joined on"><input name="joined_on" type="date" className="input" /></Field>
      </FormPanel>
      {staff.length === 0 ? <Empty title="No staff added" /> : (
        <>
          <p className="mb-3 text-sm text-ink-900/60">{staff.length} staff · Monthly payroll {money(payroll)}</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
                <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Salary</th><th className="px-4 py-3">Joined</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-ink-900/5">
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium">{s.name}</td><td className="px-4 py-3">{s.role}</td><td className="px-4 py-3">{s.department ?? "—"}</td>
                    <td className="px-4 py-3">{money(s.salary)}</td><td className="px-4 py-3">{fmtDate(s.joined_on)}</td>
                    <td className="px-4 py-3 text-right"><form action={erpDelete}><input type="hidden" name="kind" value="staff" /><input type="hidden" name="id" value={s.id} />
                      <button className="rounded p-1 text-ink-900/35 hover:text-rose-600" title="Remove"><Trash2 size={15} /></button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function Transport({ routes, students }: { routes: { id: number; name: string; vehicle: string | null; driver: string | null; stops: string | null }[]; students: Student[] }) {
  return (
    <>
      <ImportPanel kind="routes" defaultOpen={routes.length === 0} />
      <FormPanel title="＋ Add one route manually" action={erpAddRoute} submit="Add route">
        <Field label="Route name *"><input name="name" required className="input" placeholder="e.g. Route 3 – Sector 21" /></Field>
        <Field label="Vehicle"><input name="vehicle" className="input" placeholder="e.g. DL 1PC 4521 (40 seats)" /></Field>
        <Field label="Driver"><input name="driver" className="input" placeholder="Name & phone" /></Field>
        <Field label="Stops"><input name="stops" className="input" placeholder="Comma-separated" /></Field>
      </FormPanel>
      {routes.length === 0 ? <Empty title="No routes yet" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {routes.map((r) => {
            const riders = students.filter((s) => s.transport_route === r.name && s.admission_status === "enrolled");
            return (
              <div key={r.id} className="card p-5">
                <div className="flex items-start justify-between">
                  <p className="font-bold">{r.name}</p>
                  <form action={erpDelete}><input type="hidden" name="kind" value="route" /><input type="hidden" name="id" value={r.id} />
                    <button className="rounded p-1 text-ink-900/35 hover:text-rose-600" title="Remove"><Trash2 size={15} /></button></form>
                </div>
                <p className="text-sm text-ink-900/60">{[r.vehicle, r.driver].filter(Boolean).join(" · ")}</p>
                {r.stops && <p className="mt-2 text-sm">Stops: {r.stops}</p>}
                <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-900/45">{riders.length} students</p>
                <p className="text-sm text-ink-900/70">{riders.map((s) => s.name).join(", ") || "—"}</p>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
