"use client";

import * as React from "react";
import { Button } from "./button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
  /** Require typing this text to confirm (for irreversible actions). */
  confirmText?: string;
}

export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel = "Konfirmasi", destructive, onConfirm, confirmText,
}: ConfirmDialogProps) {
  const [loading, setLoading] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  React.useEffect(() => {
    if (!open) setTyped("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !loading && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {confirmText && (
          <DialogBody className="pt-1">
            <label className="text-sm text-muted-foreground" htmlFor="confirm-text">
              Ketik <span className="font-semibold text-foreground">{confirmText}</span> untuk konfirmasi
            </label>
            <input
              id="confirm-text"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-2 h-10 w-full rounded-lg border border-input px-3 text-sm focus-visible:border-primary focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </DialogBody>
        )}
        <DialogFooter className={confirmText ? "" : "mt-4"}>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Batal
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            loading={loading}
            disabled={Boolean(confirmText) && typed !== confirmText}
            onClick={async () => {
              setLoading(true);
              try {
                await onConfirm();
              } finally {
                setLoading(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
