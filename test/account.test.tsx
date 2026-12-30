import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SharedAccount, SharedAccountNotice, signInPicture, type AccountUI, type SharedAccountProps, type SharedProfile } from "../src/index.js";

const API = "https://api.example.test/shared-profile";
const Icon = () => <svg />;
const ui: AccountUI = {
  Button: ({ kind, busy, ...props }) => <button data-kind={kind} aria-busy={busy} {...props} />,
  icons: { email: Icon, password: Icon, edit: Icon, add: Icon, connect: Icon, remove: Icon, show: Icon, hide: Icon },
  Input: (props) => <input {...props} />,
  Textarea: (props) => <textarea {...props} />,
  Alert: ({ children }) => <div role="alert">{children}</div>,
  Heading: ({ id, children }) => <h2 id={id}>{children}</h2>,
  Dialog: ({ title, onClose, children }) => (
    <div role="dialog" aria-label={title}>
      {children}
      <button aria-label="Close" onClick={onClose} />
    </div>
  ),
};

const identity = (provider: string, data = {}) => ({ provider, identity_data: data });
let user: Record<string, unknown>;
let profile: SharedProfile;
let refusal: { message: string } | null;
let sessionUser: string;
let auth: Record<string, ReturnType<typeof vi.fn>>;
let upload: ReturnType<typeof vi.fn>;
const saves: unknown[] = [];
const scrolledTo: string[] = [];

beforeEach(() => {
  user = {
    id: "ash",
    email: "ash@example.test",
    user_metadata: {},
    identities: [identity("google", { email: "ash@gmail.test" }), identity("email")],
  };
  profile = { name: "Ash", bio: "Hunting", avatarUrl: null, socialLinks: [{ network: "TWITCH", handle: "ash" }] };
  refusal = null;
  sessionUser = "ash";
  saves.length = 0;
  auth = {
    getUser: vi.fn(async () => ({ data: { user }, error: null })),
    getSession: vi.fn(async () => ({ data: { session: { access_token: "token", user: { id: sessionUser } } } })),
    updateUser: vi.fn(async ({ email }: { email?: string }) => {
      if (email) user = { ...user, new_email: email };
      return { error: null };
    }),
    reauthenticate: vi.fn(async () => ({ error: null })),
    linkIdentity: vi.fn(async () => ({ error: null })),
    unlinkIdentity: vi.fn(async () => ({ error: null })),
  };
  upload = vi.fn(async () => ({ error: null }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== API) return new Response("x", { headers: { "content-type": "image/png" } });
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer token");
      if (init?.method === "PATCH") {
        if (refusal) return Response.json(refusal, { status: 400 });
        const changes = JSON.parse(String(init.body));
        saves.push(changes);
        const { avatarPath, ...rest } = changes;
        profile = { ...profile, ...rest, ...(avatarPath !== undefined && { avatarUrl: avatarPath && `https://pics.test/${avatarPath}` }) };
      }
      return Response.json(profile);
    })
  );
  vi.stubGlobal("createImageBitmap", async () => ({ width: 800, height: 600, close() {} }));
  // jsdom has no layout to scroll
  scrolledTo.length = 0;
  Element.prototype.scrollIntoView = function () {
    scrolledTo.push(this.id);
  };
  HTMLCanvasElement.prototype.getContext = (() => ({ drawImage() {} })) as never;
  HTMLCanvasElement.prototype.toBlob = (done) => done(new Blob(["webp"], { type: "image/webp" }));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const show = async (props: Partial<SharedAccountProps> = {}) => {
  const supabase = { auth, storage: { from: () => ({ upload }) } } as unknown as SupabaseClient;
  render(<SharedAccount supabase={supabase} apiUrl={API} redirectTo="https://site.test/account" ui={ui} {...props} />);
  await screen.findByLabelText("Display name");
};
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });

test("saving sends only what changed", async () => {
  const onProfileSaved = vi.fn();
  await show({ onProfileSaved });
  expect(button("Save profile").disabled).toBe(true);
  type("Bio", "Caught them all");
  fireEvent.click(button("Save profile"));
  await screen.findByText("Profile saved.");
  expect(saves).toEqual([{ bio: "Caught them all" }]);
  expect(onProfileSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "Ash", bio: "Caught them all" }));
  expect(button("Save profile").disabled).toBe(true);
});

test("handles are added and removed as one set", async () => {
  await show();
  fireEvent.change(screen.getByLabelText("Add a handle"), { target: { value: "DISCORD" } });
  expect(document.activeElement).toBe(field("Discord"));
  expect(button("Save profile").disabled).toBe(true); // Still empty, so nothing to save
  type("Discord", "ash#1");
  fireEvent.click(button("Remove Twitch"));
  fireEvent.click(button("Save profile"));
  await screen.findByText("Profile saved.");
  expect(saves).toEqual([{ socialLinks: [{ network: "DISCORD", handle: "ash#1" }] }]);
});

test("a refused save says why and keeps what was typed", async () => {
  await show();
  refusal = { message: "Name can be at most 50 characters." };
  type("Display name", "Red");
  fireEvent.click(button("Save profile"));
  expect((await screen.findByRole("alert")).textContent).toBe(refusal.message);
  expect(field("Display name").value).toBe("Red");
});

test("a session that's now someone else's saves nothing", async () => {
  await show();
  sessionUser = "misty";
  type("Bio", "Water");
  fireEvent.click(button("Save profile"));
  expect((await screen.findByRole("alert")).textContent).toBe("Your sign-in ended. Sign in again.");
  expect(saves).toEqual([]);
});

test("a new picture goes to the person's own folder and keeps unsaved text", async () => {
  await show();
  type("Bio", "Not saved yet");
  fireEvent.change(field("Profile picture file"), { target: { files: [new File(["x"], "me.png", { type: "image/png" })] } });
  await screen.findByText(/Upload a new picture/);
  const [path] = upload.mock.calls[0]!;
  expect(path).toMatch(/^ash\/[0-9a-f-]{36}\.webp$/);
  expect(saves).toEqual([{ avatarPath: path }]);
  expect(field("Bio").value).toBe("Not saved yet");
  fireEvent.click(button("Remove picture"));
  await waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1]).toEqual({ avatarPath: null });
});

test("a file that isn't a picture is refused before it's sent", async () => {
  await show();
  fireEvent.change(field("Profile picture file"), { target: { files: [new File(["x"], "me.svg", { type: "image/svg+xml" })] } });
  expect((await screen.findByRole("alert")).textContent).toBe("Use a JPEG, PNG or WebP image.");
  expect(upload).not.toHaveBeenCalled();
});

test("the sign-in picture is offered, never used on its own", async () => {
  user.user_metadata = { avatar_url: "https://lh3.test/a=s96-c" };
  expect(signInPicture(user as unknown as User)).toBe("https://lh3.test/a=s512-c");
  await show();
  expect(saves).toEqual([]);
  fireEvent.click(button("Use my sign-in picture"));
  await waitFor(() => expect(saves).toHaveLength(1));
  expect(fetch).toHaveBeenCalledWith("https://lh3.test/a=s512-c");
});

test("a profile that won't load can be tried again", async () => {
  const working = fetch;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
  const supabase = { auth, storage: {} } as unknown as SupabaseClient;
  render(<SharedAccount supabase={supabase} apiUrl={API} redirectTo="" ui={ui} />);
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t reach your profile. Try again in a moment.");
  vi.stubGlobal("fetch", working);
  fireEvent.click(button("Try again"));
  expect(((await screen.findByLabelText("Display name")) as HTMLInputElement).value).toBe("Ash");
});

test("a Steam-only login has no email or password to change, and can add an email", async () => {
  user = { id: "ash", email: "", user_metadata: {}, identities: [identity("custom:steam", { name: "ash_steam" })] };
  profile = { ...profile, name: null };
  await show();
  expect(screen.queryByRole("button", { name: "Change password" })).toBeNull();
  expect(screen.getByText("ash_steam")).toBeTruthy();
  expect(button("Disconnect Steam").disabled).toBe(true);
  fireEvent.click(button("Add email"));
  type("Email address", " ash@example.test ");
  fireEvent.click(button("Save email"));
  await screen.findByText("Adding ash@example.test once you open the link we sent there.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(auth.updateUser).toHaveBeenCalledWith({ email: "ash@example.test" }, { emailRedirectTo: "https://site.test/account" });
});

test("an email that can't be used says why and stays open", async () => {
  await show();
  button("Change email").focus();
  fireEvent.click(button("Change email"));
  expect(document.activeElement).toBe(field("New email"));
  auth.updateUser!.mockResolvedValueOnce({ error: { message: "Already in use." } });
  type("New email", "misty@example.test");
  fireEvent.click(button("Save email"));
  expect((await screen.findByRole("alert")).textContent).toBe("Already in use.");
  expect(field("New email").value).toBe("misty@example.test");
  fireEvent.click(button("Close"));
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(button("Change email")));
});

test("a password can be shown while it's typed", async () => {
  await show();
  fireEvent.click(button("Change password"));
  expect(field("New password").type).toBe("password");
  fireEvent.click(button("Show password"));
  expect(field("New password").type).toBe("text");
  fireEvent.click(button("Hide password"));
  expect(field("New password").type).toBe("password");
});

test("a password change asks for a code when Supabase wants one, and sends it once it's typed", async () => {
  await show();
  fireEvent.click(button("Change password"));
  auth.updateUser!.mockResolvedValueOnce({ error: { code: "reauthentication_needed", message: "" } });
  type("New password", "correct horse");
  fireEvent.click(button("Save password"));
  await screen.findByRole("dialog", { name: "Confirm it’s you" });
  expect(auth.reauthenticate).toHaveBeenCalledTimes(1);

  auth.updateUser!.mockResolvedValueOnce({ error: { code: "reauthentication_not_valid", message: "Nonce has expired or is invalid" } });
  type("Code", "654321");
  expect((await screen.findByRole("alert")).textContent).toBe("That code is wrong or expired. Try again, or resend it.");
  expect(field("Code").value).toBe("");
  fireEvent.click(button("Resend code"));
  await screen.findByText("New code sent.");

  type("Code", "123 456");
  await screen.findByText("Password saved.");
  expect(auth.updateUser).toHaveBeenLastCalledWith({ password: "correct horse", nonce: "123456" });
  expect(auth.updateUser).toHaveBeenCalledTimes(3);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("accounts connect and disconnect, and a site can add its own", async () => {
  const onConnect = vi.fn();
  await show({
    onConnect,
    connectError: "That account belongs to someone else",
    connected: (id) => (id === "google" ? { detail: <span>Last synced today</span>, action: <a href="/sync">Sync</a> } : {}),
    children: <li>PlayStation</li>,
  });
  expect(screen.getByRole("alert").textContent).toBe("That account belongs to someone else");
  const section = within(screen.getByRole("region", { name: "Connected accounts" }));
  for (const text of ["ash@gmail.test", "Last synced today", "Sync", "PlayStation"]) expect(section.getByText(text)).toBeTruthy();

  // It asks first, and says there why it failed
  auth.unlinkIdentity!.mockResolvedValueOnce({ error: { message: "Try again in a moment." } });
  fireEvent.click(button("Disconnect Google"));
  expect(auth.unlinkIdentity).not.toHaveBeenCalled();
  const dialog = within(screen.getByRole("dialog", { name: "Disconnect Google?" }));
  fireEvent.click(dialog.getByRole("button", { name: "Disconnect" }));
  expect((await dialog.findByRole("alert")).textContent).toBe("Try again in a moment.");

  user = { ...user, identities: [identity("email")] };
  fireEvent.click(dialog.getByRole("button", { name: "Disconnect" }));
  await screen.findByText("Google disconnected.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(auth.unlinkIdentity).toHaveBeenLastCalledWith(expect.objectContaining({ provider: "google" }));

  auth.linkIdentity!.mockResolvedValueOnce({ error: { message: "Manual linking is disabled" } });
  fireEvent.click(button("Connect Discord"));
  expect((await screen.findByRole("alert")).textContent).toBe("Manual linking is disabled");
  expect(onConnect).toHaveBeenCalledTimes(1);
  expect(auth.linkIdentity).toHaveBeenCalledWith({ provider: "discord", options: { redirectTo: "https://site.test/account" } });
});

test("the notice shows once for each login", () => {
  const notice = (userId: string) => <SharedAccountNotice userId={userId} ui={ui} links={<a href="/privacy">Privacy</a>} />;
  const first = render(notice("ash"));
  fireEvent.click(button("Got it"));
  expect(screen.queryByText(/share one account/)).toBeNull();
  first.unmount();
  const again = render(notice("ash"));
  expect(screen.queryByText(/share one account/)).toBeNull();
  again.unmount();
  render(notice("misty"));
  expect(screen.getByText(/share one account/)).toBeTruthy();
});

test.each([
  ["a link to the connected accounts", "#connected-accounts", null],
  ["a failed connection", "#/account", "Already linked."],
  ["any other visit", "", null],
])("%s scrolls where it should once the page has its height", async (_, hash, connectError) => {
  window.location.hash = hash;
  await show({ connectError });
  await waitFor(() => expect(scrolledTo).toEqual(hash ? ["connected-accounts"] : []));
  window.location.hash = "";
});
