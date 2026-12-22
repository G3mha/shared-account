"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { AccountUI } from "./ui.js";

const keyFor = (userId: string) => `shared-account-notice:${userId}`;

/** Says once, on each browser, that the two apps share one account. `links` is the site's way to its account and privacy pages. */
export function SharedAccountNotice({ userId, ui: { Button }, links }: { userId: string; ui: AccountUI; links: ReactNode }) {
  // Read after mounting: a server render has no localStorage
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setOpen(localStorage.getItem(keyFor(userId)) === null);
    } catch {
      setOpen(false); // Storage is blocked, so it would come back on every page
    }
  }, [userId]);

  if (!open) return null;
  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(keyFor(userId), "seen");
    } catch {
      // It shows again next time
    }
  };
  return (
    <section aria-label="Your account is shared" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-border p-4 text-sm">
      <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-1">
        <p className="font-medium">Trophy Rooms and Shiny Radar share one account</p>
        <p className="text-muted-foreground">
          Your name, picture, bio, handles and ways to sign in are the same in both, and a change in one shows in the other. A public
          Shiny Radar profile shows your picture and bio, never your display name.
        </p>
        <p className="flex flex-wrap gap-x-4">{links}</p>
      </div>
      <Button type="button" kind="secondary" onClick={dismiss}>
        Got it
      </Button>
    </section>
  );
}
