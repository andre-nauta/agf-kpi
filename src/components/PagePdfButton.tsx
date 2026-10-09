import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

const MAX_CANVAS_SIDE = 16000;

export function PagePdfButton() {
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    if (busy) return;
    const target = document.getElementById('root');
    if (!target) return;
    setBusy(true);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
      const width = target.scrollWidth;
      const header = target.querySelector<HTMLElement>('header[data-pdf-ignore="true"]');
      const height = Math.max(1, target.scrollHeight - (header?.offsetHeight ?? 0));
      const ratio = Math.max(0.5, Math.min(2, MAX_CANVAS_SIDE / Math.max(width, height)));
      const background = getComputedStyle(document.body).backgroundColor;
      const dataUrl = await toJpeg(target, {
        quality: 0.92,
        pixelRatio: ratio,
        width,
        height,
        backgroundColor: background,
        filter: (node) => !(node instanceof HTMLElement && node.dataset.pdfIgnore === 'true'),
      });
      const pdf = new jsPDF({
        orientation: width > height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [width, height],
        hotfixes: ['px_scaling'],
      });
      pdf.addImage(dataUrl, 'JPEG', 0, 0, width, height);
      const page = window.location.pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '-') || 'dashboard';
      const date = new Date().toISOString().slice(0, 10);
      const name = `boons-barendrecht-${page}-${date}.pdf`;
      const blob = pdf.output('blob');
      const file = new File([blob], name, { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const download = async () => {
        // Mobile browsers ignore anchor downloads; use the share sheet ("Bewaar in Bestanden").
        const isTouch = window.matchMedia('(pointer: coarse)').matches;
        if (isTouch && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: name });
            return;
          } catch (err) {
            if ((err as Error).name === 'AbortError') return;
          }
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.target = '_blank';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      // Browsers block downloads started long after the click; a fresh click is required.
      toast.success('PDF is klaar', {
        description: name,
        duration: 60000,
        action: { label: 'Download PDF', onClick: () => { void download(); } },
      });
    } catch (error) {
      console.error(error);
      toast.error('PDF maken mislukt.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      title="Pagina als PDF downloaden"
      aria-label="Pagina als PDF downloaden"
      onClick={handleExport}
      disabled={busy}
      data-pdf-ignore="true"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
    </Button>
  );
}
