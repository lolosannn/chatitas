"use client";

import { useState } from "react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { COLOR_PALETTE, getColorLabel } from "@/lib/configurator/color-palette";

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

/** Muestras de la paleta; "Color exacto" abre el selector libre en el mismo lugar. */
export function ColorPicker({ value, onChange }: ColorPickerProps) {
  const [custom, setCustom] = useState(false);
  const label = getColorLabel(value);

  return (
    <div>
      <div className="mb-2 flex h-11 items-center justify-between gap-3">
        <p className="truncate text-sm">
          <span className="text-muted">Color: </span>
          <span className="font-medium">{label ?? "A medida"}</span>
        </p>
        <button
          type="button"
          onClick={() => setCustom(!custom)}
          className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-card pl-2 pr-3.5 text-sm font-medium"
        >
          <span
            aria-hidden
            className="h-6 w-6 rounded-full"
            style={{
              background: custom
                ? "conic-gradient(#1b1a19 0 25%, #a96c3f 0 50%, #ecccc7 0 75%, #5c1c27 0)"
                : "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)",
            }}
          />
          {custom ? "Ver paleta" : "Color exacto"}
        </button>
      </div>

      {custom ? (
        <div>
          <HexColorPicker
            color={value}
            onChange={onChange}
            className="exact-color"
          />
          <div className="mt-2.5 flex items-center gap-2">
            <span
              className="h-11 w-11 shrink-0 rounded-lg border border-line"
              style={{ backgroundColor: value }}
            />
            <HexColorInput
              color={value}
              onChange={onChange}
              prefixed
              aria-label="Código de color"
              className="h-11 w-full rounded-lg border border-line bg-card px-3 font-mono text-base uppercase"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-x-2 gap-y-2 min-[420px]:grid-cols-9 lg:grid-cols-6">
          {COLOR_PALETTE.map((swatch) => {
            const active = value.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.id}
                type="button"
                title={swatch.label}
                aria-label={swatch.label}
                aria-pressed={active}
                onClick={() => onChange(swatch.hex)}
                className={`mx-auto h-11 w-11 rounded-full border-[3px] border-card transition-shadow ${
                  active ? "shadow-[0_0_0_2px_var(--color-ink)]" : "shadow-[0_0_0_1px_#cfc6ba]"
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
