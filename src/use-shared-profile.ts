"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchPicture, uploadPicture } from "./picture.js";
import { requestProfile, SOCIAL_NETWORKS, type ProfileChanges, type SharedProfile, type SocialNetwork } from "./profile.js";

type Handles = Partial<Record<SocialNetwork, string>>;
type Work = "saving" | "picture" | null;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again in a moment.");

const handlesOf = (profile: SharedProfile): Handles =>
  Object.fromEntries(profile.socialLinks.map((link) => [link.network, link.handle]));

const linksOf = (handles: Handles) =>
  SOCIAL_NETWORKS.flatMap(({ network }) => {
    const handle = handles[network]?.trim();
    return handle ? [{ network, handle }] : [];
  });

/**
 * The signed-in person's profile, the fields that edit it, and saving. A
 * picture saves at once; everything else waits for `save`, which sends only
 * what changed, so a tab left open can't undo an edit made in the other app.
 */
export function useSharedProfile(
  supabase: SupabaseClient,
  apiUrl: string,
  userId: string,
  onSaved?: (profile: SharedProfile) => void
) {
  const [profile, setProfile] = useState<SharedProfile | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  // A network is on the form while it has a key here, even an empty one
  const [handles, setHandles] = useState<Handles>({});
  const [work, setWork] = useState<Work>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const request = useCallback(
    async (changes?: ProfileChanges) => {
      const { data } = await supabase.auth.getSession();
      // Another tab can have signed in as someone else
      if (data.session?.user.id !== userId) throw new Error("Your sign-in ended. Sign in again.");
      return requestProfile(apiUrl, data.session.access_token, changes);
    },
    [supabase, apiUrl, userId]
  );

  const fill = (loaded: SharedProfile) => {
    setProfile(loaded);
    setName(loaded.name ?? "");
    setBio(loaded.bio ?? "");
    setHandles(handlesOf(loaded));
  };

  const load = useCallback(() => {
    setError(null);
    return request().then(fill, (err) => setError(messageOf(err)));
  }, [request]);

  useEffect(() => {
    load();
  }, [load]);

  const changes: ProfileChanges = {};
  if (profile) {
    if (name.trim() !== (profile.name ?? "")) changes.name = name;
    if (bio.trim() !== (profile.bio ?? "")) changes.bio = bio;
    const links = linksOf(handles);
    if (JSON.stringify(links) !== JSON.stringify(linksOf(handlesOf(profile)))) changes.socialLinks = links;
  }

  const run = async (kind: Work, task: () => Promise<SharedProfile>, done: string, after: (saved: SharedProfile) => void) => {
    setWork(kind);
    setError(null);
    setStatus("");
    try {
      const saved = await task();
      after(saved);
      setStatus(done);
      onSaved?.(saved);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setWork(null);
    }
  };

  // Only the picture: what's typed and not saved yet stays
  const showPicture = (saved: SharedProfile) => setProfile((all) => all && { ...all, avatarUrl: saved.avatarUrl });
  const setPicture = (load: () => Promise<Blob>) =>
    run(
      "picture",
      async () => request({ avatarPath: await uploadPicture(supabase, userId, await load()) }),
      "Picture saved.",
      showPicture
    );

  return {
    /** Null until it loads */
    profile,
    load,
    name,
    setName,
    bio,
    setBio,
    handles,
    setHandle: (network: SocialNetwork, handle: string) => setHandles((all) => ({ ...all, [network]: handle })),
    removeHandle: (network: SocialNetwork) => setHandles(({ [network]: _removed, ...rest }) => rest),
    dirty: Object.keys(changes).length > 0,
    work,
    error,
    status,
    save: () => run("saving", () => request(changes), "Profile saved.", fill),
    uploadPicture: (file: Blob) => setPicture(async () => file),
    copySignInPicture: (url: string) => setPicture(() => fetchPicture(url)),
    removePicture: () => run("picture", () => request({ avatarPath: null }), "Picture removed.", showPicture),
  };
}
