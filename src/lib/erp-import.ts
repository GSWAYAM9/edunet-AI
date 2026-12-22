/**
 * School ERP bulk import: column definitions, header matching and row validation.
 * Shared by the browser (preview) and the server action (the server re-validates every row).
 */

export type ImportKind = "students" | "admissions" | "fees" | "attendance" | "staff" | "routes";

type ColType = "text" | "grade" | "number" | "date" | "status" | "phone";
export type Col = { key: string; header: string; required?: boolean; type?: ColType; max?: number; synonyms: string[]; example: string };

const STUDENT_COLS: Col[] = [
  { key: "name", header: "Student Name", required: true, max: 120, synonyms: ["name", "student", "studentname", "fullname", "nameofstudent", "pupilname"], example: "Aarav Sharma" },
  { key: "grade", header: "Grade", required: true, type: "grade", synonyms: ["grade", "class", "std", "standard", "classgrade", "level"], example: "Class 5" },
  { key: "section", header: "Section", max: 10, synonyms: ["section", "sec", "division", "div"], example: "A" },
  { key: "guardian", header: "Parent / Guardian", max: 120, synonyms: ["parent", "guardian", "parentguardian", "fathername", "mothername", "parentname", "guardianname", "father", "mother"], example: "Rohit Sharma" },
  { key: "phone", header: "Phone", type: "phone", max: 30, synonyms: ["phone", "mobile", "contact", "phoneno", "mobileno", "contactno", "phonenumber", "mobilenumber", "parentphone", "parentmobile"], example: "9876543210" },
  { key: "fee_total", header: "Annual Fee", type: "number", synonyms: ["annualfee", "fee", "fees", "totalfee", "feetotal", "yearlyfee", "tuitionfee"], example: "85000" },
  { key: "fee_paid", header: "Fee Paid", type: "number", synonyms: ["feepaid", "paid", "amountpaid", "feespaid", "paidamount"], example: "40000" },
  { key: "transport_route", header: "Transport Route", max: 80, synonyms: ["transport", "transportroute", "route", "busroute", "bus", "busno"], example: "Route 1" },
];

export const IMPORTS: Record<ImportKind, { title: string; cols: Col[]; note: string; unit: string }> = {
  students: { title: "students", unit: "student", cols: STUDENT_COLS,
    note: "Students already on your list (same name, grade and section) are updated instead of duplicated." },
  admissions: { title: "admission applications", unit: "application", cols: STUDENT_COLS,
    note: "Rows are added as applications you can enrol later. Anyone already on your lists is skipped." },
  fees: { title: "fee records", unit: "fee record",
    cols: [
      STUDENT_COLS[0], STUDENT_COLS[1], STUDENT_COLS[2],
      { key: "fee_total", header: "Annual Fee", type: "number", synonyms: ["annualfee", "fee", "totalfee", "feetotal", "yearlyfee"], example: "85000" },
      { key: "fee_paid", header: "Total Paid To Date", required: true, type: "number", synonyms: ["totalpaidtodate", "paidtodate", "totalpaid", "feepaid", "paid", "amountpaid", "feespaid"], example: "60000" },
    ],
    note: "Matched to existing students by name, grade and section. “Total Paid To Date” replaces the amount paid, so re-uploading the same file is safe." },
  attendance: { title: "attendance records", unit: "attendance mark",
    cols: [
      { key: "day", header: "Date", required: true, type: "date", synonyms: ["date", "day", "attendancedate"], example: "2026-12-22" },
      STUDENT_COLS[0], STUDENT_COLS[1], STUDENT_COLS[2],
      { key: "status", header: "Status", required: true, type: "status", synonyms: ["status", "attendance", "present", "mark", "pal"], example: "Present" },
    ],
    note: "Status can be Present, Absent, Late (or P, A, L). Matched to enrolled students; existing marks for that day are overwritten." },
  staff: { title: "staff members", unit: "staff member",
    cols: [
      { key: "name", header: "Name", required: true, max: 120, synonyms: ["name", "staffname", "employeename", "fullname", "teachername", "employee"], example: "Meera Iyer" },
      { key: "role", header: "Role", required: true, max: 60, synonyms: ["role", "designation", "position", "post", "jobtitle", "title"], example: "PGT Mathematics" },
      { key: "department", header: "Department", max: 60, synonyms: ["department", "dept", "subject", "wing"], example: "Senior Secondary" },
      { key: "salary", header: "Monthly Salary", type: "number", synonyms: ["salary", "monthlysalary", "pay", "ctc", "grosssalary"], example: "65000" },
      { key: "phone", header: "Phone", type: "phone", max: 30, synonyms: ["phone", "mobile", "contact", "phoneno", "mobileno", "contactno"], example: "9123456780" },
      { key: "joined_on", header: "Joined On", type: "date", synonyms: ["joinedon", "joiningdate", "dateofjoining", "doj", "joined", "startdate"], example: "2024-04-01" },
    ],
    note: "Staff already on your list (same name and role) are updated instead of duplicated." },
  routes: { title: "bus routes", unit: "route",
    cols: [
      { key: "name", header: "Route Name", required: true, max: 80, synonyms: ["routename", "route", "name", "routeno", "busroute"], example: "Route 1" },
      { key: "vehicle", header: "Vehicle", max: 60, synonyms: ["vehicle", "vehicleno", "busno", "bus", "registration", "vehiclenumber"], example: "DL 1PC 4521" },
      { key: "driver", header: "Driver", max: 80, synonyms: ["driver", "drivername", "driverphone"], example: "Suresh Kumar · 9812345670" },
      { key: "stops", header: "Stops", max: 500, synonyms: ["stops", "stop", "pickuppoints", "areas", "path"], example: "Sector 12, Market Road, School" },
    ],
    note: "Routes with the same name are updated. Import routes before students so transport assignments line up." },
};

export const MAX_IMPORT_ROWS = 5000;
export const IMPORT_CHUNK = 500;

export const normHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Maps each sheet column index to a field key, using header names and common synonyms. */
export function mapHeaders(kind: ImportKind, headers: string[]) {
  const cols = IMPORTS[kind].cols;
  const map: Record<number, string> = {};
  const used = new Set<string>();
  // exact header / synonym matches first, then "contains" matches
  for (const pass of [0, 1]) {
    headers.forEach((h, i) => {
      if (map[i] !== undefined) return;
      const n = normHeader(h);
      if (!n) return;
      const col = cols.find((c) => !used.has(c.key) && (pass === 0
        ? normHeader(c.header) === n || c.synonyms.includes(n)
        : c.synonyms.some((s) => s.length >= 4 && n.includes(s))));
      if (col) { map[i] = col.key; used.add(col.key); }
    });
  }
  const missing = cols.filter((c) => c.required && !used.has(c.key)).map((c) => c.header);
  const ignored = headers.filter((h, i) => h.trim() && map[i] === undefined);
  return { map, missing, ignored };
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

export function normGrade(v: string): string {
  const t = v.trim();
  const low = t.toLowerCase().replace(/\./g, "");
  if (/^(nur|nursery)$/.test(low)) return "Nursery";
  if (/^l\s*kg$|^lower\s*kg$|^jr\s*kg$/.test(low)) return "LKG";
  if (/^u\s*kg$|^upper\s*kg$|^sr\s*kg$/.test(low)) return "UKG";
  const m = low.replace(/^(class|grade|std|standard|year|gr)\s*[-:]?\s*/, "").replace(/(st|nd|rd|th)$/, "").trim();
  const num = /^\d{1,2}$/.test(m) ? Number(m) : ROMAN[m];
  if (num && num >= 1 && num <= 12) return `Class ${num}`;
  return t.slice(0, 20);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

/** Accepts 2026-12-22, 22/12/2026, 22-12-2026, 22.12.26, 22 Dec 2026, Dec 22 2026, and Excel serial numbers. Day-first for slashes. */
export function normDate(v: string): string | null {
  const t = v.trim();
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return iso(y, +m[2], +m[1]) ?? (+m[2] > 12 ? iso(y, +m[1], +m[2]) : null); }
  if ((m = t.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s,-]+(\d{4})$/i))) { const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1; return mo ? iso(+m[3], mo, +m[1]) : null; }
  if ((m = t.match(/^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})$/i))) { const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; return mo ? iso(+m[3], mo, +m[2]) : null; }
  if (/^\d{5}(\.\d+)?$/.test(t)) { // Excel serial date
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400000);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  return null;
}

export function normNumber(v: string): number | null {
  const t = v.replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n < 1e10 ? Math.round(n * 100) / 100 : null;
}

export function normStatus(v: string): "present" | "absent" | "late" | null {
  const t = v.trim().toLowerCase();
  if (["p", "present", "1", "yes", "y", "✓"].includes(t)) return "present";
  if (["a", "absent", "0", "no", "n", "ab"].includes(t)) return "absent";
  if (["l", "late", "lt"].includes(t)) return "late";
  return null;
}

export type CleanRow = Record<string, string | number | null>;

/** Validates and normalises one row of raw cell text keyed by field. */
export function cleanRow(kind: ImportKind, raw: Record<string, string>): { row?: CleanRow; error?: string } {
  const out: CleanRow = {};
  for (const c of IMPORTS[kind].cols) {
    const v = (raw[c.key] ?? "").toString().trim();
    if (!v) {
      if (c.required) return { error: `${c.header} is missing` };
      out[c.key] = c.type === "number" ? 0 : null;
      continue;
    }
    switch (c.type) {
      case "grade": out[c.key] = normGrade(v); break;
      case "number": { const n = normNumber(v); if (n === null) return { error: `${c.header} “${v}” is not a number` }; out[c.key] = n; break; }
      case "date": { const d = normDate(v); if (!d) return { error: `${c.header} “${v}” is not a date (use 2026-12-22 or 22/12/2026)` }; out[c.key] = d; break; }
      case "status": { const st = normStatus(v); if (!st) return { error: `Status “${v}” should be Present, Absent or Late` }; out[c.key] = st; break; }
      case "phone": out[c.key] = v.replace(/\.0$/, "").slice(0, c.max ?? 30); break;
      default: out[c.key] = v.replace(/\s+/g, " ").slice(0, c.max ?? 200);
    }
  }
  return { row: out };
}

/** Cell value from a spreadsheet library → plain text. Dates become YYYY-MM-DD. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return isNaN(+v) ? "" : `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}-${String(v.getUTCDate()).padStart(2, "0")}`;
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  return String(v).trim();
}
