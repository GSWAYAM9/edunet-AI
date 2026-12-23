import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { AITeacher } from "./AITeacher";

export async function generateMetadata() {
  return { title: "MyTuty – EduConnect" };
}

export default async function AITeacherPage() {
  const u = await requireUser();
  // MyTuty (the AI Teacher) is a teacher feature; principals, schools and vendors don't have it.
  if (u.role !== "teacher") redirect("/dashboard");
  return <AITeacher myTuty />;
}
