// Helper universal de lectura QR desde <video> (compatible con iPhone Safari/Chrome iOS, Android y Desktop)
// Usa BarcodeDetector nativo cuando existe (QR + Code39 + Code128) y cae automáticamente a jsQR en iOS/Firefox.

let jsQrLoader = null;
function loadJsQr() {
  if (!jsQrLoader) {
    jsQrLoader = import('jsqr').then((m) => m.default || m);
  }
  return jsQrLoader;
}

export function createVideoQrReader() {
  let nativeDetector = null;
  if (typeof window !== 'undefined' && typeof window.BarcodeDetector !== 'undefined') {
    try {
      nativeDetector = new window.BarcodeDetector({
        formats: ['qr_code', 'code_39', 'code_128'],
      });
    } catch {
      nativeDetector = null;
    }
  }

  let canvas = null;
  let ctx = null;

  return {
    async detect(videoEl) {
      if (!videoEl || videoEl.readyState < 2) return '';

      if (nativeDetector) {
        try {
          const codes = await nativeDetector.detect(videoEl);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            return String(codes[0].rawValue).trim();
          }
        } catch {
          // fallback to jsQR below if native fails on a frame
        }
      }

      const vw = videoEl.videoWidth || 0;
      const vh = videoEl.videoHeight || 0;
      if (!vw || !vh) return '';

      const scale = Math.min(1, 640 / Math.max(vw, vh));
      const w = Math.max(1, Math.round(vw * scale));
      const h = Math.max(1, Math.round(vh * scale));

      if (!canvas) {
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.drawImage(videoEl, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const jsQR = await loadJsQr();
      const decoded = jsQR(imageData.data, w, h, {
        inversionAttempts: 'dontInvert',
      });
      return decoded?.data ? String(decoded.data).trim() : '';
    },
  };
}
