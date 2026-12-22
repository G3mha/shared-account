import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

/** The site's own controls, so the screen looks like the site it's on. */
export interface AccountUI {
  /** Small. `busy` shows work in progress and blocks clicks. */
  Button: ComponentType<
    ButtonHTMLAttributes<HTMLButtonElement> & { kind: "primary" | "secondary" | "quiet"; busy?: boolean }
  >;
  Input: ComponentType<InputHTMLAttributes<HTMLInputElement>>;
  Textarea: ComponentType<TextareaHTMLAttributes<HTMLTextAreaElement>>;
  /** An error, announced by screen readers */
  Alert: ComponentType<{ children: ReactNode }>;
  /** A section's h2 */
  Heading: ComponentType<{ id: string; children: ReactNode }>;
}
