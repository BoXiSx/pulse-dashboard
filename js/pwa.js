// ==================== PWA SERVICE WORKER & ANDROID INSTALL ====================

import { showToast } from './utils.js';

let deferredInstallPrompt = null;

function setInstallButtonsVisible(visible) {
  const headerBtn = document.getElementById('btn-install-pwa');
  const modalBtn = document.getElementById('btn-install-pwa-modal');
  if (headerBtn) headerBtn.classList.toggle('hidden', !visible);
  if (modalBtn) modalBtn.classList.toggle('hidden', !visible);
}

async function triggerInstallPrompt() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  try {
    const choice = await deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') {
      showToast('Installing Pulse to your home screen...', 'success');
    }
  } catch (err) {
    // Ignore dismissed prompt error
  } finally {
    deferredInstallPrompt = null;
    setInstallButtonsVisible(false);
  }
}

export function initPWA() {
  const headerBtn = document.getElementById('btn-install-pwa');
  const modalBtn = document.getElementById('btn-install-pwa-modal');

  if (headerBtn) headerBtn.addEventListener('click', triggerInstallPrompt);
  if (modalBtn) modalBtn.addEventListener('click', triggerInstallPrompt);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    setInstallButtonsVisible(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstallButtonsVisible(false);
    showToast('Pulse installed! Launch it anytime from your home screen.', 'success');
  });

  window.addEventListener('offline', () => {
    showToast('You are offline — showing cached Pulse data.', 'info');
  });

  window.addEventListener('online', () => {
    showToast('Back online!', 'success');
  });

  // Register Service Worker on HTTPS or localhost (skipped on file://)
  const isSecureOrigin =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if ('serviceWorker' in navigator && isSecureOrigin) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showToast('Pulse updated — reload to use the latest version.', 'info');
              }
            });
          });
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });
    });
  }
}
