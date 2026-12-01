// Loads the self-hosted pdf.js build once (browser only).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let p: Promise<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadPdfjs(): Promise<any> {
  if (p) return p;
  p = new Promise((resolve, reject) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const ready = () => {
      w.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js';
      resolve(w.pdfjsLib);
    };
    if (w.pdfjsLib) return ready();
    const s = document.createElement('script');
    s.src = '/vendor/pdf.min.js';
    s.onload = ready;
    s.onerror = () => reject(new Error('Could not load the PDF engine'));
    document.head.appendChild(s);
  });
  return p;
}
