"use client";
import { useState } from "react";
import { Brain } from "lucide-react";
import { ChatPanel } from "@/components/ChatPanel";
import { PageHeader } from "@/components/ui";

const CURRICULA = ["CBSE / NCERT", "ICSE / ISC", "State Board", "IB (MYP / DP)", "Cambridge IGCSE / A-Level", "NEET", "IIT-JEE (Main & Advanced)"];
const GRADES = ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12", "Dropper / Repeater"];
const SUBJECTS = ["Mathematics", "Physics", "Chemistry", "Biology", "Science", "English", "Social Science", "Computer Science"];

export function AITeacher({ myTuty = false }: { myTuty?: boolean }) {
  const [ctx, setCtx] = useState({ curriculum: "CBSE / NCERT", grade: "Class 10", subject: "Mathematics" });
  const key = `${ctx.curriculum}|${ctx.grade}|${ctx.subject}`;
  const suggestions = [
    `Explain the most important ${ctx.subject} chapter for ${ctx.grade} step by step`,
    `Give me 5 exam-level ${ctx.subject} practice questions with answers`,
    `Make a one-page revision sheet for a ${ctx.grade} ${ctx.subject} topic`,
    ctx.curriculum.includes("NEET") || ctx.curriculum.includes("JEE")
      ? `What are the highest-weightage ${ctx.subject} topics for ${ctx.curriculum}?`
      : `Create a 40-minute lesson plan for ${ctx.grade} ${ctx.subject}`,
  ];

  return (
    <>
      <PageHeader icon={Brain} accent="bg-rose-500" title={myTuty ? "MyTuty" : "AI Teacher"}
        subtitle={myTuty
          ? "Your AI teaching companion: lesson plans, worksheets, question papers and clear explanations for NCERT, international curricula, NEET and IIT-JEE."
          : "An expert tutor for NCERT, international curricula, NEET and IIT-JEE. Pick the context, then ask anything."} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {([["curriculum", CURRICULA], ["grade", GRADES], ["subject", SUBJECTS]] as const).map(([k, opts]) => (
          <div key={k}>
            <label className="label">{k}</label>
            <select className="input" value={ctx[k]} onChange={(e) => setCtx({ ...ctx, [k]: e.target.value })}>
              {opts.map((o) => <option key={o}>{o}</option>)}
            </select>
          </div>
        ))}
      </div>
      <ChatPanel key={key} channel="teacher" context={ctx} suggestions={suggestions}
        placeholder={`Ask a ${ctx.subject} question…`} emptyTitle={`${ctx.subject} · ${ctx.grade} · ${ctx.curriculum}`} />
    </>
  );
}
