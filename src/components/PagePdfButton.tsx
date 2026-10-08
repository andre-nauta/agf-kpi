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
      const height = target.scrollHeight;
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
      const url = URL.createObjectURL(pdf.output('blob'));
      const download = () => {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      // Browsers block downloads started long after the click; offer a fresh click as well.
      toast.success('PDF is klaar', {
        description: name,
        duration: 60000,
        action: { label: 'Download PDF', onClick: download },
        onAutoClose: () => URL.revokeObjectURL(url),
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
