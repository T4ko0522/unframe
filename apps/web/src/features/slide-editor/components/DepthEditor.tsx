/**
 * 3D 編集モード (Z 軸ギズモのみ)
 *
 * - スライドは XY 平面 (Z = 0、法線 +Z) の半透明パネルとして固定
 * - 各要素は CanvasTexture + Plane (text / shape) または FBX 実体 (model) で描画
 * - Z 値を世界 Z 座標に対応させ、TransformControls の Z 軸のみで編集可
 * - three.js は右手系なので proto (Babylon) の `-cx` 反転は不要
 */

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls, useFBX } from "@react-three/drei";
import {
  Box3,
  CanvasTexture,
  Color,
  DoubleSide,
  MathUtils,
  Mesh,
  type Object3D,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import { editorActions, useEditorStore } from "../store";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type ModelElement,
  type ShapeElement,
  type Slide,
  type SlideElement,
  type TextElement,
} from "../domain/presentation";

const PX_PER_UNIT = 100;
const SLIDE_W = SLIDE_WIDTH / PX_PER_UNIT;
const SLIDE_H = SLIDE_HEIGHT / PX_PER_UNIT;

interface Props {
  slide: Slide;
}

interface WorldPos {
  x: number;
  y: number;
  z: number;
}

function toWorld(el: SlideElement, tieBreaker = 0): WorldPos {
  const { position, scale } = el.transform;
  const cx = position.x + scale.x / 2 - SLIDE_WIDTH / 2;
  const cy = position.y + scale.y / 2 - SLIDE_HEIGHT / 2;
  return {
    x: cx / PX_PER_UNIT,
    y: -cy / PX_PER_UNIT,
    z: position.z / PX_PER_UNIT + tieBreaker,
  };
}

export function DepthEditor({ slide }: Props) {
  const selectedId = useEditorStore((s) => s.selectedElementId);
  const meshRegistry = useRef(new Map<string, Object3D>());
  const [transformTarget, setTransformTarget] = useState<Object3D | null>(null);
  const [orbitEnabled, setOrbitEnabled] = useState(true);

  useEffect(() => {
    if (!selectedId) {
      setTransformTarget(null);
      return;
    }
    setTransformTarget(meshRegistry.current.get(selectedId) ?? null);
  }, [selectedId, slide.content.elements]);

  function registerMesh(id: string, obj: Object3D | null) {
    if (obj) meshRegistry.current.set(id, obj);
    else meshRegistry.current.delete(id);
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg bg-gradient-to-br from-slate-100 to-slate-200">
      <Canvas
        shadows
        camera={{ position: [0, 2.5, 14.5], fov: 45, near: 0.05, far: 200 }}
        gl={{ antialias: true }}
        onPointerMissed={() => editorActions.selectElement(null)}
      >
        <color attach="background" args={["#eff1f6"]} />
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[5, 8, 8]}
          intensity={0.85}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-15}
          shadow-camera-right={15}
          shadow-camera-top={15}
          shadow-camera-bottom={-15}
        />

        <SlideStage background={slide.content.background} />
        <Floor />
        <Grid
          args={[30, 30]}
          position={[0, -SLIDE_H / 2 - 0.015, 0]}
          cellColor="#c7cfde"
          sectionColor="#a3afc9"
          cellSize={1}
          sectionSize={5}
          fadeDistance={25}
          fadeStrength={1}
          infiniteGrid={false}
        />

        {slide.content.elements.map((el, idx) => (
          <ElementRenderer
            key={el.id}
            element={el}
            orderIndex={idx}
            register={(obj) => registerMesh(el.id, obj)}
            onSelect={() => editorActions.selectElement(el.id)}
          />
        ))}

        {transformTarget && selectedId && (
          <TransformControls
            object={transformTarget}
            mode="translate"
            showX={false}
            showY={false}
            showZ
            onMouseDown={() => setOrbitEnabled(false)}
            onMouseUp={() => setOrbitEnabled(true)}
            onObjectChange={() => {
              const baselineEl = slide.content.elements.find((e) => e.id === selectedId);
              if (!baselineEl) return;
              const base = toWorld(baselineEl, 0);
              transformTarget.position.x = base.x;
              transformTarget.position.y = base.y;
              const zPx = Math.round(transformTarget.position.z * PX_PER_UNIT);
              if (zPx !== baselineEl.transform.position.z) {
                editorActions.moveElement(selectedId, { z: zPx });
              }
            }}
          />
        )}

        <OrbitControls
          enabled={orbitEnabled}
          enablePan
          minDistance={6}
          maxDistance={40}
          minPolarAngle={0.3}
          maxPolarAngle={Math.PI / 2 + 0.1}
        />
      </Canvas>

      <div className="pointer-events-none absolute left-4 top-4 rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 shadow-sm">
        奥行き編集 (Z 軸のみ)
      </div>
      <div className="pointer-events-none absolute right-4 top-4 max-w-xs rounded-md bg-white/85 px-3 py-2 text-xs text-slate-600 shadow-sm">
        <div className="font-medium text-slate-700">操作</div>
        <ul className="mt-1 list-inside list-disc space-y-0.5 text-slate-500">
          <li>クリック: 要素を選択</li>
          <li>青のギズモ ↔ : Z 位置 (手前/奥) をドラッグ</li>
          <li>右ドラッグ: 視点を回転 / ホイール: ズーム</li>
          <li>右パネルのスライダでも編集可</li>
        </ul>
      </div>
    </div>
  );
}

function SlideStage({ background }: { background: string }) {
  return (
    <mesh position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[SLIDE_W, SLIDE_H]} />
      <meshStandardMaterial
        color={new Color(background)}
        transparent
        opacity={0.35}
        side={DoubleSide}
      />
    </mesh>
  );
}

function Floor() {
  return (
    <mesh position={[0, -SLIDE_H / 2 - 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[30, 30]} />
      <meshStandardMaterial color="#eef0f5" />
    </mesh>
  );
}

interface ElementRendererProps {
  element: SlideElement;
  orderIndex: number;
  register: (obj: Object3D | null) => void;
  onSelect: () => void;
}

function ElementRenderer({ element, orderIndex, register, onSelect }: ElementRendererProps) {
  const world = useMemo(() => toWorld(element, orderIndex * 0.003), [element, orderIndex]);

  if (element.type === "text") {
    return (
      <PlanarMesh
        element={element}
        position={world}
        register={register}
        onSelect={onSelect}
        textureSource={{ kind: "text", element }}
      />
    );
  }
  if (element.type === "shape") {
    return (
      <PlanarMesh
        element={element}
        position={world}
        register={register}
        onSelect={onSelect}
        textureSource={{ kind: "shape", element }}
      />
    );
  }
  if (element.type === "image") {
    if (!element.src) return null;
    return (
      <PlanarMesh
        element={element}
        position={world}
        register={register}
        onSelect={onSelect}
        textureSource={{ kind: "image", src: element.src }}
      />
    );
  }
  if (!element.src) return null;
  return (
    <Suspense fallback={null}>
      <ModelMesh
        element={element}
        src={element.src}
        position={world}
        register={register}
        onSelect={onSelect}
      />
    </Suspense>
  );
}

type TextureSource =
  | { kind: "text"; element: TextElement }
  | { kind: "shape"; element: ShapeElement }
  | { kind: "image"; src: string };

interface PlanarMeshProps {
  element: SlideElement;
  position: WorldPos;
  register: (obj: Object3D | null) => void;
  onSelect: () => void;
  textureSource: TextureSource;
}

function PlanarMesh({ element, position, register, onSelect, textureSource }: PlanarMeshProps) {
  const meshRef = useRef<Mesh | null>(null);
  const texture = usePlanarTexture(textureSource);

  useEffect(() => {
    register(meshRef.current);
    return () => register(null);
  }, [register]);

  const widthU = element.transform.scale.x / PX_PER_UNIT;
  const heightU = element.transform.scale.y / PX_PER_UNIT;

  return (
    <mesh
      ref={meshRef}
      position={[position.x, position.y, position.z]}
      rotation={[0, 0, MathUtils.degToRad(element.transform.rotation.z)]}
      castShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <planeGeometry args={[widthU, heightU]} />
      <meshStandardMaterial transparent side={DoubleSide} map={texture} />
    </mesh>
  );
}

function usePlanarTexture(source: TextureSource) {
  const texture = useMemo(() => {
    if (source.kind === "text") return buildTextTexture(source.element);
    if (source.kind === "shape") return buildShapeTexture(source.element);
    return buildImageTexture(source.src);
  }, [source]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function buildTextTexture(el: TextElement): CanvasTexture {
  const w = Math.max(64, Math.round(el.transform.scale.x * 2));
  const h = Math.max(64, Math.round(el.transform.scale.y * 2));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = el.fontColor;
    const fontSize = el.fontSize * 2;
    ctx.font = `${el.fontWeight} ${fontSize}px ${el.fontFamily}`;
    ctx.textBaseline = "top";
    ctx.textAlign = el.textAlign;
    const x = el.textAlign === "center" ? w / 2 : el.textAlign === "right" ? w - 8 : 8;
    el.text.split("\n").forEach((line, i) => {
      ctx.fillText(line, x, i * fontSize * 1.15 + 4);
    });
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildShapeTexture(el: ShapeElement): CanvasTexture {
  const w = Math.max(64, Math.round(el.transform.scale.x));
  const h = Math.max(64, Math.round(el.transform.scale.y));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = el.fillColor;
    if (el.shape === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(0, 0, w, h);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildImageTexture(src: string): CanvasTexture {
  // 単純な 1x1 ベース canvas を作り、Image 読込完了で needsUpdate を立てる
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const loader = new TextureLoader();
  loader.load(src, (loaded) => {
    const image = loaded.image as HTMLImageElement | undefined;
    if (!image) return;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(image, 0, 0);
    tex.needsUpdate = true;
  });
  return tex;
}

function ModelMesh({
  element,
  src,
  position,
  register,
  onSelect,
}: {
  element: ModelElement;
  src: string;
  position: WorldPos;
  register: (obj: Object3D | null) => void;
  onSelect: () => void;
}) {
  const groupRef = useRef<Object3D | null>(null);
  const fbx = useFBX(src);

  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(fbx);
    const size = new Vector3();
    box.getSize(size);
    const c = new Vector3();
    box.getCenter(c);
    const widthU = Math.max(0.5, element.transform.scale.x / PX_PER_UNIT);
    const heightU = Math.max(0.5, element.transform.scale.y / PX_PER_UNIT);
    const targetMax = Math.min(widthU, heightU) * 0.95;
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    return { center: c, scale: targetMax / maxDim };
  }, [fbx, element.transform.scale.x, element.transform.scale.y]);

  useEffect(() => {
    register(groupRef.current);
    return () => register(null);
  }, [register]);

  const rot = element.transform.rotation;

  return (
    <group
      ref={groupRef}
      position={[position.x, position.y, position.z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <group
        scale={scale}
        rotation={[MathUtils.degToRad(rot.x), MathUtils.degToRad(rot.y), MathUtils.degToRad(rot.z)]}
      >
        <primitive object={fbx} position={[-center.x, -center.y, -center.z]} />
      </group>
    </group>
  );
}
