import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);

// Keep the service worker scoped to this PWA subdirectory only and
// bypass the browser HTTP cache when checking for a newly deployed worker.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        `${import.meta.env.BASE_URL}sw.js`,
        {
          scope: import.meta.env.BASE_URL,
          updateViaCache: 'none',
        },
      );
      await registration.update();
    } catch (error) {
      console.error('Le Rustique offline support could not be enabled:', error);
    }
  });
}
