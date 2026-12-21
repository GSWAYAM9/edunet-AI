import { NextResponse } from "next/server";
import { sendEmail } from "@better-auth/infra";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signed-in diagnostic: sends one verification-style email to *your own* address and reports the result. */
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const keySet = Boolean(process.env.BETTER_AUTH_API_KEY);
  const res = await sendEmail({
    template: "verify-email",
    to: session.user.email,
    variables: {
      verificationUrl: `${process.env.BETTER_AUTH_URL ?? ""}/dashboard`,
      userEmail: session.user.email,
      userName: session.user.name,
      appName: "Principals Connect AI",
      expirationMinutes: "1440",
    },
  });
  return NextResponse.json({ keySet, to: session.user.email, ...res });
}
