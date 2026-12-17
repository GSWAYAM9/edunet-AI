"use client";
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { dashClient } from "@better-auth/infra/client";
import type { auth } from "./auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>(), dashClient()],
});

export const { signIn, signUp, signOut, useSession } = authClient;
