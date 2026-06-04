import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Clone,
  Grid,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
  TransformControls,
  useFBX,
  useTexture,
} from "@react-three/drei";
import {
  Box3,
  CanvasTexture,
  DoubleSide,
  MathUtils,
  Mesh,
  Plane,
  type Object3D,
  SRGBColorSpace,
  Vector3,
} from "three";
import { editorActions, type EditorMode } from "../store";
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
const MIN_ELEMENT_SIZE = 20;

type TransformTool = "move" | "scale" | "rotate";

interface Props {
  slide: Slide;
  mode: EditorMode;
  selectedId: string | null;
}

interface WorldRect {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
}

interface PlaneDragState {
  pointerId: number;
  offset: Vector3;
  moved: boolean;
}

interface ScaleSession {
  elementId: string;
  transform: SlideElement["transform"];
  fontSize: number | null;
}

function toWorldRect(el: SlideElement, tieBreaker = 0): WorldRect {
  const { position, scale } = el.transform;
  const cx = position.x + scale.x / 2 - SLIDE_WIDTH / 2;
  const cy = position.y + scale.y / 2 - SLIDE_HEIGHT / 2;
  return {
    x: cx / PX_PER_UNIT,
    y: -cy / PX_PER_UNIT,
    z: position.z / PX_PER_UNIT + tieBreaker,
    w: scale.x / PX_PER_UNIT,
    h: scale.y / PX_PER_UNIT,
  };
}

function fromWorldPosition(el: SlideElement, obj: Object3D) {
  const x = Math.round(obj.position.x * PX_PER_UNIT + SLIDE_WIDTH / 2 - el.transform.scale.x / 2);
  const y = Math.round(-obj.position.y * PX_PER_UNIT + SLIDE_HEIGHT / 2 - el.transform.scale.y / 2);
  const z = Math.round(obj.position.z * PX_PER_UNIT);
  return { x, y, z };
}

function fromWorldCenter(center: Vector3, width: number, height: number) {
  return {
    x: Math.round(center.x * PX_PER_UNIT + SLIDE_WIDTH / 2 - width / 2),
    y: Math.round(-center.y * PX_PER_UNIT + SLIDE_HEIGHT / 2 - height / 2),
  };
}

function setPointerCapture(e: ThreeEvent<PointerEvent>) {
  if (e.target instanceof Element) e.target.setPointerCapture(e.pointerId);
}

function releasePointerCapture(e: ThreeEvent<PointerEvent>) {
  if (e.target instanceof Element && e.target.hasPointerCapture(e.pointerId)) {
    e.target.releasePointerCapture(e.pointerId);
  }
}

function usePlaneDrag<T extends Object3D>(
  ref: { current: T | null },
  element: SlideElement,
  enabled: boolean,
) {
  const dragState = useRef<PlaneDragState | null>(null);
  const plane = useMemo(() => new Plane(), []);
  const point = useMemo(() => new Vector3(), []);

  function pointerOnObjectZ(e: ThreeEvent<PointerEvent>, z: number) {
    plane.set(new Vector3(0, 0, 1), -z);
    return e.ray.intersectPlane(plane, point);
  }

  return {
    onPointerDown(e: ThreeEvent<PointerEvent>) {
      if (!enabled || e.button !== 0 || !ref.current) return;
      e.stopPropagation();
      editorActions.selectElement(element.id);

      const hit = pointerOnObjectZ(e, ref.current.position.z);
      if (!hit) return;

      dragState.current = {
        pointerId: e.pointerId,
        offset: ref.current.position.clone().sub(hit),
        moved: false,
      };
      setPointerCapture(e);
    },
    onPointerMove(e: ThreeEvent<PointerEvent>) {
      const state = dragState.current;
      if (!state || state.pointerId !== e.pointerId || !ref.current) return;
      e.stopPropagation();

      const hit = pointerOnObjectZ(e, ref.current.position.z);
      if (!hit) return;

      const next = hit.add(state.offset);
      if (next.distanceToSquared(ref.current.position) > 0.000001) state.moved = true;
      ref.current.position.set(next.x, next.y, ref.current.position.z);
    },
    onPointerUp(e: ThreeEvent<PointerEvent>) {
      const state = dragState.current;
      if (!state || state.pointerId !== e.pointerId || !ref.current) return;
      e.stopPropagation();
      dragState.current = null;
      releasePointerCapture(e);

      if (!state.moved) return;
      const next = fromWorldPosition(element, ref.current);
      ref.current.position.z = toWorldRect(element, 0).z;
      if (next.x !== element.transform.position.x || next.y !== element.transform.position.y) {
        editorActions.moveElement(element.id, { x: next.x, y: next.y });
      }
    },
    onPointerCancel(e: ThreeEvent<PointerEvent>) {
      const state = dragState.current;
      if (!state || state.pointerId !== e.pointerId) return;
      dragState.current = null;
      releasePointerCapture(e);
    },
  };
}

export function SceneEditor({ slide, mode, selectedId }: Props) {
  const [tool, setTool] = useState<TransformTool>("move");

  useEffect(() => {
    if (mode === "depth") setTool("move");
  }, [mode]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg bg-white">
      <Canvas
        gl={{ antialias: true }}
        dpr={[1, 2]}
        onPointerMissed={() => editorActions.selectElement(null)}
      >
        <color attach="background" args={["#ffffff"]} />
        <SceneCamera mode={mode} />
        <ambientLight intensity={0.6} />
        <directionalLight
          position={[5, 8, 8]}
          intensity={0.9}
        />
        <EditorScene slide={slide} mode={mode} selectedId={selectedId} tool={tool} />
      </Canvas>

      <div className="pointer-events-none absolute left-4 top-4 rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-slate-700">
        {mode === "plane" ? "平面編集 (R3F)" : "奥行き編集 (R3F)"}
      </div>

      {mode === "plane" && (
        <div className="absolute right-4 top-4 flex overflow-hidden rounded-md border border-slate-200 bg-white/90 text-xs">
          {(["move", "scale", "rotate"] as const).map((next) => (
            <button
              key={next}
              type="button"
              className={`px-3 py-1.5 ${
                tool === next ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
              onClick={() => setTool(next)}
            >
              {next === "move" ? "移動" : next === "scale" ? "拡縮" : "回転"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SceneCamera({ mode }: { mode: EditorMode }) {
  const { size } = useThree();
  const zoom = Math.min(size.width / (SLIDE_W + 1), size.height / (SLIDE_H + 1));

  if (mode === "plane") {
    return <OrthographicCamera makeDefault position={[0, 0, 20]} zoom={zoom} near={0.1} far={100} />;
  }
  return (
    <PerspectiveCamera makeDefault position={[0, 2.5, 14.5]} fov={45} near={0.05} far={200} />
  );
}

function EditorScene({
  slide,
  mode,
  selectedId,
  tool,
}: {
  slide: Slide;
  mode: EditorMode;
  selectedId: string | null;
  tool: TransformTool;
}) {
  const registry = useRef(new Map<string, Object3D>());
  const scaleSession = useRef<ScaleSession | null>(null);
  const [target, setTarget] = useState<Object3D | null>(null);
  const [orbitEnabled, setOrbitEnabled] = useState(true);

  useEffect(() => {
    if (!selectedId) {
      setTarget(null);
      return;
    }
    setTarget(registry.current.get(selectedId) ?? null);
  }, [selectedId, slide.content.elements]);

  const sortedElements = useMemo(() => {
    return [...slide.content.elements].sort((a, b) => {
      if (a.type === "model" && b.type !== "model") return 1;
      if (a.type !== "model" && b.type === "model") return -1;
      return a.transform.position.z - b.transform.position.z;
    });
  }, [slide.content.elements]);

  function register(id: string, obj: Object3D | null) {
    if (obj) registry.current.set(id, obj);
    else registry.current.delete(id);
  }

  const selected = selectedId ? slide.content.elements.find((el) => el.id === selectedId) : null;
  const transformMode = mode === "depth" ? "translate" : tool === "move" ? "translate" : tool;

  return (
    <>
      <SlideStage background={slide.content.background} mode={mode} />
      {mode === "depth" && (
        <>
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
          />
        </>
      )}

      {sortedElements.map((el, idx) => (
        <ElementRenderer
          key={el.id}
          element={el}
          orderIndex={idx}
          dragEnabled={mode === "plane" && tool === "move"}
          selected={el.id === selectedId}
          register={(obj) => register(el.id, obj)}
        />
      ))}

      {target && selected && (
        <TransformControls
          object={target}
          mode={transformMode}
          showX={mode === "plane"}
          showY={mode === "plane"}
          showZ={mode === "depth"}
          onMouseDown={() => {
            setOrbitEnabled(false);
            if (mode === "plane" && tool === "scale") {
              scaleSession.current = {
                elementId: selected.id,
                transform: {
                  position: { ...selected.transform.position },
                  rotation: { ...selected.transform.rotation },
                  scale: { ...selected.transform.scale },
                },
                fontSize: selected.type === "text" ? selected.fontSize : null,
              };
            }
          }}
          onMouseUp={() => {
            setOrbitEnabled(true);
            const session = scaleSession.current;
            scaleSession.current = null;
            if (!session || !target || !selected || selected.id !== session.elementId) return;

            const width = Math.max(
              MIN_ELEMENT_SIZE,
              Math.round(session.transform.scale.x * Math.abs(target.scale.x)),
            );
            const height = Math.max(
              MIN_ELEMENT_SIZE,
              Math.round(session.transform.scale.y * Math.abs(target.scale.y)),
            );
            const position = fromWorldCenter(target.position, width, height);
            const textFontSize =
              session.fontSize !== null
                ? Math.max(
                    1,
                    Math.round(
                      session.fontSize *
                        Math.max(
                          width / Math.max(1, session.transform.scale.x),
                          height / Math.max(1, session.transform.scale.y),
                        ),
                    ),
                  )
                : null;
            target.scale.set(1, 1, 1);

            if (
              width === session.transform.scale.x &&
              height === session.transform.scale.y &&
              position.x === session.transform.position.x &&
              position.y === session.transform.position.y &&
              (textFontSize === null || textFontSize === session.fontSize)
            ) {
              return;
            }

            editorActions.updateElement(selected.id, {
              ...(textFontSize === null ? {} : { fontSize: textFontSize }),
              transform: {
                ...session.transform,
                position: { ...session.transform.position, ...position },
                scale: { ...session.transform.scale, x: width, y: height },
              },
            } as Partial<SlideElement>);
          }}
          onObjectChange={() => {
            if (mode === "depth") {
              const base = toWorldRect(selected, 0);
              target.position.x = base.x;
              target.position.y = base.y;
              const z = Math.round(target.position.z * PX_PER_UNIT);
              if (z !== selected.transform.position.z) editorActions.moveElement(selected.id, { z });
              return;
            }

            if (tool === "move") {
              const next = fromWorldPosition(selected, target);
              target.position.z = toWorldRect(selected, 0).z;
              if (
                next.x !== selected.transform.position.x ||
                next.y !== selected.transform.position.y
              ) {
                editorActions.moveElement(selected.id, { x: next.x, y: next.y });
              }
            } else if (tool === "scale") {
              return;
            } else {
              const z = Math.round(MathUtils.radToDeg(target.rotation.z));
              const normalized = ((z % 360) + 360) % 360;
              const next = normalized > 180 ? normalized - 360 : normalized;
              if (next !== selected.transform.rotation.z) {
                editorActions.rotateElement(selected.id, { z: next });
              }
            }
          }}
        />
      )}

      {mode === "depth" && (
        <OrbitControls
          enabled={orbitEnabled}
          enablePan
          minDistance={6}
          maxDistance={40}
          minPolarAngle={0.3}
          maxPolarAngle={Math.PI / 2 + 0.1}
        />
      )}
    </>
  );
}

function SlideStage({ background, mode }: { background: string; mode: EditorMode }) {
  return (
    <mesh position={[0, 0, -0.01]} onClick={() => editorActions.selectElement(null)}>
      <planeGeometry args={[SLIDE_W, SLIDE_H]} />
      <meshBasicMaterial color={background} side={DoubleSide} depthWrite={mode !== "depth"} />
    </mesh>
  );
}

function Floor() {
  return (
    <mesh position={[0, -SLIDE_H / 2 - 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[30, 30]} />
      <meshStandardMaterial color="#eef0f5" />
    </mesh>
  );
}

function ElementRenderer({
  element,
  orderIndex,
  dragEnabled,
  selected,
  register,
}: {
  element: SlideElement;
  orderIndex: number;
  dragEnabled: boolean;
  selected: boolean;
  register: (obj: Object3D | null) => void;
}) {
  const world = useMemo(() => toWorldRect(element, orderIndex * 0.003), [element, orderIndex]);

  if (element.type === "model") {
    if (!element.src) return null;
    return (
      <Suspense fallback={null}>
        <ModelElementMesh
          element={element}
          world={world}
          dragEnabled={dragEnabled}
          selected={selected}
          register={register}
        />
      </Suspense>
    );
  }

  if (element.type === "image" && element.src) {
    return (
      <ImageElementMesh
        element={element}
        world={world}
        dragEnabled={dragEnabled}
        selected={selected}
        register={register}
      />
    );
  }

  return (
    <PlanarElementMesh
      element={element}
      world={world}
      dragEnabled={dragEnabled}
      selected={selected}
      register={register}
    />
  );
}

function PlanarElementMesh({
  element,
  world,
  dragEnabled,
  selected,
  register,
}: {
  element: Exclude<SlideElement, ModelElement>;
  world: WorldRect;
  dragEnabled: boolean;
  selected: boolean;
  register: (obj: Object3D | null) => void;
}) {
  const meshRef = useRef<Mesh | null>(null);
  const dragHandlers = usePlaneDrag(meshRef, element, dragEnabled);
  const texture = useMemo(() => {
    if (element.type === "text") return buildTextTexture(element);
    if (element.type === "shape") return buildShapeTexture(element);
    return buildPlaceholderTexture();
  }, [element]);

  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    register(meshRef.current);
    return () => register(null);
  }, [register]);

  return (
    <mesh
      ref={meshRef}
      position={[world.x, world.y, world.z]}
      rotation={[0, 0, MathUtils.degToRad(element.transform.rotation.z)]}
      {...dragHandlers}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        editorActions.selectElement(element.id);
      }}
    >
      <planeGeometry args={[world.w, world.h]} />
      <meshStandardMaterial transparent side={DoubleSide} map={texture} />
      {selected && <SelectionPlane width={world.w} height={world.h} />}
    </mesh>
  );
}

function ImageElementMesh({
  element,
  world,
  dragEnabled,
  selected,
  register,
}: {
  element: Extract<SlideElement, { type: "image" }>;
  world: WorldRect;
  dragEnabled: boolean;
  selected: boolean;
  register: (obj: Object3D | null) => void;
}) {
  const meshRef = useRef<Mesh | null>(null);
  const dragHandlers = usePlaneDrag(meshRef, element, dragEnabled);
  const texture = useTexture(element.src ?? "");
  texture.colorSpace = SRGBColorSpace;

  useEffect(() => {
    register(meshRef.current);
    return () => register(null);
  }, [register]);

  return (
    <mesh
      ref={meshRef}
      position={[world.x, world.y, world.z]}
      rotation={[0, 0, MathUtils.degToRad(element.transform.rotation.z)]}
      {...dragHandlers}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        editorActions.selectElement(element.id);
      }}
    >
      <planeGeometry args={[world.w, world.h]} />
      <meshStandardMaterial transparent side={DoubleSide} map={texture} />
      {selected && <SelectionPlane width={world.w} height={world.h} />}
    </mesh>
  );
}

function SelectionPlane({ width, height }: { width: number; height: number }) {
  return (
    <mesh position={[0, 0, 0.004]}>
      <planeGeometry args={[width + 0.04, height + 0.04]} />
      <meshBasicMaterial color="#0ea5e9" wireframe transparent opacity={0.75} />
    </mesh>
  );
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
  return asTexture(canvas);
}

function buildShapeTexture(el: ShapeElement): CanvasTexture {
  const w = Math.max(64, Math.round(el.transform.scale.x * 2));
  const h = Math.max(64, Math.round(el.transform.scale.y * 2));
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
    if (el.strokeWidth > 0) {
      ctx.strokeStyle = el.strokeColor;
      ctx.lineWidth = el.strokeWidth * 2;
      ctx.strokeRect(0, 0, w, h);
    }
  }
  return asTexture(canvas);
}

function buildPlaceholderTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#cbd5e1";
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("画像なし", canvas.width / 2, canvas.height / 2);
  }
  return asTexture(canvas);
}

function asTexture(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function ModelElementMesh({
  element,
  world,
  dragEnabled,
  selected,
  register,
}: {
  element: ModelElement;
  world: WorldRect;
  dragEnabled: boolean;
  selected: boolean;
  register: (obj: Object3D | null) => void;
}) {
  const groupRef = useRef<Object3D | null>(null);
  const dragHandlers = usePlaneDrag(groupRef, element, dragEnabled);
  const fbx = useFBX(element.src ?? "");
  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(fbx);
    const size = new Vector3();
    box.getSize(size);
    const center = new Vector3();
    box.getCenter(center);
    const targetMax = Math.max(0.5, Math.min(world.w, world.h) * 0.95);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    return { center, scale: targetMax / maxDim };
  }, [fbx, world.w, world.h]);

  useEffect(() => {
    register(groupRef.current);
    return () => register(null);
  }, [register]);

  const rot = element.transform.rotation;

  return (
    <group
      ref={groupRef}
      position={[world.x, world.y, world.z]}
      {...dragHandlers}
      onClick={(e) => {
        e.stopPropagation();
        editorActions.selectElement(element.id);
      }}
    >
      <group
        scale={scale}
        rotation={[MathUtils.degToRad(rot.x), MathUtils.degToRad(rot.y), MathUtils.degToRad(rot.z)]}
      >
        <Clone object={fbx} position={[-center.x, -center.y, -center.z]} />
      </group>
      {selected && (
        <mesh>
          <boxGeometry args={[world.w, world.h, Math.max(world.w, world.h) * 0.05]} />
          <meshBasicMaterial color="#0ea5e9" wireframe transparent opacity={0.5} />
        </mesh>
      )}
    </group>
  );
}
