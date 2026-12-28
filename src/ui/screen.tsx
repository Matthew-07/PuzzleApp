import type { ComponentChildren } from 'preact';
import { goBack, navigate } from '../router';
import { BackIcon, SettingsIcon } from './icons';

interface Props {
  title: string;
  back?: boolean;
  settings?: boolean;
  footer?: ComponentChildren;
  children: ComponentChildren;
}

/** The frame shared by every screen: header, content and bottom controls. */
export function Screen({ title, back, settings, footer, children }: Props) {
  return (
    <div class="screen">
      <header class="header">
        {back ? (
          <button class="icon-button" aria-label="Back" onClick={goBack}>
            <BackIcon />
          </button>
        ) : (
          <span />
        )}
        <h1>{title}</h1>
        {settings ? (
          <button class="icon-button" aria-label="Settings" onClick={() => navigate('settings')}>
            <SettingsIcon />
          </button>
        ) : (
          <span />
        )}
      </header>
      <main class="content">{children}</main>
      {footer && <footer class="footer">{footer}</footer>}
    </div>
  );
}
