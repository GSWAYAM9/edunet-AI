import { fmtLong, type AcademicPlan, type PlanParams } from "@/lib/academic-plan";

export type PlanDoc = { id: number; title: string; kind: string; params: PlanParams; plan: AcademicPlan; created_at: string; school: string; author: string };

export function planMeta(d: PlanDoc) {
  const p = d.params;
  return [
    ["Class", `${p.grade}${p.section ? ` – ${p.section}` : ""}`],
    ["Subject", p.subject],
    ["Board", p.board],
    p.kind === "scheme" ? ["Period", `${fmtLong(p.start)} – ${fmtLong(p.end)}`] : ["Topic", p.topic],
    ["Teaching time", p.kind === "scheme" ? `${p.periodsPerWeek} periods/week × ${p.periodMinutes} min` : `${p.lessonCount} × ${p.periodMinutes}-min lessons`],
    ...(p.textbook ? [["Textbook", p.textbook]] : []),
  ] as [string, string][];
}
