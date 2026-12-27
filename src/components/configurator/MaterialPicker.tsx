"use client";

import { assetPath } from "@/lib/asset-path";
import { MATERIAL_VARIANTS, type MaterialVariant } from "@/lib/configurator/material-variants";

interface MaterialPickerProps {
  value: string | null;
  colorHex: string;
  onChange: (variantId: string) => void;
}

/** Muestra de tela/cuero: la miniatura en gris se tiñe con el color elegido. */
function swatchStyle(variant: MaterialVariant, colorHex: string): React.CSSProperties {
  // Un poco más clara que el color real: en tonos oscuros el relieve no se vería.
  const backgroundColor = `color-mix(in srgb, ${colorHex} 84%, white)`;
  if (!variant.texture) {
    return {
      backgroundColor,
      backgroundImage:
        "linear-gradient(125deg, transparent 30%, rgb(255 255 255 / 0.75) 42%, transparent 50%, transparent 68%, rgb(255 255 255 / 0.3) 76%, transparent 84%)",
    };
  }
  return {
    backgroundColor,
    backgroundImage: `url(${assetPath(`/textures/${variant.texture.name}-thumb.webp`)})`,
    backgroundSize: "cover",
    backgroundBlendMode: "multiply",
  };
}

export function MaterialPicker({ value, colorHex, onChange }: MaterialPickerProps) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {MATERIAL_VARIANTS.map((variant) => {
        const active = value === variant.id;
        return (
          <button
            key={variant.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(variant.id)}
            className={`overflow-hidden rounded-xl bg-card text-center ${
              active ? "shadow-[0_0_0_2px_var(--color-ink)]" : "shadow-[0_0_0_1px_var(--color-line)]"
            }`}
          >
            <span
              aria-hidden
              className="block h-14 w-full lg:h-16"
              style={swatchStyle(variant, colorHex)}
            />
            <span className={`block py-1.5 text-sm ${active ? "font-semibold" : ""}`}>
              {variant.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
