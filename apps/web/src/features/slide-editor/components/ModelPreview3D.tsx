import { Suspense, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useFBX } from "@react-three/drei";
import { Box3, MathUtils, Vector3 } from "three";

interface Props {
  src: string;
  rotation: { x: number; y: number; z: number };
  width: number;
  height: number;
}

const PX_PER_UNIT = 100;

/**
 * 2D 編集モードでも 3D モデル要素を実体として描画する。
 * 各要素ごとに <Canvas> を持つため、WebGL コンテキストの上限 (ブラウザ依存で ~16)
 * を超える数のモデルを 1 画面に置かない運用を前提にする。
 */
export function ModelPreview3D({ src, rotation, width, height }: Props) {
  const heightU = Math.max(0.5, height / PX_PER_UNIT);
  // R3F のデフォルト PerspectiveCamera (fov = 50) で要素高さが視野にぴったり収まる距離
  const fov = 50;
  const cameraZ = heightU / (2 * Math.tan((fov / 2) * (Math.PI / 180)));

  return (
    <Canvas
      camera={{ position: [0, 0, cameraZ], fov }}
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: false }}
      dpr={[1, 2]}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 5, 3]} intensity={0.85} />
      <Suspense fallback={null}>
        <FbxModel src={src} rotationDeg={rotation} width={width} height={height} />
      </Suspense>
      <OrbitControls enablePan={false} enableZoom={false} enableRotate={false} />
    </Canvas>
  );
}

function FbxModel({
  src,
  rotationDeg,
  width,
  height,
}: {
  src: string;
  rotationDeg: { x: number; y: number; z: number };
  width: number;
  height: number;
}) {
  const fbx = useFBX(src);

  // モデル中心を原点に持ってきて短辺ベースで fit させる scale を 1 度だけ計算
  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(fbx);
    const size = new Vector3();
    box.getSize(size);
    const c = new Vector3();
    box.getCenter(c);
    const widthU = Math.max(0.5, width / PX_PER_UNIT);
    const heightU = Math.max(0.5, height / PX_PER_UNIT);
    const targetMax = Math.min(widthU, heightU) * 0.95;
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    return { center: c, scale: targetMax / maxDim };
  }, [fbx, width, height]);

  return (
    <group
      scale={scale}
      rotation={[
        MathUtils.degToRad(rotationDeg.x),
        MathUtils.degToRad(rotationDeg.y),
        MathUtils.degToRad(rotationDeg.z),
      ]}
    >
      <primitive object={fbx} position={[-center.x, -center.y, -center.z]} />
    </group>
  );
}
