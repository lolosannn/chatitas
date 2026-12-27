import * as THREE from "three";
import { assetPath } from "@/lib/asset-path";
import type { MaterialVariant } from "./material-variants";
import textureInfo from "./texture-info.json";

type TextureInfo = { meanDetail: number; hasRoughness: boolean };

/** Medidas de cada textura, escritas por blender/build_textures.py. */
function getTextureInfo(name: string): TextureInfo {
  return (textureInfo as Record<string, TextureInfo>)[name];
}

/** Valor medio con que build_textures.py guarda los mapas de brillo. */
const ROUGHNESS_MAP_MEAN = 0.7;

/** El modelo trae UVs a escala real: 1 unidad UV = 100 mm de superficie. */
const MM_PER_UV_UNIT = 100;

export interface SurfaceTextures {
  normal: THREE.Texture;
  detail: THREE.Texture;
  rough: THREE.Texture | null;
}

const loader = new THREE.TextureLoader();
const cache = new Map<string, SurfaceTextures>();

function loadTile(file: string, repeat: number): THREE.Texture {
  const texture = loader.load(assetPath(`/textures/${file}.webp`));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.flipY = false; // convención de UVs de glTF
  texture.anisotropy = 8;
  return texture;
}

/** Texturas de una variante; se descargan la primera vez que se usan. */
export function getSurfaceTextures(variant: MaterialVariant): SurfaceTextures | null {
  if (!variant.texture) return null;
  const { name, tileMm } = variant.texture;
  let textures = cache.get(name);
  if (!textures) {
    const repeat = MM_PER_UV_UNIT / tileMm;
    textures = {
      normal: loadTile(`${name}-normal`, repeat),
      detail: loadTile(`${name}-detail`, repeat),
      rough: getTextureInfo(name).hasRoughness ? loadTile(`${name}-rough`, repeat) : null,
    };
    cache.set(name, textures);
  }
  return textures;
}

/** Aplica relieve, brillo y acabado de una variante a un material del zapato. */
export function applyMaterialVariant(
  material: THREE.MeshPhysicalMaterial,
  variant: MaterialVariant,
  colorHex: string
) {
  const textures = getSurfaceTextures(variant);
  const normalScale = variant.texture?.normalScale ?? 1;

  // La textura oscurece al multiplicar: se compensa para que el promedio en el
  // zapato sea el color elegido.
  const meanDetail = variant.texture ? getTextureInfo(variant.texture.name).meanDetail : 1;
  material.color.set(colorHex).multiplyScalar(1 / meanDetail);
  material.roughnessMap = textures?.rough ?? null;
  material.roughness = variant.roughness / (textures?.rough ? ROUGHNESS_MAP_MEAN : 1);
  material.metalness = variant.metalness;
  material.envMapIntensity = variant.envMapIntensity;
  material.normalMap = textures?.normal ?? null;
  // Y invertida: el normal map es "verde arriba" y la V de glTF crece hacia abajo.
  material.normalScale.set(normalScale, -normalScale);
  material.map = textures?.detail ?? null;
  material.clearcoat = variant.clearcoat ?? 0;
  material.clearcoatRoughness = 0.04;
  material.sheen = variant.sheen ?? 0;
  material.sheenRoughness = 0.5;
  material.sheenColor.set(colorHex).lerp(new THREE.Color("#ffffff"), 0.25);
}
