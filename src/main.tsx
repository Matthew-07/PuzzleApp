import { render } from 'preact';
import { App } from './app';
import { applyTheme, cachedTheme } from './settings/theme';
import { blockPageZoom } from './ui/zoom';
import './styles/tokens.css';
import './styles/app.css';
import './styles/tiles.css';

// Apply the last theme before the first paint; IndexedDB is too slow for that.
applyTheme(cachedTheme());
blockPageZoom();

render(<App />, document.getElementById('app')!);
