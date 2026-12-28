import { useEffect, useRef } from 'preact/hooks';

interface Props {
  question: string;
  detail: string;
  /** What the confirming button says. */
  action: string;
  onConfirm: () => void;
  /** Called however it is closed, after `onConfirm` if that applies. */
  onClose: () => void;
}

/** Asks before doing something. It is open for as long as it is on the page. */
export function Confirm({ question, detail, action, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current!.showModal(), []);

  return (
    <dialog
      class="confirm"
      ref={ref}
      aria-label={question}
      onClose={onClose}
      onClick={(event) => {
        // The dialog's contents cover it, so only a tap outside lands on it directly.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div class="confirm-body">
        <p class="confirm-question">{question}</p>
        <p class="muted">{detail}</p>
        <div class="controls">
          <button class="button" onClick={() => ref.current!.close()}>
            Cancel
          </button>
          <button
            class="button button-primary"
            onClick={() => {
              onConfirm();
              ref.current!.close();
            }}
          >
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}
