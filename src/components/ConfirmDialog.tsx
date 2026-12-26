import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Підтвердити', onConfirm, onClose }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      className="confirm-dialog"
      ref={dialogRef}
      aria-labelledby="confirm-dialog-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <p className="eyebrow">ПІДТВЕРДЖЕННЯ</p>
      <h2 id="confirm-dialog-title">{title}</h2>
      <p>{message}</p>
      <div className="dialog-actions">
        <button className="secondary-button" type="button" onClick={onClose}>Скасувати</button>
        <button className="danger-button" type="button" onClick={() => void onConfirm()}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
