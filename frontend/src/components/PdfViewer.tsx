import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, ScanSearch } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useT } from '@/lib/i18n';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfPoint {
  page: number;
  /** PDF points from the top-left corner of the page. */
  x: number;
  y: number;
}

/**
 * Renders a PDF with pdf.js (one canvas per page, fitted to the width) so clicks can be mapped back
 * to PDF coordinates. Keeps the scroll position when a new version of the same document arrives.
 */
export function PdfViewer({ data, onLocate, onPages }: { data: ArrayBuffer; onLocate?: (p: PdfPoint) => void; onPages?: (n: number) => void }) {
  const t = useT();
  const onPagesRef = useRef(onPages);
  useEffect(() => {
    onPagesRef.current = onPages;
  }, [onPages]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [marker, setMarker] = useState<{ page: number; left: number; top: number; key: number } | null>(null);

  // Load the document (pdf.js takes ownership of the buffer, so pass a copy).
  useEffect(() => {
    const task = pdfjs.getDocument({ data: data.slice(0) });
    let alive = true;
    task.promise.then(
      (d) => {
        if (!alive) return;
        setDoc(d);
        onPagesRef.current?.(d.numPages);
      },
      () => {},
    );
    return () => {
      alive = false;
      void task.destroy();
    };
  }, [data]);

  // Fit to the available width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth - 48)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pageWidth = Math.round(width * zoom);

  return (
    <div className="relative h-full">
      <div ref={scrollRef} className="h-full overflow-auto px-6 py-5">
        {doc &&
          pageWidth > 0 &&
          Array.from({ length: doc.numPages }, (_, i) => (
            <PageCanvas
              key={i + 1}
              doc={doc}
              number={i + 1}
              cssWidth={pageWidth}
              marker={marker?.page === i + 1 ? marker : null}
              onPoint={(p, left, top) => {
                setMarker({ page: p.page, left, top, key: Date.now() });
                onLocate?.(p);
              }}
            />
          ))}
      </div>

      <div className="absolute right-4 bottom-4 flex items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5 shadow-pop">
        <button
          onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
          className="cursor-pointer rounded-md p-1.5 text-fg-2 hover:bg-surface-2"
          aria-label={t('Zoom out')}
        >
          <Minus className="size-4" />
        </button>
        <button
          onClick={() => setZoom(1)}
          className="tabular min-w-12 cursor-pointer rounded-md px-1 py-1 text-xs font-medium text-fg-2 hover:bg-surface-2"
          title={t('Fit to width')}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}
          className="cursor-pointer rounded-md p-1.5 text-fg-2 hover:bg-surface-2"
          aria-label={t('Zoom in')}
        >
          <Plus className="size-4" />
        </button>
      </div>
      {onLocate && (
        <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-1.5 rounded-lg bg-surface/90 px-2.5 py-1.5 text-xs text-fg-2 shadow-card">
          <ScanSearch className="size-3.5 text-brand" /> {t('Click the PDF to jump to its code')}
        </div>
      )}
    </div>
  );
}

function PageCanvas({
  doc,
  number,
  cssWidth,
  marker,
  onPoint,
}: {
  doc: PDFDocumentProxy;
  number: number;
  cssWidth: number;
  marker: { left: number; top: number; key: number } | null;
  onPoint: (p: PdfPoint, left: number, top: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; scale: number } | null>(null);

  useEffect(() => {
    let task: RenderTask | null = null;
    let alive = true;
    doc.getPage(number).then((page) => {
      if (!alive || !canvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      const scale = cssWidth / base.width;
      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: scale * dpr });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      setSize({ w: cssWidth, h: base.height * scale, scale });
      task = page.render({ canvas, viewport });
      task.promise.catch(() => {}); // cancelled renders reject; that's fine
    });
    return () => {
      alive = false;
      task?.cancel();
    };
  }, [doc, number, cssWidth]);

  return (
    <div className="relative mx-auto mb-5 bg-paper shadow-pop" style={{ width: size?.w ?? cssWidth, height: size?.h }}>
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-pointer"
        onClick={(e) => {
          if (!size) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const left = e.clientX - rect.left;
          const top = e.clientY - rect.top;
          onPoint({ page: number, x: left / size.scale, y: top / size.scale }, left, top);
        }}
      />
      {marker && (
        <span
          key={marker.key}
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-brand/40 [animation-iteration-count:1]"
          style={{ left: marker.left, top: marker.top }}
        />
      )}
    </div>
  );
}
