"use client";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import type { ReactNode } from "react";
import { Button } from "./Button";

/** Accessible confirm for destructive actions (rule 13): focus trapped, Esc closes, focus restored. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  cancelLabel = "Go back",
  pendingLabel,
  pending,
  tone = "danger",
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  pending?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={onOpenChange}
      isDismissable={!pending}
      isKeyboardDismissDisabled={pending}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      style={{ background: "rgb(23 23 23 / 0.4)" }}
    >
      <Modal className="w-full max-w-md rounded-panel border-2 border-line bg-card p-6 shadow-press">
        <Dialog role="alertdialog" aria-describedby={body ? "confirm-body" : undefined} className="outline-none">
          <Heading slot="title" className="font-display text-xl font-bold">
            {title}
          </Heading>
          {body ? <div id="confirm-body" className="mt-2 text-[15px] text-ink-2">{body}</div> : null}
          {children ? <div className="mt-4">{children}</div> : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
              {cancelLabel}
            </Button>
            <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} pending={pending} pendingLabel={pendingLabel}>
              {confirmLabel}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
