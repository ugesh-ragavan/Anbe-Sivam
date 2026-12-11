import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { applySivamTheme, getStoredSivamThemeId } from './services/sivamThemes.ts';
import './index.css';

applySivamTheme(getStoredSivamThemeId());

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
