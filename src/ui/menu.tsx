import type { ComponentType } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

export interface MenuItem {
  label: string;
  Icon: ComponentType;
  isDisabled?: boolean;
  onChoose: () => void;
}

interface Props {
  label: string;
  items: readonly MenuItem[];
  onClose: () => void;
}

/**
 * A list of things to do, above the buttons at the bottom of the screen. It is open for as long as
 * it is on the page. A touch anywhere else only closes it.
 */
export function Menu({ label, items, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
    // Or the first item would look chosen. The tab key still goes through them in order.
    ref.current!.focus();
  }, []);

  return (
    <dialog
      class="menu"
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        // The items cover all of it, so only a tap outside lands on it directly.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {items.map(({ label: name, Icon, isDisabled, onChoose }) => (
        <button
          key={name}
          class="menu-item"
          disabled={isDisabled}
          onClick={() => {
            ref.current!.close();
            onChoose();
          }}
        >
          <Icon />
          {name}
        </button>
      ))}
    </dialog>
  );
}
