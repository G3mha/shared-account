import type { SupabaseClient } from "@supabase/supabase-js";

// The profile a login shows in Trophy Rooms and Shiny Radar, and the API that keeps it.
// The backend checks the same limits: src/lib/profile.ts in trophy-rooms-backend.

export const NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 300;
export const HANDLE_MAX_LENGTH = 64;

/** Display order */
export const SOCIAL_NETWORKS = [
  { network: "PSN", label: "PlayStation Network", placeholder: "PSN ID" },
  { network: "XBOX", label: "Xbox", placeholder: "Gamertag" },
  { network: "NINTENDO", label: "Nintendo", placeholder: "SW-1234-5678-9012" },
  { network: "STEAM", label: "Steam", placeholder: "Custom URL name" },
  { network: "RETROACHIEVEMENTS", label: "RetroAchievements", placeholder: "Username" },
  { network: "DISCORD", label: "Discord", placeholder: "Username" },
  { network: "TWITCH", label: "Twitch", placeholder: "Username" },
  { network: "YOUTUBE", label: "YouTube", placeholder: "@handle" },
  { network: "X", label: "X", placeholder: "@handle" },
  { network: "BLUESKY", label: "Bluesky", placeholder: "name.bsky.social" },
  { network: "INSTAGRAM", label: "Instagram", placeholder: "@handle" },
  { network: "TIKTOK", label: "TikTok", placeholder: "@handle" },
] as const;

export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]["network"];

export interface SharedProfile {
  name: string | null;
  bio: string | null;
  /** Signed, and good for an hour */
  avatarUrl: string | null;
  socialLinks: { network: SocialNetwork; handle: string }[];
}

/** What's left out stays as it is */
export interface ProfileChanges {
  name?: string;
  bio?: string;
  /** Where uploadPicture put the file; null removes the picture */
  avatarPath?: string | null;
  /** Replaces the whole set */
  socialLinks?: { network: SocialNetwork; handle: string }[];
}

/** Reads this person's profile, or saves `changes` and answers with the profile they make. */
export async function requestProfile(
  supabase: SupabaseClient,
  url: string,
  userId: string,
  changes?: ProfileChanges
): Promise<SharedProfile> {
  const { data } = await supabase.auth.getSession();
  // Another tab can have signed in as someone else
  if (data.session?.user.id !== userId) throw new Error("Your sign-in ended. Sign in again.");
  const response = await fetch(url, {
    method: changes ? "PATCH" : "GET",
    headers: { authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    ...(changes && { body: JSON.stringify(changes) }),
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (!response?.ok || !body) throw new Error(body?.message ?? "Couldn’t reach your profile. Try again in a moment.");
  return body;
}
