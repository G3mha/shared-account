"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { ProviderId } from "./providers.js";

/** The project's minimum, in Supabase's Auth settings */
export const MIN_PASSWORD_LENGTH = 8;

/** Also from there: how long an emailed code is */
export const CODE_LENGTH = 6;

/** How the person signs in, and changing it. Each action answers with why it failed, or null. */
export function useSignIn(supabase: SupabaseClient, redirectTo: string) {
  // From the server, not the session, so accounts and a pending email change
  // are current after connecting, disconnecting or confirming
  const [user, setUser] = useState<User | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase.auth.getUser();
    if (error) setLoadError(error.message);
    else setUser(data.user);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    /** Null until it loads */
    user,
    loadError,
    load,

    async changeEmail(email: string) {
      const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
      if (!error) await load();
      return error?.message ?? null;
    },

    /** `needsCode` when Supabase wants an emailed code first, which it does once a sign-in is over 24 hours old. */
    async changePassword(password: string, code?: string): Promise<{ error: string | null; needsCode?: boolean }> {
      const { error } = await supabase.auth.updateUser({ password, nonce: code });
      // Supabase's own words for a wrong code are "Nonce has expired or is invalid"
      if (error?.code === "reauthentication_not_valid") return { error: "That code is wrong or expired. Try again, or resend it." };
      if (error?.code !== "reauthentication_needed") return { error: error?.message ?? null };
      const { error: sendError } = await supabase.auth.reauthenticate();
      return { error: sendError?.message ?? null, needsCode: !sendError };
    },

    async resendCode() {
      const { error } = await supabase.auth.reauthenticate();
      return error?.message ?? null;
    },

    /** On success the browser leaves for the provider, which sends it back to redirectTo. */
    async connect(provider: ProviderId) {
      const { error } = await supabase.auth.linkIdentity({
        // supabase-js types don't list custom providers
        provider: provider as "google",
        options: { redirectTo },
      });
      return error?.message ?? null;
    },

    async disconnect(provider: ProviderId) {
      const identity = user?.identities?.find((one) => one.provider === provider);
      if (!identity) return null;
      const { error } = await supabase.auth.unlinkIdentity(identity);
      if (!error) await load();
      return error?.message ?? null;
    },
  };
}
