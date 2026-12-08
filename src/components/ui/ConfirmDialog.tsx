"use client";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { InlineAlert } from "./Feedback";

/**
 * Accessible confirm for destructive actions: focus trapped, Esc closes, focus restored.
 * A failed confirm shows its error inside the dialog: while the modal is open the
 * rest of the page (toasts included) is hidden from assistive tech.
 */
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
  error,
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
  error?: string;
  children?: ReactNode;
}) {
  const bodyId = useId();
  // Only show an error from a confirm pressed in THIS opening of the dialog.
  const [attempted, setAttempted] = useState(false);
  const setOpen = (next: boolean) => {
    if (!next) setAttempted(false);
    onOpenChange(next);
  };
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={setOpen}
      isDismissable={!pending}
      isKeyboardDismissDisabled={pending}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      style={{ background: "rgb(23 23 23 / 0.4)" }}
    >
      <Modal className="w-full max-w-md rounded-panel border-2 border-line bg-card p-6 shadow-press">
        <Dialog role="alertdialog" aria-describedby={body ? bodyId : undefined} className="outline-none">
          <Heading slot="title" className="font-display text-xl font-bold">
            {title}
          </Heading>
          {body ? <div id={bodyId} className="mt-2 text-[15px] text-ink-2">{body}</div> : null}
          {children ? <div className="mt-4">{children}</div> : null}
          {error && attempted && !pending ? (
            <div role="alert" className="mt-4">
              <InlineAlert>{error}</InlineAlert>
            </div>
          ) : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {cancelLabel}
            </Button>
            <Button variant={tone === "danger" ? "danger" : "primary"} onClick={() => { setAttempted(true); onConfirm(); }} pending={pending} pendingLabel={pendingLabel}>
              {confirmLabel}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
