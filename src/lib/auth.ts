import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { dash } from "@better-auth/infra";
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
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : {},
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
