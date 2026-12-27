import { create } from "zustand";
import { SHOE_PARTS, type ShoePartDefinition } from "./shoe-parts";
import { getColorSwatch, DEFAULT_COLOR_ID } from "./color-palette";
import { DEFAULT_MATERIAL_VARIANT_ID } from "./material-variants";

export interface PartImageSelection {
  /** Imagen subida por el usuario, en memoria (ver Fase 1: sin backend). */
  dataUrl: string;
  fileName: string;
}

export interface PartSelection {
  colorHex: string;
  /** null si la parte no soporta variantes de material (supports.material: false). */
  materialVariantId: string | null;
  /** null si la parte no soporta imagen, o si soporta pero no hay ninguna cargada. */
  image: PartImageSelection | null;
}

export type PartsSelectionState = Record<string, PartSelection>;

function createDefaultSelection(part: ShoePartDefinition): PartSelection {
  return {
    colorHex: getColorSwatch(DEFAULT_COLOR_ID)?.hex ?? "#9a9a9a",
    materialVariantId: part.supports.material ? DEFAULT_MATERIAL_VARIANT_ID : null,
    image: null,
  };
}

function createDefaultPartsState(): PartsSelectionState {
  return Object.fromEntries(
    SHOE_PARTS.map((part) => [part.id, createDefaultSelection(part)])
  );
}

interface ConfiguratorState {
  /** Selección actual por part_id — ver src/lib/configurator/shoe-parts.ts. */
  parts: PartsSelectionState;
  /** Parte elegida por el usuario en el panel/visor (Fase 3/4). */
  selectedPartId: string;
  /** Parte bajo el cursor en el visor, para hover/outline (Fase 3). */
  hoveredPartId: string | null;

  setPartColor: (partId: string, colorHex: string) => void;
  setPartMaterial: (partId: string, materialVariantId: string | null) => void;
  setPartImage: (partId: string, image: PartImageSelection | null) => void;
  resetPart: (partId: string) => void;
  /** Copia color y material de una parte a todas las demás. */
  applyToAll: (partId: string) => void;
  resetAll: () => void;
  selectPart: (partId: string) => void;
  hoverPart: (partId: string | null) => void;
}

export const useConfiguratorStore = create<ConfiguratorState>((set) => ({
  parts: createDefaultPartsState(),
  selectedPartId: SHOE_PARTS[0].id,
  hoveredPartId: null,

  setPartColor: (partId, colorHex) =>
    set((state) => ({
      parts: {
        ...state.parts,
        [partId]: { ...state.parts[partId], colorHex },
      },
    })),

  setPartMaterial: (partId, materialVariantId) =>
    set((state) => ({
      parts: {
        ...state.parts,
        [partId]: { ...state.parts[partId], materialVariantId },
      },
    })),

  setPartImage: (partId, image) =>
    set((state) => ({
      parts: {
        ...state.parts,
        [partId]: { ...state.parts[partId], image },
      },
    })),

  resetPart: (partId) =>
    set((state) => {
      const part = SHOE_PARTS.find((p) => p.id === partId);
      if (!part) return state;
      return {
        parts: { ...state.parts, [partId]: createDefaultSelection(part) },
      };
    }),

  applyToAll: (partId) =>
    set((state) => {
      const source = state.parts[partId];
      return {
        parts: Object.fromEntries(
          SHOE_PARTS.map((part) => [
            part.id,
            {
              ...state.parts[part.id],
              colorHex: source.colorHex,
              materialVariantId: part.supports.material
                ? source.materialVariantId ?? state.parts[part.id].materialVariantId
                : null,
            },
          ])
        ),
      };
    }),

  resetAll: () => set({ parts: createDefaultPartsState() }),

  selectPart: (partId) => set({ selectedPartId: partId }),
  hoverPart: (partId) => set({ hoveredPartId: partId }),
}));
