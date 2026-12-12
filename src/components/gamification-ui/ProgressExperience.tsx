import { useEffect, useRef } from "react";
import { Award, X } from "lucide-react";
import { ProgressDashboard } from "./ProgressDashboard";
import { useLearningProgress } from "./ProgressStore";

export function ProgressTrigger({ onClick }: { onClick: () => void }) {
  const { summary } = useLearningProgress();

  return (
    <button
      type="button"
      className="refui-progress-trigger"
      onClick={onClick}
      aria-label={`Уровень ${summary.levelLabel}, ${summary.xp} XP. Открыть подробный прогресс`}
      data-testid="button-open-progress"
    >
      <span className="refui-progress-trigger-copy">
        <strong>{summary.levelLabel}</strong>
        <small>{summary.xp} XP{summary.streak > 0 ? ` · серия ${summary.streak}` : ""}</small>
      </span>
      <span className="refui-progress-trigger-meter" aria-hidden="true">
        <span style={{ width: `${summary.levelProgress}%` }} />
      </span>
    </button>
  );
}

export function ProgressDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { summary } = useLearningProgress();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      className="refui-progress-dialog"
      ref={dialogRef}
      aria-label="Подробный прогресс обучения"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      data-testid="dialog-progress-details"
    >
      <div className="refui-progress-dialog-inner">
        <div className="refui-progress-dialog-heading">
          <div>
            <span className="refui-eyebrow">// личный прогресс</span>
            <h2>Обучение без спешки</h2>
          </div>
          <button type="button" className="refui-icon-button" aria-label="Закрыть прогресс" onClick={onClose} data-testid="button-close-progress">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <ProgressDashboard summary={summary} />
      </div>
    </dialog>
  );
}

export function AchievementToast() {
  const { toast, dismissToast } = useLearningProgress();

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(dismissToast, 4000);
    return () => window.clearTimeout(timeout);
  }, [dismissToast, toast]);

  if (!toast) return null;

  return (
    <div className="refui-achievement-toast" role="status" aria-live="polite" data-testid="toast-achievement">
      <Award size={17} aria-hidden="true" />
      <span className="refui-achievement-toast-copy">
        <code>commit {toast.hash}</code>
        <strong>{toast.title} — {toast.description}</strong>
      </span>
      <button type="button" aria-label="Закрыть уведомление" onClick={dismissToast} data-testid="button-dismiss-achievement">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
