import { requireUser } from "@/lib/session";
import { AITeacher } from "./AITeacher";

export async function generateMetadata() {
  return { title: "MyTuty / AI Teacher – Principals Connect AI" };
}

export default async function AITeacherPage() {
  const u = await requireUser();
  return <AITeacher myTuty={u.role === "teacher"} />;
}
