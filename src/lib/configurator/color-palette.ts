export interface ColorSwatch {
  id: string;
  label: string;
  hex: string;
}

/**
 * Paleta curada v2: colores habituales en chatitas de cuero y gamuza
 * (clásicos tipo Repetto + tonos de temporada), de neutros a color. Para
 * cualquier otro tono está el selector libre del panel.
 */
export const COLOR_PALETTE: ColorSwatch[] = [
  { id: "black", label: "Negro", hex: "#1b1a19" },
  { id: "chocolate", label: "Chocolate", hex: "#432a20" },
  { id: "cinnamon", label: "Canela", hex: "#84502f" },
  { id: "tan", label: "Habano", hex: "#a96c3f" },
  { id: "camel", label: "Camel", hex: "#c0966a" },
  { id: "sand", label: "Arena", hex: "#d4c0a4" },
  { id: "nude", label: "Nude", hex: "#dfbca6" },
  { id: "cream", label: "Crema", hex: "#f0e6d6" },
  { id: "white", label: "Blanco", hex: "#f7f5f1" },
  { id: "butter", label: "Manteca", hex: "#f0dfa8" },
  { id: "ballet-pink", label: "Rosa ballet", hex: "#ecccc7" },
  { id: "old-rose", label: "Rosa viejo", hex: "#bf8d88" },
  { id: "red", label: "Rojo", hex: "#ab2024" },
  { id: "burgundy", label: "Bordó", hex: "#5c1c27" },
  { id: "navy", label: "Azul marino", hex: "#1f2a44" },
  { id: "olive", label: "Oliva", hex: "#5c5a3e" },
  { id: "gray", label: "Gris perla", hex: "#a8a6a2" },
  { id: "gold", label: "Dorado", hex: "#c4a56c" },
];

export const DEFAULT_COLOR_ID = "gray";

export function getColorSwatch(id: string): ColorSwatch | undefined {
  return COLOR_PALETTE.find((c) => c.id === id);
}

/** Nombre del color si coincide con uno de la paleta; null si es a medida. */
export function getColorLabel(hex: string): string | null {
  return COLOR_PALETTE.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.label ?? null;
}
