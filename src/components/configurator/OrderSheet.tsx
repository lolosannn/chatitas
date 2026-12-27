"use client";

import { useEffect, useRef, useState } from "react";
import { captureControllerRef } from "@/lib/configurator/capture";
import { buildOrderSummary } from "@/lib/configurator/order-summary";
import { useConfiguratorStore } from "@/lib/configurator/store";
import { downloadBlob } from "@/lib/download-blob";

interface OrderSheetProps {
  open: boolean;
  onClose: () => void;
  onReset: () => void;
}

/** Resumen final: qué se eligió en cada parte, y las descargas. */
export function OrderSheet({ open, onClose, onReset }: OrderSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const parts = useConfiguratorStore((s) => s.parts);
  const [isCapturing, setIsCapturing] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const downloadImage = async () => {
    const controller = captureControllerRef.current;
    if (!controller || isCapturing) return;
    setIsCapturing(true);
    setFailed(false);
    try {
      downloadBlob(await controller.captureHighRes(3), `mi-chatita-${Date.now()}.png`);
    } catch (error) {
      console.error("No se pudo generar la imagen", error);
      setFailed(true);
    } finally {
      setIsCapturing(false);
    }
  };

  const downloadOrder = () => {
    const blob = new Blob([JSON.stringify(buildOrderSummary(parts), null, 2)], {
      type: "application/json",
    });
    downloadBlob(blob, `pedido-chatita-${Date.now()}.json`);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      aria-labelledby="order-title"
      className="mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-md rounded-t-3xl bg-card p-0 text-ink backdrop:bg-black/40 lg:my-auto lg:rounded-3xl"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="order-title" className="text-xl font-semibold">
            Tu diseño
          </h2>
          <button type="button" onClick={onClose} className="h-11 px-2 text-sm font-medium underline">
            Seguir editando
          </button>
        </div>
        <ul className="divide-y divide-line">
          {buildOrderSummary(parts).parts.map((item) => (
            <li key={item.partId} className="flex items-center gap-3 py-2.5">
              <span
                aria-hidden
                className="h-9 w-9 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: item.colorHex }}
              />
              <span className="flex-1 font-medium">{item.label}</span>
              <span className="text-right text-sm text-muted">
                {item.colorLabel ?? item.colorHex.toUpperCase()}
                {item.materialLabel && <>, {item.materialLabel.toLowerCase()}</>}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={downloadImage}
            disabled={isCapturing}
            className="h-12 rounded-full bg-ink font-semibold text-card disabled:opacity-60"
          >
            {isCapturing ? "Preparando imagen…" : "Descargar imagen"}
          </button>
          {failed && (
            <p role="alert" className="text-center text-sm text-[#a3231f]">
              No se pudo crear la imagen. Probá de nuevo.
            </p>
          )}
          <button
            type="button"
            onClick={downloadOrder}
            className="h-12 rounded-full border border-line font-medium"
          >
            Descargar pedido
          </button>
          <button type="button" onClick={onReset} className="h-11 text-sm text-muted underline">
            Empezar de nuevo
          </button>
        </div>
      </div>
    </dialog>
  );
}
