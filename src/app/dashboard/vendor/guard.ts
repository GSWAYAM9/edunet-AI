import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

/** Vendor-only pages. */
export async function requireVendor() {
  const u = await requireUser();
  if (u.role !== "vendor") redirect("/dashboard/vendors");
  return u;
}
