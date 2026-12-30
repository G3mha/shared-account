import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

export type AccountIcon = "email" | "password" | "edit" | "add" | "connect" | "remove" | "show" | "hide";

/** The site's own controls, so the screen looks like the site it's on. */
export interface AccountUI {
  /**
   * Small. `busy` shows work in progress and blocks clicks. An `icon` button is a small circle around one of `icons`, named by
   * its `aria-label`. `destructive` is for the button that confirms a removal.
   */
  Button: ComponentType<
    ButtonHTMLAttributes<HTMLButtonElement> & { kind: "primary" | "secondary" | "quiet" | "destructive" | "icon"; busy?: boolean }
  >;
  icons: Record<AccountIcon, ComponentType<{ className?: string }>>;
  Input: ComponentType<InputHTMLAttributes<HTMLInputElement>>;
  Textarea: ComponentType<TextareaHTMLAttributes<HTMLTextAreaElement>>;
  /** An error, announced by screen readers */
  Alert: ComponentType<{ children: ReactNode }>;
  /** A section's h2 */
  Heading: ComponentType<{ id: string; children: ReactNode }>;
  /** Open for as long as it's rendered. Its X and Escape call `onClose`; a click outside may too. */
  Dialog: ComponentType<{ title: string; onClose: () => void; children: ReactNode }>;
}
