// PROTOTYPE, throwaway: five ways of showing a Report, on the real page, chosen by `?variant=`. See NOTES.md.
import { createRoot } from 'react-dom/client';
import { PrototypeApp } from './app.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('No #root in the page');
createRoot(root).render(<PrototypeApp />);
