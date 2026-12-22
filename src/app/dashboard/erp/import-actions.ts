"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { todayISO } from "@/lib/time";
import { IMPORTS, IMPORT_CHUNK, cleanRow, type CleanRow, type ImportKind } from "@/lib/erp-import";

export type ImportResult = { added: number; updated: number; skipped: { row: number; reason: string }[]; error?: string };

const key = (...parts: (string | number | null | undefined)[]) => parts.map((p) => String(p ?? "").trim().toLowerCase()).join("|");
const studentKey = (name: unknown, grade: unknown, section: unknown) => key(name as string, grade as string, section as string);

/**
 * Imports one chunk (≤ IMPORT_CHUNK rows) of an ERP spreadsheet. `firstRow` is the spreadsheet
 * row number of rows[0], so skipped rows can be reported with their real line numbers.
 */
export async function erpImport(kind: ImportKind, rows: Record<string, string>[], firstRow: number): Promise<ImportResult> {
  const u = await requireUser();
  if (!IMPORTS[kind]) return { added: 0, updated: 0, skipped: [], error: "Unknown import type." };
  if (!Array.isArray(rows) || rows.length > IMPORT_CHUNK) return { added: 0, updated: 0, skipped: [], error: "Too many rows in one batch." };

  const skipped: ImportResult["skipped"] = [];
  const clean: { n: number; r: CleanRow }[] = [];
  rows.forEach((raw, i) => {
    const { row, error } = cleanRow(kind, raw ?? {});
    if (row) clean.push({ n: firstRow + i, r: row }); else skipped.push({ row: firstRow + i, reason: error! });
  });

  try {
    const res = await (kind === "students" || kind === "admissions" ? students(u.id, clean, kind, skipped)
      : kind === "fees" ? fees(u.id, clean, skipped)
      : kind === "attendance" ? attendance(u.id, clean, skipped)
      : kind === "staff" ? staff(u.id, clean)
      : routes(u.id, clean));
    revalidatePath("/dashboard/erp");
    return { ...res, skipped };
  } catch (e) {
    console.error("erpImport", kind, e);
    return { added: 0, updated: 0, skipped, error: "The import couldn't be saved. Please try again." };
  }
}

type Rows = { n: number; r: CleanRow }[];
type Skipped = ImportResult["skipped"];
const col = (rows: Rows, k: string) => rows.map((x) => x.r[k]);

async function students(owner: string, rows: Rows, kind: "students" | "admissions", skipped: Skipped) {
  const existing = await query<{ id: number; name: string; grade: string; section: string | null }>(
    `SELECT id, name, grade, section FROM erp_students WHERE owner_id=$1`, [owner]);
  const byKey = new Map(existing.map((s) => [studentKey(s.name, s.grade, s.section), s.id]));
  const toInsert: Rows = [], toUpdate: { id: number; x: Rows[number] }[] = [];
  const seen = new Set<string>();
  for (const x of rows) {
    const k = studentKey(x.r.name, x.r.grade, x.r.section);
    if (seen.has(k)) { skipped.push({ row: x.n, reason: "Duplicate of an earlier row in this file" }); continue; }
    seen.add(k);
    const id = byKey.get(k);
    if (id === undefined) toInsert.push(x);
    else if (kind === "students") toUpdate.push({ id, x });
    else skipped.push({ row: x.n, reason: "Already on your lists" });
  }
  const status = kind === "admissions" ? "applied" : "enrolled";
  if (toInsert.length) {
    await query(
      `INSERT INTO erp_students (owner_id, name, grade, section, guardian, phone, admission_status, fee_total, fee_paid, transport_route)
       SELECT $1, t.name, t.grade, t.section, t.guardian, t.phone, $2, t.fee_total, LEAST(t.fee_paid, GREATEST(t.fee_total, t.fee_paid)), t.route
       FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::numeric[], $9::numeric[], $10::text[])
         AS t(name, grade, section, guardian, phone, fee_total, fee_paid, route)`,
      [owner, status, col(toInsert, "name"), col(toInsert, "grade"), col(toInsert, "section"), col(toInsert, "guardian"),
       col(toInsert, "phone"), col(toInsert, "fee_total"), col(toInsert, "fee_paid"), col(toInsert, "transport_route")]);
  }
  if (toUpdate.length) {
    const r = toUpdate.map((u) => u.x);
    // Blank cells keep what's already stored.
    await query(
      `UPDATE erp_students s SET
         guardian = COALESCE(t.guardian, s.guardian), phone = COALESCE(t.phone, s.phone),
         fee_total = CASE WHEN t.fee_total > 0 THEN t.fee_total ELSE s.fee_total END,
         fee_paid = CASE WHEN t.fee_paid > 0 THEN t.fee_paid ELSE s.fee_paid END,
         transport_route = COALESCE(t.route, s.transport_route),
         admission_status = 'enrolled'
       FROM unnest($2::int[], $3::text[], $4::text[], $5::numeric[], $6::numeric[], $7::text[]) AS t(id, guardian, phone, fee_total, fee_paid, route)
       WHERE s.id = t.id AND s.owner_id = $1`,
      [owner, toUpdate.map((u) => u.id), col(r, "guardian"), col(r, "phone"), col(r, "fee_total"), col(r, "fee_paid"), col(r, "transport_route")]);
  }
  return { added: toInsert.length, updated: toUpdate.length };
}

async function matchStudents(owner: string, rows: Rows, skipped: Skipped, enrolledOnly: boolean) {
  const list = await query<{ id: number; name: string; grade: string; section: string | null }>(
    `SELECT id, name, grade, section FROM erp_students WHERE owner_id=$1 ${enrolledOnly ? "AND admission_status='enrolled'" : "AND admission_status <> 'withdrawn'"}`, [owner]);
  const exact = new Map<string, number>(), loose = new Map<string, number[]>();
  for (const s of list) {
    exact.set(studentKey(s.name, s.grade, s.section), s.id);
    const lk = key(s.name, s.grade);
    loose.set(lk, [...(loose.get(lk) ?? []), s.id]);
  }
  const matched: { id: number; x: Rows[number] }[] = [];
  for (const x of rows) {
    let id = exact.get(studentKey(x.r.name, x.r.grade, x.r.section));
    if (id === undefined && !x.r.section) {
      const c = loose.get(key(x.r.name as string, x.r.grade as string)) ?? [];
      if (c.length === 1) id = c[0];
      else if (c.length > 1) { skipped.push({ row: x.n, reason: `More than one ${x.r.name} in ${x.r.grade}; add the section` }); continue; }
    }
    if (id === undefined) skipped.push({ row: x.n, reason: `No ${enrolledOnly ? "enrolled " : ""}student “${x.r.name}” in ${x.r.grade}${x.r.section ? `-${x.r.section}` : ""}` });
    else matched.push({ id, x });
  }
  return matched;
}

async function fees(owner: string, rows: Rows, skipped: Skipped) {
  const m = await matchStudents(owner, rows, skipped, false);
  if (m.length) {
    await query(
      `UPDATE erp_students s SET
         fee_total = CASE WHEN t.fee_total > 0 THEN t.fee_total ELSE s.fee_total END,
         fee_paid = LEAST(t.fee_paid, GREATEST(CASE WHEN t.fee_total > 0 THEN t.fee_total ELSE s.fee_total END, t.fee_paid))
       FROM unnest($2::int[], $3::numeric[], $4::numeric[]) AS t(id, fee_total, fee_paid)
       WHERE s.id = t.id AND s.owner_id = $1`,
      [owner, m.map((x) => x.id), m.map((x) => x.x.r.fee_total), m.map((x) => x.x.r.fee_paid)]);
  }
  return { added: 0, updated: m.length };
}

async function attendance(owner: string, rows: Rows, skipped: Skipped) {
  const today = todayISO();
  const future = rows.filter((x) => (x.r.day as string) > today);
  for (const x of future) skipped.push({ row: x.n, reason: `Date ${x.r.day} is in the future` });
  const m = await matchStudents(owner, rows.filter((x) => (x.r.day as string) <= today), skipped, true);
  // Last mark wins if a student/day appears twice in the file.
  const uniq = new Map<string, { id: number; day: string; status: string }>();
  for (const x of m) uniq.set(`${x.id}|${x.x.r.day}`, { id: x.id, day: x.x.r.day as string, status: x.x.r.status as string });
  const v = [...uniq.values()];
  if (v.length) {
    await query(
      `INSERT INTO erp_attendance (student_id, day, status)
       SELECT t.id, t.day, t.status FROM unnest($1::int[], $2::date[], $3::text[]) AS t(id, day, status)
       ON CONFLICT (student_id, day) DO UPDATE SET status = EXCLUDED.status`,
      [v.map((x) => x.id), v.map((x) => x.day), v.map((x) => x.status)]);
  }
  return { added: v.length, updated: 0 };
}

async function staff(owner: string, rows: Rows) {
  const existing = await query<{ id: number; name: string; role: string }>(`SELECT id, name, role FROM erp_staff WHERE owner_id=$1`, [owner]);
  const byKey = new Map(existing.map((s) => [key(s.name, s.role), s.id]));
  const ins: Rows = [], upd: { id: number; x: Rows[number] }[] = [], seen = new Set<string>();
  for (const x of rows) {
    const k = key(x.r.name as string, x.r.role as string);
    if (seen.has(k)) continue;
    seen.add(k);
    const id = byKey.get(k);
    if (id === undefined) ins.push(x); else upd.push({ id, x });
  }
  if (ins.length) {
    await query(
      `INSERT INTO erp_staff (owner_id, name, role, department, salary, phone, joined_on)
       SELECT $1, t.name, t.role, t.department, t.salary, t.phone, COALESCE(t.joined, CURRENT_DATE)
       FROM unnest($2::text[], $3::text[], $4::text[], $5::numeric[], $6::text[], $7::date[]) AS t(name, role, department, salary, phone, joined)`,
      [owner, col(ins, "name"), col(ins, "role"), col(ins, "department"), col(ins, "salary"), col(ins, "phone"), col(ins, "joined_on")]);
  }
  if (upd.length) {
    const r = upd.map((u) => u.x);
    await query(
      `UPDATE erp_staff s SET department = COALESCE(t.department, s.department),
         salary = CASE WHEN t.salary > 0 THEN t.salary ELSE s.salary END,
         phone = COALESCE(t.phone, s.phone), joined_on = COALESCE(t.joined, s.joined_on)
       FROM unnest($2::int[], $3::text[], $4::numeric[], $5::text[], $6::date[]) AS t(id, department, salary, phone, joined)
       WHERE s.id = t.id AND s.owner_id = $1`,
      [owner, upd.map((u) => u.id), col(r, "department"), col(r, "salary"), col(r, "phone"), col(r, "joined_on")]);
  }
  return { added: ins.length, updated: upd.length };
}

async function routes(owner: string, rows: Rows) {
  const existing = await query<{ id: number; name: string }>(`SELECT id, name FROM erp_routes WHERE owner_id=$1`, [owner]);
  const byKey = new Map(existing.map((s) => [key(s.name), s.id]));
  const ins: Rows = [], upd: { id: number; x: Rows[number] }[] = [], seen = new Set<string>();
  for (const x of rows) {
    const k = key(x.r.name as string);
    if (seen.has(k)) continue;
    seen.add(k);
    const id = byKey.get(k);
    if (id === undefined) ins.push(x); else upd.push({ id, x });
  }
  if (ins.length) {
    await query(
      `INSERT INTO erp_routes (owner_id, name, vehicle, driver, stops)
       SELECT $1, t.name, t.vehicle, t.driver, t.stops FROM unnest($2::text[], $3::text[], $4::text[], $5::text[]) AS t(name, vehicle, driver, stops)`,
      [owner, col(ins, "name"), col(ins, "vehicle"), col(ins, "driver"), col(ins, "stops")]);
  }
  if (upd.length) {
    const r = upd.map((u) => u.x);
    await query(
      `UPDATE erp_routes s SET vehicle = COALESCE(t.vehicle, s.vehicle), driver = COALESCE(t.driver, s.driver), stops = COALESCE(t.stops, s.stops)
       FROM unnest($2::int[], $3::text[], $4::text[], $5::text[]) AS t(id, vehicle, driver, stops) WHERE s.id = t.id AND s.owner_id = $1`,
      [owner, upd.map((u) => u.id), col(r, "vehicle"), col(r, "driver"), col(r, "stops")]);
  }
  return { added: ins.length, updated: upd.length };
}
