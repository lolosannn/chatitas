export interface MaterialVariant {
  id: string;
  label: string;
  roughness: number;
  metalness: number;
  /**
   * Relieve + sombreado de la superficie: public/textures/<name>-{normal,detail}.webp
   * (generadas por blender/build_textures.py). Sin esto, la superficie es lisa.
   */
  texture?: {
    name: string;
    /** Tamaño real que ocupa una repetición de la textura, en milímetros. */
    tileMm: number;
    normalScale: number;
    /**
     * Brillo medio de la textura de detalle. El color se divide por esto para
     * que el promedio en el zapato sea el color elegido y no uno más oscuro.
     */
    meanDetail: number;
  };
  /** Capa de barniz (charol). */
  clearcoat?: number;
  /** Pelusa que aclara los bordes a contraluz (gamuza, telas). */
  sheen?: number;
  /** Cuánto refleja la luz de estudio. */
  envMapIntensity: number;
}

/**
 * Catálogo de materiales seleccionables, para las partes que declaran
 * `supports.material: true` en shoe-parts.ts.
 */
export const MATERIAL_VARIANTS: MaterialVariant[] = [
  {
    id: "canvas",
    label: "Tela",
    roughness: 0.95,
    metalness: 0,
    texture: { name: "canvas", tileMm: 42, normalScale: 1, meanDetail: 0.785 },
    sheen: 0.12,
    envMapIntensity: 0.24,
  },
  {
    id: "leather",
    label: "Cuero",
    roughness: 0.52,
    metalness: 0,
    texture: { name: "leather", tileMm: 46, normalScale: 0.4, meanDetail: 0.86 },
    envMapIntensity: 0.36,
  },
  {
    id: "suede",
    label: "Gamuza",
    roughness: 1,
    metalness: 0,
    texture: { name: "suede", tileMm: 70, normalScale: 0.8, meanDetail: 0.85 },
    sheen: 0.45,
    envMapIntensity: 0.2,
  },
  {
    id: "patent",
    label: "Charol",
    roughness: 0.25,
    metalness: 0,
    clearcoat: 1,
    envMapIntensity: 0.8,
  },
  {
    id: "mesh",
    label: "Malla",
    roughness: 0.85,
    metalness: 0,
    texture: { name: "mesh", tileMm: 38, normalScale: 1, meanDetail: 0.82 },
    envMapIntensity: 0.24,
  },
  {
    id: "glitter",
    label: "Glitter",
    roughness: 0.3,
    metalness: 0.85,
    texture: { name: "glitter", tileMm: 55, normalScale: 1.2, meanDetail: 0.89 },
    envMapIntensity: 1.3,
  },
];

export const DEFAULT_MATERIAL_VARIANT_ID = "canvas";

export function getMaterialVariant(id: string): MaterialVariant | undefined {
  return MATERIAL_VARIANTS.find((m) => m.id === id);
}
