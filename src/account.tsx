"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PICTURE_TYPES, signInPicture } from "./picture.js";
import { BIO_MAX_LENGTH, HANDLE_MAX_LENGTH, NAME_MAX_LENGTH, SOCIAL_NETWORKS, type SharedProfile, type SocialNetwork } from "./profile.js";
import { PROVIDERS, type ProviderId } from "./providers.js";
import type { AccountIcon, AccountUI } from "./ui.js";
import { useSharedProfile } from "./use-shared-profile.js";
import { CODE_LENGTH, MIN_PASSWORD_LENGTH, useSignIn } from "./use-sign-in.js";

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

/** One row of an account list: its mark, name, details and buttons */
export function AccountRow({ logo, label, detail, children }: { logo: ReactNode; label: string; detail?: ReactNode; children: ReactNode }) {
  return (
    <li className={rowClass}>
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center">
        {logo}
      </span>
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

/** One call at a time: `busy` while it runs, then why it failed */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setError(await task());
    setBusy(false);
  };
  return { busy, error, run };
}

/** A dialog with one thing to do: what it needs to know, why it failed, then the button. Whoever renders it closes it. */
function ActionDialog({
  ui: { Dialog, Button, Alert },
  title,
  action,
  kind = "primary",
  ready = true,
  task: { busy, error },
  aside,
  onAction,
  onClose,
  children,
}: {
  ui: AccountUI;
  title: string;
  action: string;
  kind?: "primary" | "destructive";
  ready?: boolean;
  task: ReturnType<typeof useTask>;
  aside?: ReactNode;
  onAction: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  // A field that takes the focus as it appears hides from the dialog what had it before, so give it back here
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      setTimeout(() => isOpen.current || opener?.focus());
    };
  }, [opener]);

  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onAction();
        }}
      >
        {children}
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-wrap items-center gap-2">
          {aside}
          <span className="ml-auto">
            <Button type="submit" kind={kind} busy={busy} disabled={busy || !ready}>
              {action}
            </Button>
          </span>
        </div>
      </form>
    </Dialog>
  );
}

/** What the X at the end of a row opens: an X can't say what it's about to undo. `onConfirm` answers with why it failed, or null. */
export function RemoveDialog({
  ui,
  onConfirm,
  onClose,
  children,
  ...props
}: {
  ui: AccountUI;
  title: string;
  action: string;
  kind?: "primary" | "destructive";
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const task = useTask();
  const confirm = async () => {
    const failed = await onConfirm();
    if (!failed) onClose();
    return failed;
  };
  return (
    <ActionDialog ui={ui} kind="destructive" task={task} onAction={() => task.run(confirm)} onClose={onClose} {...props}>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </ActionDialog>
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

interface SignInDialogProps {
  ui: AccountUI;
  signIn: SignIn;
  email: string | undefined;
  onClose: () => void;
}

function EmailDialog({ ui, signIn, email: current, onClose }: SignInDialogProps) {
  const { Input } = ui;
  const task = useTask();
  const [email, setEmail] = useState("");
  const save = async () => {
    const failed = await signIn.changeEmail(email.trim());
    if (!failed) onClose();
    return failed;
  };
  return (
    <ActionDialog ui={ui} title={current ? "Change email" : "Add email"} action="Save email" ready={email.trim() !== ""} task={task} onAction={() => task.run(save)} onClose={onClose}>
      <Labeled
        label={current ? "New email" : "Email address"}
        hint={current ? "Nothing changes until you open the links we send to both addresses" : "Nothing changes until you open the link we send to this address"}
      >
        {(id, hintId) => (
          <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-describedby={hintId} autoFocus required />
        )}
      </Labeled>
    </ActionDialog>
  );
}

function PasswordDialog({ ui, signIn, email, onSaved, onClose }: SignInDialogProps & { onSaved: () => void }) {
  const { Button, Input, icons } = ui;
  const task = useTask();
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  // Supabase wants the code it emails once the sign-in is over a day old
  const [asksCode, setAsksCode] = useState(false);
  const [code, setCode] = useState("");
  const [resent, setResent] = useState(false);

  const save = (typed = code) =>
    task.run(async () => {
      setResent(false);
      const { error, needsCode } = await signIn.changePassword(password, typed || undefined);
      if (needsCode) setAsksCode(true);
      else if (error) setCode("");
      else onSaved();
      return error;
    });
  const resend = () =>
    task.run(async () => {
      setResent(false);
      const failed = await signIn.resendCode();
      setResent(!failed);
      return failed;
    });

  if (asksCode) {
    return (
      <ActionDialog
        ui={ui}
        title="Confirm it’s you"
        action="Save password"
        ready={code.length === CODE_LENGTH}
        task={task}
        aside={
          <Button type="button" kind="secondary" disabled={task.busy} onClick={resend}>
            Resend code
          </Button>
        }
        onAction={() => save()}
        onClose={onClose}
      >
        <Labeled label="Code" hint={`We emailed a ${CODE_LENGTH}-digit code to ${email}`}>
          {(id, hintId) => (
            <Input
              id={id}
              value={code}
              onChange={(e) => {
                // A pasted code can have a space in it
                const next = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                setCode(next);
                if (next.length === CODE_LENGTH) save(next);
              }}
              className="text-center tracking-[0.4em] tabular-nums"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-describedby={hintId}
              autoFocus
              required
            />
          )}
        </Labeled>
        <p role="status" className="text-sm text-muted-foreground empty:-mt-4">
          {resent && "New code sent."}
        </p>
      </ActionDialog>
    );
  }

  const Eye = icons[shown ? "hide" : "show"];
  return (
    <ActionDialog ui={ui} title="Change password" action="Save password" ready={password !== ""} task={task} onAction={() => save()} onClose={onClose}>
      <Labeled label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters`}>
        {(id, hintId) => (
          <div className="relative">
            <Input
              id={id}
              type={shown ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-11"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              aria-describedby={hintId}
              autoFocus
              required
            />
            <button
              type="button"
              aria-label={shown ? "Hide password" : "Show password"}
              onClick={() => setShown(!shown)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
            >
              <Eye className="size-4" />
            </button>
          </div>
        )}
      </Labeled>
    </ActionDialog>
  );
}

function SignInRows({ ui, signIn, user }: { ui: AccountUI; signIn: SignIn; user: NonNullable<SignIn["user"]> }) {
  const [editing, setEditing] = useState<"email" | "password" | null>(null);
  const [saved, setSaved] = useState(false);
  const { email: EmailIcon, password: PasswordIcon } = ui.icons;
  const open = (next: typeof editing) => {
    setSaved(false);
    setEditing(next);
  };
  const dialog = { ui, signIn, email: user.email, onClose: () => setEditing(null) };
  const pending =
    user.new_email &&
    (user.email
      ? `Switching to ${user.new_email} once you open the links sent to both addresses.`
      : `Adding ${user.new_email} once you open the link we sent there.`);

  return (
    <>
      <ul className={listClass}>
        <AccountRow
          logo={<EmailIcon className="size-5" />}
          label="Email"
          detail={<span className="text-sm break-all text-muted-foreground">{user.email || "None"}</span>}
        >
          <IconButton ui={ui} icon={user.email ? "edit" : "add"} label={user.email ? "Change email" : "Add email"} onClick={() => open("email")} />
        </AccountRow>
        {user.email && (
          <AccountRow logo={<PasswordIcon className="size-5" />} label="Password">
            <IconButton ui={ui} icon="edit" label="Change password" onClick={() => open("password")} />
          </AccountRow>
        )}
      </ul>
      <p role="status" className="text-sm wrap-anywhere text-muted-foreground">
        {[saved && "Password saved.", pending].filter(Boolean).join(" ")}
      </p>
      {editing === "email" && <EmailDialog {...dialog} />}
      {editing === "password" && (
        <PasswordDialog
          {...dialog}
          onSaved={() => {
            setEditing(null);
            setSaved(true);
          }}
        />
      )}
    </>
  );
}

function ConnectedRows({ ui, signIn, user, connectError, onConnect, connected, children }: SharedAccountProps & { signIn: SignIn; user: NonNullable<SignIn["user"]> }) {
  const { Alert } = ui;
  const [connecting, setConnecting] = useState<ProviderId | null>(null);
  const [removing, setRemoving] = useState<(typeof PROVIDERS)[number] | null>(null);
  const [error, setError] = useState(connectError ?? null);
  const [status, setStatus] = useState("");
  const identities = user.identities ?? [];
  // Supabase refuses to remove the last way to sign in
  const onlySignIn = identities.length < 2;

  const connect = async (id: ProviderId) => {
    onConnect?.();
    setConnecting(id);
    setError(null);
    setStatus("");
    setError(await signIn.connect(id));
    setConnecting(null);
  };

  return (
    <>
      <ul className={listClass}>
        {PROVIDERS.map((provider) => {
          const { id, label, Logo, color } = provider;
          const identity = identities.find((one) => one.provider === id);
          // Steam shares no email, so its row shows the Steam name instead
          const known = identity?.identity_data;
          const who: unknown = known?.email ?? known?.preferred_username ?? known?.name;
          const extra = identity && connected?.(id);
          const reasonId = identity && onlySignIn ? `${id}-only` : undefined;
          return (
            <AccountRow
              key={id}
              logo={<Logo className={`size-5 ${color}`} />}
              label={label}
              detail={
                <>
                  {typeof who === "string" && <span className="text-sm break-all text-muted-foreground">{who}</span>}
                  {extra?.detail}
                  {reasonId && (
                    <span id={reasonId} className={noteClass}>
                      Add another way to sign in before you disconnect this
                    </span>
                  )}
                </>
              }
            >
              {extra?.action}
              {/* One button for both, so it keeps the focus when an account connects or disconnects */}
              <IconButton
                ui={ui}
                icon={identity ? "remove" : "connect"}
                label={`${identity ? "Disconnect" : "Connect"} ${label}`}
                busy={connecting === id}
                disabled={connecting !== null || reasonId !== undefined}
                aria-describedby={reasonId}
                onClick={() => (identity ? setRemoving(provider) : connect(id))}
              />
            </AccountRow>
          );
        })}
        {children}
      </ul>
      {error && <Alert>{error}</Alert>}
      <p role="status" className="text-sm text-muted-foreground">
        {status}
      </p>
      {removing && (
        <RemoveDialog
          ui={ui}
          title={`Disconnect ${removing.label}?`}
          action="Disconnect"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            setError(null);
            const failed = await signIn.disconnect(removing.id);
            setStatus(failed ? "" : `${removing.label} disconnected.`);
            return failed;
          }}
        >
          You won’t be able to sign in to Trophy Rooms or Shiny Radar with {removing.label} until you connect it again.
        </RemoveDialog>
      )}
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
        <Heading id="sign-in-heading">Email and password</Heading>
        <SignInRows ui={ui} signIn={signIn} user={user} />
      </section>
      <section id="connected-accounts" aria-labelledby="connected-heading" className="scroll-mt-20">
        <Heading id="connected-heading">Connected accounts</Heading>
        <ConnectedRows {...props} signIn={signIn} user={user} />
      </section>
    </div>
  );
}
