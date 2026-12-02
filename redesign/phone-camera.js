// Store Ops 2.0: scan with the phone camera on pages built for a USB scanner.
//
// On a phone the camera is the scanner. Pages that take barcodes from a
// USB-COM / keyboard scanner (Walk Ins, WhatsApp Orders, Stock Adjust) call
//   window.StoreOpsPhoneCamera.open({ onCode })
// and each barcode the camera reads is handed to onCode, exactly as a scanner
// read would be. onCode may return false to say the code was not accepted.
// The sheet stays open for the next scan until it is closed. Needs
// camera-scanner.js (window.JGCameraScanner).
(() => {
  const isPhone = () => document.documentElement.dataset.device === 'phone';
  let sheet = null;
  let video = null;
  let statusNode = null;
  let camera = null;
  let handler = null;

  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

  const setStatus = (text, tone = '') => {
    if (!statusNode) return;
    statusNode.textContent = text;
    statusNode.dataset.tone = tone;
  };

  const build = () => {
    sheet = document.createElement('div');
    sheet.className = 'so-camera-sheet';
    sheet.hidden = true;
    sheet.innerHTML = `
      <div class="so-camera-scrim" data-camera-close></div>
      <section class="so-camera-panel" role="dialog" aria-modal="true" aria-labelledby="so-camera-title">
        <header class="so-camera-head">
          <strong id="so-camera-title">Scan with camera</strong>
          <button type="button" class="so-camera-close" data-camera-close aria-label="Close">${icon('m6 6 12 12M18 6 6 18')}</button>
        </header>
        <div class="so-camera-view">
          <video playsinline muted autoplay></video>
          <i class="so-camera-frame" aria-hidden="true"></i>
        </div>
        <p class="so-camera-status" aria-live="polite"></p>
        <button type="button" class="so-camera-done" data-camera-close>Done</button>
      </section>`;
    document.body.appendChild(sheet);
    video = sheet.querySelector('video');
    statusNode = sheet.querySelector('.so-camera-status');
    sheet.querySelectorAll('[data-camera-close]').forEach((node) => node.addEventListener('click', close));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sheet && !sheet.hidden) close();
    });
  };

  const open = ({ onCode } = {}) => {
    if (!window.JGCameraScanner) return false;
    if (!sheet) build();
    handler = typeof onCode === 'function' ? onCode : null;
    sheet.hidden = false;
    document.documentElement.classList.add('so-camera-open');
    setStatus('Point the camera at a barcode');
    window.JGCameraScanner.unlockAudio?.();
    camera = window.JGCameraScanner.create({
      video,
      onCode: (code) => {
        const accepted = handler ? handler(code) : true;
        setStatus(accepted === false ? `${code} not found` : `Added ${code}`, accepted === false ? 'error' : 'ok');
        sheet.querySelector('.so-camera-frame')?.setAttribute('data-flash', accepted === false ? 'error' : 'ok');
        window.setTimeout(() => sheet?.querySelector('.so-camera-frame')?.removeAttribute('data-flash'), 450);
      },
      onState: (state, message) => {
        if (state === 'opening') setStatus('Opening camera…');
        else if (state === 'on') setStatus('Point the camera at a barcode');
        else if (state === 'error') setStatus(message || 'The camera could not be opened.', 'error');
      }
    });
    camera.start();
    return true;
  };

  function close() {
    camera?.stop();
    camera = null;
    handler = null;
    if (sheet) sheet.hidden = true;
    document.documentElement.classList.remove('so-camera-open');
  }

  window.StoreOpsPhoneCamera = { isPhone, open, close };
})();
