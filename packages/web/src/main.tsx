import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { startNavigation } from './navigation.ts';
import { watchTheme } from './theme.ts';

const root = document.getElementById('root');
if (!root) throw new Error('No #root in the page');

// The address and the language of the HTML go together: start.js has seen to it.
const language = document.documentElement.lang === 'it' ? 'it' : 'en';
const section = startNavigation(language);
watchTheme();

const app = <App firstLanguage={language} />;
// The HTML shows the first section. For another, which start.js keeps from being drawn, it is made anew.
if (section === 'scan') hydrateRoot(root, app);
else createRoot(root).render(app);
