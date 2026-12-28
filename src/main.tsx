import { render } from 'preact';
import { App } from './app';
import { applyTheme, cachedTheme } from './settings/theme';
import './styles/tokens.css';
import './styles/app.css';

// Apply the last theme before the first paint; IndexedDB is too slow for that.
applyTheme(cachedTheme());

render(<App />, document.getElementById('app')!);
