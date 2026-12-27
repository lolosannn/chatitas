export interface MaterialVariant {
  id: string;
  label: string;
  roughness: number;
  metalness: number;
  /**
   * Relieve + sombreado de la superficie: public/textures/<name>-{normal,detail,rough}.webp
   * (generadas por blender/build_textures.py). Sin esto, la superficie es lisa.
   */
  texture?: {
    name: string;
    /** Tamaño real que ocupa una repetición de la textura, en milímetros. */
    tileMm: number;
    normalScale: number;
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
    texture: { name: "canvas", tileMm: 95, normalScale: 1.7 },
    sheen: 0.1,
    envMapIntensity: 0.19,
  },
  {
    id: "leather",
    label: "Cuero",
    roughness: 0.46,
    metalness: 0,
    texture: { name: "leather", tileMm: 80, normalScale: 1 },
    envMapIntensity: 0.28,
  },
  {
    id: "suede",
    label: "Gamuza",
    roughness: 1,
    metalness: 0,
    texture: { name: "suede", tileMm: 130, normalScale: 0.9 },
    sheen: 0.45,
    envMapIntensity: 0.3,
  },
  {
    id: "patent",
    label: "Charol",
    roughness: 0.25,
    metalness: 0,
    clearcoat: 1,
    envMapIntensity: 0.6,
  },
  {
    id: "croco",
    label: "Croco",
    roughness: 0.34,
    metalness: 0,
    texture: { name: "croco", tileMm: 120, normalScale: 0.6 },
    clearcoat: 0.35,
    envMapIntensity: 0.31,
  },
  {
    id: "satin",
    label: "Raso",
    roughness: 0.38,
    metalness: 0.12,
    texture: { name: "satin", tileMm: 110, normalScale: 1.3 },
    sheen: 0.4,
    envMapIntensity: 0.33,
  },
  {
    id: "mesh",
    label: "Malla",
    roughness: 0.85,
    metalness: 0,
    texture: { name: "mesh", tileMm: 80, normalScale: 1 },
    envMapIntensity: 0.19,
  },
  {
    id: "glitter",
    label: "Glitter",
    roughness: 0.3,
    metalness: 0.85,
    texture: { name: "glitter", tileMm: 48, normalScale: 1.2 },
    envMapIntensity: 1.2,
  },
];

export const DEFAULT_MATERIAL_VARIANT_ID = "canvas";

export function getMaterialVariant(id: string): MaterialVariant | undefined {
  return MATERIAL_VARIANTS.find((m) => m.id === id);
}
