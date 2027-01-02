import { treeLeaves } from '../board/tree';
import type { ComponentChildren } from 'preact';

function Icon({ children }: { children: ComponentChildren }) {
  return (
    <svg
      class="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const BackIcon = () => (
  <Icon>
    <path d="M20 12H5m6-6-6 6 6 6" />
  </Icon>
);

export const ForwardIcon = () => (
  <Icon>
    <path d="M4 12h15m-6-6 6 6-6 6" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <path d="M4 7h9m4 0h3M4 17h3m4 0h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Icon>
);

export const UndoIcon = () => (
  <Icon>
    <path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />
  </Icon>
);

export const RedoIcon = () => (
  <Icon>
    <path d="m16 5 4 4-4 4m4-4H10a5 5 0 0 0 0 10h3" />
  </Icon>
);

export const CheckIcon = () => (
  <Icon>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);

export const EraserIcon = () => (
  <Icon>
    <path d="m8 19-4-4a1.5 1.5 0 0 1 0-2l9-9a1.5 1.5 0 0 1 2 0l5 5a1.5 1.5 0 0 1 0 2l-8 8H8Zm0-11 8 8M12 19h9" />
  </Icon>
);

export const CrossIcon = () => (
  <Icon>
    <path d="m6 6 12 12m0-12L6 18" />
  </Icon>
);

export const NumberIcon = () => (
  <Icon>
    <path d="M5 8.5 7.5 6v12M5 18h5m4-10a2.8 2.8 0 1 1 5 1.8L14 18h5.5" />
  </Icon>
);

export const OutlineIcon = () => (
  <Icon>
    <path d="M7 4h4v8h9v4a4 4 0 0 1-4 4H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" stroke-dasharray="3 3.2" />
  </Icon>
);

const tileArt: Record<string, ComponentChildren> = {
  parks: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M9.5 3v7H3m6.5 0v11" />
      <path d="M15.3 13v4.5" />
      <g transform="translate(15.3 11.5) scale(13)" fill="currentColor" stroke="none">
        <path d={treeLeaves} />
      </g>
    </>
  ),
  islands: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 3v6h-3v6H3m9-6h9" />
      <path d="M5 5h4v2.5H7V11H5zM12 12h6.5v6.5H15V15h-3z" fill="currentColor" />
    </>
  ),
  bridges: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M9 5h6M9 7h6M6 9v6" />
    </>
  ),
  lits: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M6.7 6.7h1.8V13h3.2v1.8h-5zM15.6 6.7h1.8v10.6h-1.8z" fill="currentColor" />
    </>
  ),
  nonograms: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M9 3v18m6-18v18M3 9h18M3 15h18" />
      <path d="M10 10h4v4h-4zM4 4h4v4H4zM16 16h4v4h-4z" fill="currentColor" />
    </>
  ),
  'light-up': (
    <>
      <path d="M9 16c0-2.6-3.5-3.6-3.5-7.5a6.5 6.5 0 0 1 13 0C18.5 12.4 15 13.4 15 16Z" />
      <path d="M9.5 19h5m-3.5 2.5h2" />
    </>
  ),
  galaxies: (
    <>
      <path d="M3 8.5h5.5V3h7v12.5H21M3 8.5V15h5.5v6h7v-5.5M21 15.5V9h-5.5" />
      <path d="M12 12h.01M4 4h.01M20 20h.01" stroke-width="3" />
    </>
  ),
  slitherlink: (
    <>
      <path d="M4 4h10.7v5.3H20V20H9.3v-5.3H4z" />
      <path d="M20 4h.01M4 20h.01M9.3 9.3h.01M14.7 14.7h.01" stroke-width="2.6" />
    </>
  ),
  killer: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 3v18M3 12h18" stroke-opacity="0.35" />
      <path d="M5.6 5.6h12.8v4H9.6v8.8h-4z" stroke-dasharray="2 2.1" stroke-width="1.5" />
      <path d="M15.6 15.4v3.6M13.8 17.2h3.6" />
    </>
  ),
  sudoku: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 3v18M3 12h18" />
      {/* 1, 2 and 4. */}
      <path d="M6.6 6.3 8 5.4v4.4M15 6.6a1.5 1.5 0 1 1 2.6 1.1L15 9.8h3M8.3 18.8v-4.4l-2.6 3.1h3.4" stroke-width="1.4" />
    </>
  ),
  skyscrapers: (
    <>
      <path d="M3 21h18" />
      <path d="M4.5 21v-6.5h4V21m0-9.5v-8h5.5V21M14 9h5.5v12" />
      <path d="M11.2 7v.01m0 3.5v.01m0 3.5v.01m0 3.5v.01m5.5-5v.01m0 3.5v.01" />
    </>
  ),
  calcudoku: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 3v9m-9 0h18m-9 0v9" />
      {/* +, −, × and ÷. */}
      <path d="M7.5 5.7v3.6M5.7 7.5h3.6m5.4 0h3.6M6.2 15.2l2.6 2.6m0-2.6-2.6 2.6m8.5-1.3h3.6m-1.8-2.1v.01m0 4.2v.01" stroke-width="1.5" />
    </>
  ),
};

export const PuzzleIcon = ({ id }: { id: string }) => <Icon>{tileArt[id]}</Icon>;

export const HintIcon = () => (
  <Icon>
    <path d="M9 16c0-2.6-3.5-3.6-3.5-7.5a6.5 6.5 0 0 1 13 0C18.5 12.4 15 13.4 15 16ZM9.5 19h5m-3.5 2.5h2" />
  </Icon>
);

export const MoreIcon = () => (
  <Icon>
    <path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />
  </Icon>
);

export const PauseIcon = () => (
  <Icon>
    <path d="M9 6v12m6-12v12" stroke-width="2.4" />
  </Icon>
);

export const StepsIcon = () => (
  <Icon>
    <path d="M10 6h10M10 12h10M10 18h10M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </Icon>
);
