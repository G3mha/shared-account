import type { SupabaseClient, User } from "@supabase/supabase-js";

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PICTURE_SIZE = 512;

/** The picture Google, Discord, Steam or Xbox gave at sign-in. Nobody else sees it until it's copied into the profile. */
export function signInPicture(user: User | null): string | null {
  const url: unknown = user?.user_metadata.avatar_url ?? user?.user_metadata.picture;
  // Google hands over a 96px copy, and the size is part of its address
  return typeof url === "string" ? url.replace(/=s\d+-c$/, `=s${PICTURE_SIZE}-c`) : null;
}

export async function fetchPicture(url: string): Promise<Blob> {
  const response = await fetch(url).catch(() => null);
  if (!response?.ok) throw new Error("Couldn’t load your sign-in picture.");
  return response.blob();
}

// Center-crops to a square and scales down, so phone photos fit the
// bucket's 2 MB limit and every picture is the same size.
async function toSquare(file: Blob): Promise<Blob> {
  const unreadable = () => new Error("Couldn’t read that image.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw unreadable();
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const size = Math.min(side, PICTURE_SIZE);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(unreadable())), "image/webp", 0.85)
  );
}

/** Puts a picture in the person's own folder and answers its path. The profile shows it once that's saved as avatarPath. */
export async function uploadPicture(supabase: SupabaseClient, userId: string, file: Blob): Promise<string> {
  if (!PICTURE_TYPES.includes(file.type)) throw new Error("Use a JPEG, PNG or WebP image.");
  const blob = await toSquare(file);
  const path = `${userId}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp" });
  if (error) throw new Error(error.message);
  return path;
}
