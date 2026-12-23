"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { moderate } from "@/lib/moderation";

const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max) || null;
const yr = (fd: FormData, k: string) => { const n = Number(fd.get(k)); return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : null; };
const done = (msg: string) => { revalidatePath("/dashboard/profile"); redirect(`/dashboard/profile?ok=${encodeURIComponent(msg)}`); };

export async function saveAbout(fd: FormData) {
  const u = await requireUser();
  const bio = String(fd.get("bio") ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 1500);
  if (bio) {
    const v = await moderate(bio, "profile about", u.id);
    if (v.status === "blocked") redirect(`/dashboard/profile?error=${encodeURIComponent(`This description can't be saved: ${v.reason}`)}`);
  }
  await query(`UPDATE "user" SET bio=$2, "updatedAt"=now() WHERE id=$1`, [u.id, bio || null]);
  done("Description saved");
}

export async function saveExperience(fd: FormData) {
  const u = await requireUser();
  const school = s(fd, "school", 140), role = s(fd, "role", 100);
  if (!school || !role) redirect(`/dashboard/profile?error=${encodeURIComponent("School and role are required.")}`);
  const current = fd.get("current") === "on";
  const start = yr(fd, "start_year"), end = current ? null : yr(fd, "end_year");
  if (start && end && end < start) redirect(`/dashboard/profile?error=${encodeURIComponent("The end year is before the start year.")}`);
  const vals = [school, role, s(fd, "location", 100), start, end, current, s(fd, "description", 600)];
  const id = Number(fd.get("id")) || 0;
  if (id) await query(`UPDATE profile_experience SET school=$3, role=$4, location=$5, start_year=$6, end_year=$7, current=$8, description=$9 WHERE id=$1 AND user_id=$2`, [id, u.id, ...vals]);
  else {
    const n = await query<{ n: number }>(`SELECT count(*)::int AS n FROM profile_experience WHERE user_id=$1`, [u.id]);
    if (n[0].n >= 30) redirect(`/dashboard/profile?error=${encodeURIComponent("You can add up to 30 positions.")}`);
    await query(`INSERT INTO profile_experience (user_id, school, role, location, start_year, end_year, current, description) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [u.id, ...vals]);
  }
  done(id ? "Experience updated" : "Experience added");
}

export async function deleteExperience(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM profile_experience WHERE id=$1 AND user_id=$2`, [Number(fd.get("id")) || 0, u.id]);
  done("Experience removed");
}

export async function saveEducation(fd: FormData) {
  const u = await requireUser();
  const institution = s(fd, "institution", 160);
  if (!institution) redirect(`/dashboard/profile?error=${encodeURIComponent("Institution is required.")}`);
  const start = yr(fd, "start_year"), end = yr(fd, "end_year");
  if (start && end && end < start) redirect(`/dashboard/profile?error=${encodeURIComponent("The end year is before the start year.")}`);
  const vals = [institution, s(fd, "degree", 100), s(fd, "field", 100), start, end];
  const id = Number(fd.get("id")) || 0;
  if (id) await query(`UPDATE profile_education SET institution=$3, degree=$4, field=$5, start_year=$6, end_year=$7 WHERE id=$1 AND user_id=$2`, [id, u.id, ...vals]);
  else {
    const n = await query<{ n: number }>(`SELECT count(*)::int AS n FROM profile_education WHERE user_id=$1`, [u.id]);
    if (n[0].n >= 15) redirect(`/dashboard/profile?error=${encodeURIComponent("You can add up to 15 education entries.")}`);
    await query(`INSERT INTO profile_education (user_id, institution, degree, field, start_year, end_year) VALUES ($1,$2,$3,$4,$5,$6)`, [u.id, ...vals]);
  }
  done(id ? "Education updated" : "Education added");
}

export async function deleteEducation(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM profile_education WHERE id=$1 AND user_id=$2`, [Number(fd.get("id")) || 0, u.id]);
  done("Education removed");
}
