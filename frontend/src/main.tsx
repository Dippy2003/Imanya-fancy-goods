import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import './index.css';

declare global {
  interface Window {
    /** Defined in public/splash-init.js: fades out the first-visit splash screen. */
    __hideSplash?: () => void;
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Wait two frames so the first screen has actually painted behind the splash.
requestAnimationFrame(() => requestAnimationFrame(() => window.__hideSplash?.()));
