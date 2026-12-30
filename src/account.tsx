"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PICTURE_TYPES, signInPicture } from "./picture.js";
import { BIO_MAX_LENGTH, HANDLE_MAX_LENGTH, NAME_MAX_LENGTH, SOCIAL_NETWORKS, type SharedProfile, type SocialNetwork } from "./profile.js";
import { PROVIDERS, type ProviderId } from "./providers.js";
import type { AccountIcon, AccountUI } from "./ui.js";
import { useSharedProfile } from "./use-shared-profile.js";
import { MIN_PASSWORD_LENGTH, useSignIn } from "./use-sign-in.js";

export interface SharedAccountProps {
  supabase: SupabaseClient;
  /** The backend's /shared-profile */
  apiUrl: string;
  /** Where email links and providers send the person back; Supabase must allow it */
  redirectTo: string;
  ui: AccountUI;
  /** Why connecting an account failed, from the address the provider sent the person back to */
  connectError?: string | null;
  /** Before the browser leaves for a provider */
  onConnect?: () => void;
  onProfileSaved?: (profile: SharedProfile) => void;
  /** What only this site has to say about a connected provider */
  connected?: (id: ProviderId) => { detail?: ReactNode; action?: ReactNode };
  /** AccountRows for accounts only this site links */
  children?: ReactNode;
}

const rowClass = "flex flex-wrap items-center gap-x-4 gap-y-3 py-4";
const listClass = "divide-y divide-border";
const noteClass = "text-[13px] leading-5 text-muted-foreground";

const Skeleton = ({ label }: { label: string }) => (
  <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-4 py-4 motion-reduce:animate-none">
    {[0, 1, 2].map((row) => (
      <div key={row} className="h-10 rounded-md bg-muted" />
    ))}
  </div>
);

function LoadFailed({ ui: { Alert, Button }, message, retry }: { ui: AccountUI; message: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 py-4">
      <Alert>{message}</Alert>
      <Button type="button" kind="secondary" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

/** One account in the Connected accounts list: its mark, name, details and buttons */
export function AccountRow({ logo, label, detail, children }: { logo: ReactNode; label: string; detail?: ReactNode; children: ReactNode }) {
  return (
    <li className={rowClass}>
      <span className="flex size-8 shrink-0 items-center justify-center">{logo}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-medium">{label}</span>
        {detail}
      </div>
      {children}
    </li>
  );
}

/** A label over its field, and an optional line under it */
function Labeled({ label, hint, children }: { label: string; hint?: string; children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  const hintId = hint && `${id}-hint`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <span id={hintId} className={noteClass}>
          {hint}
        </span>
      )}
    </div>
  );
}

/** `label` names the icon for screen readers, and in its tooltip */
function IconButton({ ui: { Button, icons }, icon, label, ...props }: { ui: AccountUI; icon: AccountIcon; label: string } & Omit<ComponentProps<AccountUI["Button"]>, "kind">) {
  const Icon = icons[icon];
  return (
    <Button type="button" kind="icon" aria-label={label} title={label} {...props}>
      <Icon />
    </Button>
  );
}

type SignIn = ReturnType<typeof useSignIn>;

function ProfileSection({ supabase, apiUrl, ui, onProfileSaved, connectError, signIn }: SharedAccountProps & { signIn: SignIn & { user: NonNullable<SignIn["user"]> } }) {
  const { Button, Input, Textarea, Alert } = ui;
  const form = useSharedProfile(supabase, apiUrl, signIn.user.id, onProfileSaved);
  const fileInput = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState<SocialNetwork | null>(null);
  const addId = useId();

  // Why connecting failed shows below the profile, as does what a link to #connected-accounts wants. Neither has its place
  // on the page until the profile has its full height.
  const settled = Boolean(form.profile || form.error);
  useEffect(() => {
    if (settled) document.getElementById(connectError ? "connected-accounts" : window.location.hash.slice(1))?.scrollIntoView();
  }, [settled]);

  if (!form.profile) {
    return form.error ? <LoadFailed ui={ui} message={form.error} retry={form.load} /> : <Skeleton label="Loading your profile" />;
  }

  const { avatarUrl } = form.profile;
  const fromSignIn = signInPicture(signIn.user);
  const busy = form.work !== null;
  const shown = SOCIAL_NETWORKS.filter(({ network }) => network in form.handles);
  const addable = SOCIAL_NETWORKS.filter(({ network }) => !(network in form.handles));

  return (
    <form
      className="flex flex-col gap-6 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      <p className="text-sm text-muted-foreground">
        Trophy Rooms and Shiny Radar share this profile. If you use Trophy Rooms, your trophy room shows all of it to anyone. If you
        turn on a public Shiny Radar profile, that shows the picture and bio.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        {avatarUrl ? (
          <img src={avatarUrl} alt="Your profile picture" className="size-16 shrink-0 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-full bg-muted text-xl font-medium text-muted-foreground">
            {[...(form.name.trim() || signIn.user.email || "?")][0]!.toUpperCase()}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          <Button type="button" kind="secondary" busy={form.work === "picture"} disabled={busy} onClick={() => fileInput.current?.click()}>
            {avatarUrl ? "Upload a new picture" : "Upload a picture"}
          </Button>
          {fromSignIn && (
            <Button type="button" kind="secondary" disabled={busy} onClick={() => form.copySignInPicture(fromSignIn)}>
              Use my sign-in picture
            </Button>
          )}
          {avatarUrl && (
            <Button type="button" kind="quiet" disabled={busy} onClick={form.removePicture}>
              Remove picture
            </Button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={PICTURE_TYPES.join(",")}
          aria-label="Profile picture file"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) form.uploadPicture(file);
          }}
        />
      </div>

      <Labeled label="Display name">
        {(id) => (
          <Input id={id} value={form.name} onChange={(e) => form.setName(e.target.value)} maxLength={NAME_MAX_LENGTH} autoComplete="nickname" disabled={busy} />
        )}
      </Labeled>
      <Labeled label="Bio" hint={`${form.bio.length} of ${BIO_MAX_LENGTH} characters`}>
        {(id, hintId) => (
          <Textarea id={id} value={form.bio} onChange={(e) => form.setBio(e.target.value)} maxLength={BIO_MAX_LENGTH} aria-describedby={hintId} disabled={busy} />
        )}
      </Labeled>

      <fieldset className="flex flex-col gap-4" disabled={busy}>
        <legend className="mb-3 text-sm font-medium">Where else to find you</legend>
        {shown.map(({ network, label, placeholder }) => (
          <Labeled key={network} label={label}>
            {(id) => (
              <div className="flex items-center gap-3">
                <Input
                  id={id}
                  value={form.handles[network] ?? ""}
                  onChange={(e) => form.setHandle(network, e.target.value)}
                  placeholder={placeholder}
                  maxLength={HANDLE_MAX_LENGTH}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  // Straight to the field that was just added
                  autoFocus={adding === network}
                />
                <IconButton ui={ui} icon="remove" label={`Remove ${label}`} onClick={() => form.removeHandle(network)} />
              </div>
            )}
          </Labeled>
        ))}
        {addable.length > 0 && (
          <div>
            <label htmlFor={addId} className="sr-only">
              Add a handle
            </label>
            <select
              id={addId}
              value=""
              onChange={(event) => {
                const network = event.target.value as SocialNetwork;
                setAdding(network);
                form.setHandle(network, "");
              }}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <option value="" disabled>
                Add a handle
              </option>
              {addable.map(({ network, label }) => (
                <option key={network} value={network}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </fieldset>

      {form.error && <Alert>{form.error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" kind="primary" busy={form.work === "saving"} disabled={busy || !form.dirty}>
          Save profile
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {form.dirty ? "" : form.status}
        </span>
      </div>
    </form>
  );
}

function SignInRows({ ui, signIn, user }: { ui: AccountUI; signIn: SignIn; user: NonNullable<SignIn["user"]> }) {
  const { Button, Input, Alert } = ui;
  const [editing, setEditing] = useState<"email" | "password" | "code" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const open = (next: typeof editing) => {
    setEditing(next);
    setEmail("");
    setPassword("");
    setConfirmation("");
    setCode("");
    setError(null);
    setStatus("");
  };
  const finish = (message: string) => {
    open(null);
    setStatus(message);
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setStatus("");
    await task();
    setBusy(false);
  };

  const saveEmail = () =>
    run(async () => {
      const failed = await signIn.changeEmail(email.trim());
      if (failed) setError(failed);
      else finish(user.email ? "Check both inboxes to confirm the change." : "Check your inbox to confirm it.");
    });
  const savePassword = () =>
    run(async () => {
      if (editing === "password" && password !== confirmation) return setError("Passwords don’t match.");
      const { error: failed, needsCode } = await signIn.changePassword(password, code || undefined);
      if (failed) setError(failed);
      else if (needsCode) setEditing("code");
      else finish("Password saved.");
    });
  const resend = () =>
    run(async () => {
      const failed = await signIn.resendCode();
      if (failed) setError(failed);
      else setStatus("New code sent.");
    });

  const submit = (task: () => void) => (event: FormEvent) => {
    event.preventDefault();
    task();
  };
  const formClass = "flex basis-full flex-col gap-4";
  const cancel = (
    <Button type="button" kind="quiet" disabled={busy} onClick={() => open(null)}>
      Cancel
    </Button>
  );

  return (
    <>
      <ul className={listClass}>
        <li className={rowClass}>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium">Email</span>
            <span className="text-sm break-all text-muted-foreground">{user.email || "None"}</span>
            {user.new_email && (
              <span className={`${noteClass} wrap-anywhere`}>
                {user.email
                  ? `Switching to ${user.new_email} once you open the links sent to both addresses`
                  : `Adding ${user.new_email} once you open the link we sent there`}
              </span>
            )}
          </div>
          {editing !== "email" && (
            <Button type="button" kind="secondary" aria-label={user.email ? "Change email" : undefined} onClick={() => open("email")}>
              {user.email ? "Change" : "Add email"}
            </Button>
          )}
          {editing === "email" && (
            <form className={formClass} onSubmit={submit(saveEmail)}>
              <Labeled
                label={user.email ? "New email" : "Email address"}
                hint={
                  user.email
                    ? "Nothing changes until you open the links we send to both addresses"
                    : "Nothing changes until you open the link we send to this address"
                }
              >
                {(id, hintId) => (
                  <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-describedby={hintId} autoFocus required disabled={busy} />
                )}
              </Labeled>
              {error && <Alert>{error}</Alert>}
              <div className="flex gap-2">
                <Button type="submit" kind="primary" busy={busy} disabled={busy || !email.trim()}>
                  Save email
                </Button>
                {cancel}
              </div>
            </form>
          )}
        </li>

        {user.email && (
          <li className={rowClass}>
            <span className="min-w-0 flex-1 text-sm font-medium">Password</span>
            {editing !== "password" && editing !== "code" && (
              <Button type="button" kind="secondary" aria-label="Change password" onClick={() => open("password")}>
                Change
              </Button>
            )}
            {editing === "password" && (
              <form className={formClass} onSubmit={submit(savePassword)}>
                <Labeled label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters`}>
                  {(id, hintId) => (
                    <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} aria-describedby={hintId} autoFocus required disabled={busy} />
                  )}
                </Labeled>
                <Labeled label="Confirm new password">
                  {(id) => (
                    <Input id={id} type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required disabled={busy} />
                  )}
                </Labeled>
                {error && <Alert>{error}</Alert>}
                <div className="flex gap-2">
                  <Button type="submit" kind="primary" busy={busy} disabled={busy || !password || !confirmation}>
                    Save password
                  </Button>
                  {cancel}
                </div>
              </form>
            )}
            {editing === "code" && (
              <form className={formClass} onSubmit={submit(savePassword)}>
                <Labeled label="Code" hint={`We emailed a 6-digit code to ${user.email} to confirm it’s you`}>
                  {(id, hintId) => (
                    <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} aria-describedby={hintId} autoFocus required disabled={busy} />
                  )}
                </Labeled>
                {error && <Alert>{error}</Alert>}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" kind="primary" busy={busy} disabled={busy || code.length < 6}>
                    Save password
                  </Button>
                  <Button type="button" kind="quiet" disabled={busy} onClick={resend}>
                    Resend code
                  </Button>
                  {cancel}
                </div>
              </form>
            )}
          </li>
        )}
      </ul>
      <p role="status" className="text-sm text-muted-foreground">
        {status}
      </p>
    </>
  );
}

function ConnectedRows({ ui, signIn, user, connectError, onConnect, connected, children }: SharedAccountProps & { signIn: SignIn; user: NonNullable<SignIn["user"]> }) {
  const { Button, Alert } = ui;
  const [busy, setBusy] = useState<ProviderId | null>(null);
  const [error, setError] = useState(connectError ?? null);
  const [status, setStatus] = useState("");
  const identities = user.identities ?? [];
  // Supabase refuses to remove the last way to sign in
  const onlySignIn = identities.length < 2;

  const run = async (id: ProviderId, task: () => Promise<string | null>, done: string) => {
    setBusy(id);
    setError(null);
    setStatus("");
    const failed = await task();
    setBusy(null);
    if (failed) setError(failed);
    else setStatus(done);
  };

  return (
    <>
      <ul className={listClass}>
        {PROVIDERS.map(({ id, label, Logo, color }) => {
          const identity = identities.find((one) => one.provider === id);
          // Steam shares no email, so its row shows the Steam name instead
          const known = identity?.identity_data;
          const who: unknown = known?.email ?? known?.preferred_username ?? known?.name;
          const extra = identity && connected?.(id);
          const reasonId = `${id}-only`;
          return (
            <AccountRow
              key={id}
              logo={<Logo className={`size-5 ${color}`} />}
              label={label}
              detail={
                <>
                  {typeof who === "string" && <span className="text-sm break-all text-muted-foreground">{who}</span>}
                  {extra?.detail}
                </>
              }
            >
              {extra?.action}
              {identity ? (
                <Button
                  type="button"
                  kind="secondary"
                  busy={busy === id}
                  disabled={onlySignIn || busy !== null}
                  aria-label={`Disconnect ${label}`}
                  aria-describedby={onlySignIn ? reasonId : undefined}
                  onClick={() => run(id, () => signIn.disconnect(id), `${label} disconnected.`)}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  type="button"
                  kind="secondary"
                  busy={busy === id}
                  disabled={busy !== null}
                  aria-label={`Connect ${label}`}
                  onClick={() => {
                    onConnect?.();
                    run(id, () => signIn.connect(id), "");
                  }}
                >
                  Connect
                </Button>
              )}
              {identity && onlySignIn && (
                <p id={reasonId} className={`basis-full ${noteClass}`}>
                  Add another way to sign in first
                </p>
              )}
            </AccountRow>
          );
        })}
        {children}
      </ul>
      {error && <Alert>{error}</Alert>}
      <p role="status" className="text-sm text-muted-foreground">
        {status}
      </p>
    </>
  );
}

/** The account Trophy Rooms and Shiny Radar share: the profile, how the person signs in, and connected accounts. */
export function SharedAccount(props: SharedAccountProps) {
  const { supabase, redirectTo, ui } = props;
  const { Heading } = ui;
  const signIn = useSignIn(supabase, redirectTo);
  const { user } = signIn;

  if (!user) {
    return signIn.loadError ? (
      <LoadFailed ui={ui} message={`Couldn’t load your account (${signIn.loadError}).`} retry={signIn.load} />
    ) : (
      <Skeleton label="Loading your account" />
    );
  }
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="shared-profile-heading">
        <Heading id="shared-profile-heading">Profile</Heading>
        <ProfileSection {...props} signIn={{ ...signIn, user }} />
      </section>
      <section aria-labelledby="sign-in-heading">
        <Heading id="sign-in-heading">Sign-in</Heading>
        <SignInRows ui={ui} signIn={signIn} user={user} />
      </section>
      <section id="connected-accounts" aria-labelledby="connected-heading" className="scroll-mt-20">
        <Heading id="connected-heading">Connected accounts</Heading>
        <ConnectedRows {...props} signIn={signIn} user={user} />
      </section>
    </div>
  );
}
