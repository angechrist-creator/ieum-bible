import { AlertTriangle, Info, X } from 'lucide-react';
import type { AppDialog } from '../types/bible';

interface ModalDialogProps {
  dialog: AppDialog | null;
  onClose: () => void;
}

export function ModalDialog({ dialog, onClose }: ModalDialogProps) {
  if (!dialog) return null;

  const isConfirm = dialog.kind === 'confirm';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          dialog.onCancel?.();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-dialog-title"
        className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--paper)] px-4 py-3">
          <div className="flex items-center gap-2">
            {isConfirm ? (
              <AlertTriangle className="h-4 w-4 text-[var(--gold)]" />
            ) : (
              <Info className="h-4 w-4 text-[var(--blue)]" />
            )}
            <h3 id="modal-dialog-title" className="text-sm font-bold text-[var(--navy)]">
              {dialog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              dialog.onCancel?.();
              onClose();
            }}
            aria-label="닫기"
            className="rounded-md p-1 text-[var(--ink-soft)] hover:bg-[var(--night-2)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 py-4 text-[13.5px] leading-relaxed text-[var(--ink)] whitespace-pre-line">
          {dialog.message}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] bg-[var(--paper)] px-4 py-3">
          {isConfirm && (
            <button
              type="button"
              onClick={() => {
                dialog.onCancel?.();
                onClose();
              }}
              className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--night-2)]"
            >
              {dialog.cancelLabel || '취소'}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => {
              dialog.onConfirm?.();
              onClose();
            }}
            className="rounded-lg bg-[var(--navy)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--navy-soft)]"
          >
            {dialog.confirmLabel || '확인'}
          </button>
        </div>
      </div>
    </div>
  );
}
