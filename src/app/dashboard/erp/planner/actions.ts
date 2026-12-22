"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function deletePlan(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM erp_plans WHERE id=$1 AND owner_id=$2`, [Number(fd.get("id")), u.id]);
  revalidatePath("/dashboard/erp/planner");
  redirect("/dashboard/erp/planner?ok=Plan+deleted");
}
