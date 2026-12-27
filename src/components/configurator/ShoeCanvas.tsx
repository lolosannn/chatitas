"use client";

/**
 * Este componente muta objetos de three.js (materiales de un glTF cargado)
 * directamente en efectos — es el patrón estándar de R3F/drei para animar
 * o repintar una escena imperativa; esos objetos no son estado de React,
 * así que las reglas de pureza de react-hooks (pensadas para el React
 * Compiler) no aplican acá.
 */
/* eslint-disable react-hooks/immutability */

import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls, useEnvironment, useGLTF } from "@react-three/drei";
import { assetPath } from "@/lib/asset-path";
import { partIdFromMaterialName, getShoePart } from "@/lib/configurator/shoe-parts";
import { getMaterialVariant } from "@/lib/configurator/material-variants";
import { applyMaterialVariant } from "@/lib/configurator/material-textures";
import { useConfiguratorStore, type PartsSelectionState } from "@/lib/configurator/store";
import { captureControllerRef } from "@/lib/configurator/capture";

const SHOE_MODEL_PATH = assetPath("/models/chatita.glb");
const STUDIO_LIGHT_PATH = assetPath("/hdri/studio.exr");
/** Reflejo de las partes sin variantes de material (suela, taco). */
const DEFAULT_REFLECTION = 0.25;
const textureLoader = new THREE.TextureLoader();

type PartMaterials = Map<string, THREE.MeshPhysicalMaterial[]>;

/**
 * El loader de glTF crea MeshStandardMaterial; barniz (charol) y pelusa
 * (gamuza) necesitan MeshPhysicalMaterial. Se convierte una sola vez por
 * material, conservando el nombre.
 */
function toPhysicalMaterials(scene: THREE.Object3D) {
  const converted = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const source = obj.material;
    if (
      !(source instanceof THREE.MeshStandardMaterial) ||
      source instanceof THREE.MeshPhysicalMaterial
    ) {
      return;
    }
    let physical = converted.get(source);
    if (!physical) {
      physical = new THREE.MeshPhysicalMaterial({
        name: source.name,
        color: source.color,
        roughness: source.roughness,
        metalness: source.metalness,
        side: source.side,
      });
      converted.set(source, physical);
    }
    obj.material = physical;
  });
}

/** Recorre el modelo una sola vez y agrupa los materiales por part_id (Fase 1: `mat_<part_id>`). */
function buildPartMaterials(scene: THREE.Object3D): PartMaterials {
  toPhysicalMaterials(scene);
  const materialsByPart = new Map<string, THREE.MeshPhysicalMaterial[]>();

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshPhysicalMaterial)) continue;
      const partId = partIdFromMaterialName(material.name);
      if (!partId) continue;

      const existing = materialsByPart.get(partId) ?? [];
      if (!existing.includes(material)) {
        materialsByPart.set(partId, [...existing, material]);
      }
    }
  });

  return materialsByPart;
}

/** Aplica color / variante de material / imagen del store a los materiales reales del glTF. */
function useSyncPartsToMaterials(
  materialsByPart: Map<string, THREE.MeshPhysicalMaterial[]>,
  parts: PartsSelectionState
) {
  const appliedTexturesRef = useRef(new Map<string, THREE.Texture>());

  useEffect(() => {
    for (const [partId, materials] of materialsByPart) {
      const selection = parts[partId];
      const part = getShoePart(partId);
      if (!selection || !part) continue;

      for (const material of materials) {
        const hadMap = material.map !== null;
        const hadNormalMap = material.normalMap !== null;
        const hadRoughnessMap = material.roughnessMap !== null;
        material.color.set(selection.colorHex);

        if (part.supports.material && selection.materialVariantId) {
          const variant = getMaterialVariant(selection.materialVariantId);
          if (variant) applyMaterialVariant(material, variant, selection.colorHex);
        }

        if (part.supports.image) {
          const currentTexture = appliedTexturesRef.current.get(partId);
          if (selection.image) {
            if (currentTexture?.userData.dataUrl !== selection.image.dataUrl) {
              currentTexture?.dispose();
              const texture = textureLoader.load(selection.image.dataUrl);
              texture.colorSpace = THREE.SRGBColorSpace;
              texture.userData.dataUrl = selection.image.dataUrl;
              appliedTexturesRef.current.set(partId, texture);
              material.map = texture;
            } else {
              material.map = currentTexture ?? null;
            }
          } else if (currentTexture) {
            currentTexture.dispose();
            appliedTexturesRef.current.delete(partId);
            material.map = null;
          }
        }

        // Recompilar el shader solo si aparece/desaparece una textura: al
        // arrastrar el selector de color esto corre en cada movimiento.
        if (
          hadMap !== (material.map !== null) ||
          hadNormalMap !== (material.normalMap !== null) ||
          hadRoughnessMap !== (material.roughnessMap !== null)
        ) {
          material.needsUpdate = true;
        }
      }
    }
  }, [materialsByPart, parts]);
}

function ShoeModel() {
  const { scene } = useGLTF(SHOE_MODEL_PATH);
  const studioLight = useEnvironment({ files: STUDIO_LIGHT_PATH });
  const materialsByPart = useMemo(() => buildPartMaterials(scene), [scene]);

  // El envMap va en cada material (no solo en la escena) porque three ignora
  // `envMapIntensity` cuando la luz viene de scene.environment.
  useEffect(() => {
    for (const materials of materialsByPart.values()) {
      for (const material of materials) {
        material.envMap = studioLight;
        material.envMapIntensity = DEFAULT_REFLECTION;
        material.needsUpdate = true;
      }
    }
  }, [materialsByPart, studioLight]);

  const parts = useConfiguratorStore((s) => s.parts);
  const selectedPartId = useConfiguratorStore((s) => s.selectedPartId);
  const hoveredPartId = useConfiguratorStore((s) => s.hoveredPartId);
  const selectPart = useConfiguratorStore((s) => s.selectPart);
  const hoverPart = useConfiguratorStore((s) => s.hoverPart);

  useSyncPartsToMaterials(materialsByPart, parts);

  const partIdFromEvent = (event: ThreeEvent<PointerEvent | MouseEvent>): string | null => {
    const material = (event.object as THREE.Mesh).material;
    const name = Array.isArray(material) ? material[0]?.name : material?.name;
    return name ? partIdFromMaterialName(name) : null;
  };

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const partId = partIdFromEvent(event);
    if (partId) {
      hoverPart(partId);
      document.body.style.cursor = "pointer";
    }
  };

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    hoverPart(null);
    document.body.style.cursor = "auto";
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > 6) return; // fue un arrastre para girar, no un toque
    const partId = partIdFromEvent(event);
    if (partId && getShoePart(partId)) selectPart(partId);
  };

  usePartHighlight(materialsByPart, selectedPartId, hoveredPartId);

  return (
    <primitive
      object={scene}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    />
  );
}

/**
 * Al elegir una parte, un destello corto la señala en el modelo; con el mouse
 * encima, se aclara apenas. No queda nada encendido mientras se elige el
 * color, así lo que se ve es siempre el color real.
 */
function usePartHighlight(
  materialsByPart: Map<string, THREE.MeshPhysicalMaterial[]>,
  selectedPartId: string,
  hoveredPartId: string | null
) {
  const flash = useRef({ partId: selectedPartId, level: 0 });

  useEffect(() => {
    if (flash.current.partId !== selectedPartId) {
      flash.current = { partId: selectedPartId, level: 1 };
    }
  }, [selectedPartId]);

  useFrame((_, delta) => {
    const f = flash.current;
    f.level = Math.max(0, f.level - delta / 0.7);
    for (const [partId, materials] of materialsByPart) {
      const glow =
        (partId === f.partId ? 0.45 * f.level * f.level : 0) +
        (partId === hoveredPartId && partId !== selectedPartId ? 0.05 : 0);
      for (const material of materials) material.emissive.setScalar(glow);
    }
  });
}

/** Desde dónde se ve mejor cada parte: dirección de cámara (x: punta, y: arriba, z: lado interno). */
const DEFAULT_VIEW: [number, number, number] = [0.3, 0.34, 0.31];
const PART_VIEWS: Record<string, [number, number, number]> = {
  upper_toe_cap: [0.44, 0.26, 0.2],
  upper_heel_counter: [-0.4, 0.2, 0.32],
  trim: [0.16, 0.45, 0.24],
  sole_outsole: [0.2, 0.05, 0.5],
  sole_heel: [-0.32, 0.03, 0.44],
};
const VIEW_DISTANCE = 0.52;

/** Gira la cámara hacia la parte elegida y encuadra el zapato en pantallas angostas. */
function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const selectedPartId = useConfiguratorStore((s) => s.selectedPartId);
  const target = useRef<THREE.Spherical | null>(null);
  const current = useRef(new THREE.Spherical());
  const userZoom = useRef(1);

  // El fov es vertical: en pantallas angostas hay que alejarse para que entre el largo.
  const fitDistance = VIEW_DISTANCE * Math.max(1, 1.12 / (size.width / size.height));
  const firstView = useRef(true);

  useEffect(() => {
    const view = PART_VIEWS[selectedPartId] ?? DEFAULT_VIEW;
    const next = new THREE.Spherical().setFromVector3(new THREE.Vector3(...view));
    next.radius = fitDistance * userZoom.current;
    if (firstView.current) {
      firstView.current = false;
      camera.position.setFromSpherical(next);
      camera.lookAt(0, 0, 0);
    } else {
      target.current = next;
    }
  }, [camera, selectedPartId, fitDistance]);

  useFrame((_, delta) => {
    if (!target.current) return;
    const goal = target.current;
    const now = current.current.setFromVector3(camera.position);
    const turn = Math.atan2(Math.sin(goal.theta - now.theta), Math.cos(goal.theta - now.theta));
    const k = 1 - Math.exp(-6 * Math.min(delta, 0.1));
    now.theta += turn * k;
    now.phi += (goal.phi - now.phi) * k;
    now.radius += (goal.radius - now.radius) * k;
    camera.position.setFromSpherical(now);
    if (Math.abs(turn) + Math.abs(goal.phi - now.phi) < 0.004) target.current = null;
  });

  return (
    <OrbitControls
      enablePan={false}
      minDistance={0.22}
      maxDistance={fitDistance * 1.3}
      maxPolarAngle={Math.PI * 0.62}
      // Si la persona agarra el zapato, la animación le cede el control.
      onStart={() => {
        target.current = null;
      }}
    />
  );
}

/**
 * Registra en captureControllerRef una función que renderiza un frame a
 * mayor resolución (subiendo el pixelRatio del renderer un instante) y lo
 * exporta como PNG — así el botón "Descargar captura" del panel (Fase 5),
 * que vive fuera del árbol de R3F, puede pedir una captura en alta
 * resolución sin acoplar el panel al renderer.
 */
function CaptureController() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    captureControllerRef.current = {
      captureHighRes: (pixelRatio = 3) =>
        new Promise<Blob>((resolve, reject) => {
          const prevPixelRatio = gl.getPixelRatio();
          const prevSize = gl.getSize(new THREE.Vector2());
          // No superar ~4096px de lado para no reventar memoria/GPU en equipos modestos.
          const safeRatio = Math.max(
            1,
            Math.min(pixelRatio, 4096 / prevSize.x, 4096 / prevSize.y)
          );

          gl.setPixelRatio(safeRatio);
          gl.setSize(prevSize.x, prevSize.y, false);
          const prevBackground = scene.background;
          scene.background = new THREE.Color("#f3efe9");
          gl.render(scene, camera);

          gl.domElement.toBlob((blob) => {
            scene.background = prevBackground;
            gl.setPixelRatio(prevPixelRatio);
            gl.setSize(prevSize.x, prevSize.y, false);
            gl.render(scene, camera);

            if (blob) resolve(blob);
            else reject(new Error("No se pudo generar la captura"));
          }, "image/png");
        }),
    };
    return () => {
      captureControllerRef.current = null;
    };
  }, [gl, scene, camera]);

  return null;
}

export function ShoeCanvas() {
  return (
    <Canvas
      camera={{ position: DEFAULT_VIEW, fov: 30, near: 0.01, far: 10 }}
      shadows
      // Neutral (Khronos): respeta el color elegido; el ACES por defecto lo vira.
      gl={{ preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
    >
      <Suspense fallback={null}>
        <ShoeModel />
        <Environment files={STUDIO_LIGHT_PATH} environmentIntensity={0.21} />
        <ContactShadows
          position={[0, -0.0285, 0]}
          scale={0.6}
          resolution={512}
          far={0.12}
          blur={2.2}
          opacity={0.55}
          color="#2a211b"
          frames={1}
        />
      </Suspense>
      <CaptureController />
      <directionalLight
        position={[0.5, 0.8, 0.35]}
        intensity={1.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-0.2}
        shadow-camera-right={0.2}
        shadow-camera-top={0.2}
        shadow-camera-bottom={-0.2}
        shadow-camera-near={0.5}
        shadow-camera-far={1.5}
        shadow-normalBias={0.002}
        shadow-radius={4}
      />
      <directionalLight position={[-1, 0.5, -1]} intensity={0.35} />
      <CameraRig />
    </Canvas>
  );
}

useGLTF.preload(SHOE_MODEL_PATH);
