import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { dash, sendEmail } from "@better-auth/infra";

/** sendEmail reports failure in its result instead of throwing; turn that into an error we can see. */
async function deliver(options: Parameters<typeof sendEmail>[0]) {
  const res = await sendEmail(options);
  if (!res.success) {
    console.error(`Email "${options.template}" to ${options.to} failed:`, res.error);
    throw new Error(`Email could not be sent: ${res.error ?? "unknown error"}`);
  }
  return res;
}
import { pool } from "./db";

const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const auth = betterAuth({
  appName: "Principals Connect AI",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: pool,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
    // Reset emails are sent through the Better Auth dashboard (needs BETTER_AUTH_API_KEY).
    sendResetPassword: async ({ user, url }) => {
      await deliver({
        template: "reset-password",
        to: user.email,
        variables: {
          resetLink: url,
          userEmail: user.email,
          userName: user.name,
          appName: "Principals Connect AI",
          expirationMinutes: "60",
        },
      });
    },
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : {},
  // Password sign-ups verify their email (sent through the Better Auth dashboard).
  // A verified email is also what lets Google sign-in attach to an existing account safely.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24, // 24 hours
    sendVerificationEmail: async ({ user, url }) => {
      // Never block sign-up if the email service is unavailable; the user can resend from the dashboard.
      await deliver({
        template: "verify-email",
        to: user.email,
        variables: {
          verificationUrl: url,
          userEmail: user.email,
          userName: user.name,
          appName: "Principals Connect AI",
          expirationMinutes: String(60 * 24),
        },
      }).catch((e) => console.error("Verification email failed", (e as Error).message));
    },
  },
  account: {
    // Let someone who signed up with email+password also sign in with Google (same verified email).
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },
  advanced: {
    // Vercel puts the visitor's real IP in these headers (used for rate limiting and dashboard locations).
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"] },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "principal", input: true },
      phone: { type: "string", required: false, input: true },
      country: { type: "string", required: false, input: true },
      city: { type: "string", required: false, input: true },
      designation: { type: "string", required: false, input: true },
      organization: { type: "string", required: false, input: true },
      board: { type: "string", required: false, input: true },
      schoolType: { type: "string", required: false, input: true },
      experienceYears: { type: "number", required: false, input: true },
      studentStrength: { type: "number", required: false, input: true },
      vendorCategory: { type: "string", required: false, input: true },
      website: { type: "string", required: false, input: true },
      bio: { type: "string", required: false, input: true },
      interests: { type: "string", required: false, input: true },
      onboarded: { type: "boolean", required: false, defaultValue: false, input: true },
    },
  },
  // dash() connects the Better Auth dashboard; it only activates when BETTER_AUTH_API_KEY is set.
  plugins: [...(process.env.BETTER_AUTH_API_KEY ? [dash()] : []), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export const isGoogleEnabled = googleEnabled;
