'use client';

import { ScanBarcode } from 'lucide-react';
import { Ref, useState, useSyncExternalStore } from 'react';
import BarcodeScanner from '@/components/BarcodeScanner';
import { cameraAvailable } from '@/lib/barcode';

interface Props {
  onDetected: (gtin13: string) => void;
  /** 'big': "Leer código" a todo el ancho, el botón principal de Cargar en un comercio (spec 41) */
  variant?: 'icon' | 'big';
  buttonRef?: Ref<HTMLButtonElement>;
}

const noSubscribe = () => () => {};

/**
 * Botón que abre el lector de códigos de barras. Solo se muestra si el navegador puede pedir la cámara
 * (en el servidor no se muestra; en el cliente se decide al hidratar).
 */
export default function ScanButton({ onDetected, variant = 'icon', buttonRef }: Props) {
  const available = useSyncExternalStore(noSubscribe, cameraAvailable, () => false);
  const [open, setOpen] = useState(false);

  if (!available) return null;

  return (
    <>
      {variant === 'big' ? (
        <button ref={buttonRef} type="button" onClick={() => setOpen(true)}
          className="btn-primary flex min-h-14 w-full items-center justify-center gap-2 text-lg">
          <ScanBarcode aria-hidden="true" className="size-7" />
          Leer código
        </button>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Leer código de barras"
          title="Leer código de barras"
          className="flex min-h-11 w-12 shrink-0 items-center justify-center rounded-xl border border-gray-300 bg-white text-primary-700 hover:border-primary-500 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:border-primary-500 transition-colors">
          <ScanBarcode aria-hidden="true" className="size-6" />
        </button>
      )}
      <BarcodeScanner
        open={open}
        onDetected={gtin => {
          setOpen(false);
          onDetected(gtin);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
