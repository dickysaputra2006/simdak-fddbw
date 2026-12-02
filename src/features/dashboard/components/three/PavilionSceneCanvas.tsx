"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";
import type { HeroPointerStore } from "@/lib/three-support";

const MAX_YAW_RAD = (6 * Math.PI) / 180; // Batas rotasi horizontal maksimal +-6 derajat
const MAX_PITCH_RAD = (4 * Math.PI) / 180;
const BASE_ROTATION_X = 0.08;
const BASE_ROTATION_Y = -0.18;

const CANVAS_DPR: [number, number] = [1, 1.5];
const CANVAS_CAMERA = { position: [0, 0.55, 4.35] as [number, number, number], fov: 32 };
const CANVAS_GL = { alpha: true, antialias: true, powerPreference: "low-power" as const };
const GROUP_POSITION: [number, number, number] = [0.35, -0.52, 0];
const PILLAR_POSITIONS = [-1.12, -0.7, -0.3, 0.3, 0.7, 1.12] as const;
const LIGHT_POS_MAIN: [number, number, number] = [3.5, 5, 4];
const LIGHT_POS_FILL: [number, number, number] = [-3, 2, -2];

export interface PavilionSceneCanvasProps {
  pointerStore: HeroPointerStore;
  active: boolean;
  onContextLost?: () => void;
}

interface ProceduralPavilionProps {
  pointerStore: HeroPointerStore;
}

function ContextLossGuard({ onContextLost }: { onContextLost?: () => void }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const dom = gl.domElement;
    const handleLost = (event: Event) => {
      event.preventDefault();
      onContextLost?.();
    };
    dom.addEventListener("webglcontextlost", handleLost);
    return () => dom.removeEventListener("webglcontextlost", handleLost);
  }, [gl, onContextLost]);

  return null;
}

function ProceduralPavilionMesh({ pointerStore }: ProceduralPavilionProps) {
  const groupRef = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    groupRef.current?.rotation.set(BASE_ROTATION_X, BASE_ROTATION_Y, 0);
  }, []);

  useEffect(() => {
    return pointerStore.subscribe(() => invalidate());
  }, [pointerStore, invalidate]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) {
      return;
    }

    const targetRotationY = BASE_ROTATION_Y + pointerStore.x * MAX_YAW_RAD;
    const targetRotationX = BASE_ROTATION_X + pointerStore.y * MAX_PITCH_RAD;

    const damping = Math.min(1, delta * 9);
    const nextY = group.rotation.y + (targetRotationY - group.rotation.y) * damping;
    const nextX = group.rotation.x + (targetRotationX - group.rotation.x) * damping;

    group.rotation.y = nextY;
    group.rotation.x = nextX;

    if (Math.abs(targetRotationY - nextY) > 0.0008 || Math.abs(targetRotationX - nextX) > 0.0008) {
      invalidate();
    }
  });

  return (
    <group ref={groupRef} scale={0.78} position={GROUP_POSITION}>
      {/* Podium dasar bertingkat (kotak prosedural) */}
      <mesh position={[0, -0.32, 0]}>
        <boxGeometry args={[3.5, 0.16, 1.7]} />
        <meshStandardMaterial color="#073526" roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, -0.21, 0]}>
        <boxGeometry args={[3.15, 0.06, 1.45]} />
        <meshStandardMaterial color="#EAB308" roughness={0.35} metalness={0.55} />
      </mesh>

      {/* Badan gedung utama (top y=0.46 pas di bawah alas atap tingkat 1 tanpa menembus bidang atap) */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[2.32, 0.64, 1.06]} />
        <meshStandardMaterial color="#0B4F3A" roughness={0.6} metalness={0.1} />
      </mesh>

      {/* Deretan silinder pilar depan */}
      {PILLAR_POSITIONS.map((xPos) => (
        <mesh key={xPos} position={[xPos, 0.14, 0.57]}>
          <cylinderGeometry args={[0.052, 0.062, 0.64, 12]} />
          <meshStandardMaterial color="#DCF5EA" roughness={0.45} metalness={0.15} />
        </mesh>
      ))}

      {/* Atap tingkat 1 (limas segiempat prosedural, alas y=0.46) */}
      <mesh position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[2.15, 0.52, 4]} />
        <meshStandardMaterial color="#146C4E" roughness={0.5} metalness={0.2} />
      </mesh>

      {/* Leher atap tingkat 2 */}
      <mesh position={[0, 0.96, 0]}>
        <boxGeometry args={[1.45, 0.22, 0.78]} />
        <meshStandardMaterial color="#0B4F3A" roughness={0.55} metalness={0.15} />
      </mesh>

      {/* Atap tingkat 2 (limas segiempat) */}
      <mesh position={[0, 1.26, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.55, 0.44, 4]} />
        <meshStandardMaterial color="#177958" roughness={0.45} metalness={0.22} />
      </mesh>

      {/* Atap tingkat 3 (puncak limas + mahkota emas) */}
      <mesh position={[0, 1.64, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.98, 0.38, 4]} />
        <meshStandardMaterial color="#146C4E" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0, 1.92, 0]}>
        <cylinderGeometry args={[0.03, 0.06, 0.28, 10]} />
        <meshStandardMaterial color="#EAB308" roughness={0.25} metalness={0.75} />
      </mesh>
    </group>
  );
}

/**
 * Kanvas React Three Fiber untuk ilustrasi 3D ringan pada spanduk Program Studi.
 * - dpr dibatasi [1, 1.5]
 * - frameloop="demand" (atau "never" ketika tab/hero tidak terlihat) agar hemat baterai & GPU
 */
export default function PavilionSceneCanvas({
  pointerStore,
  active,
  onContextLost,
}: PavilionSceneCanvasProps) {
  return (
    <Canvas
      dpr={CANVAS_DPR}
      frameloop={active ? "demand" : "never"}
      camera={CANVAS_CAMERA}
      gl={CANVAS_GL}
      className="pointer-events-none h-full w-full"
    >
      <ContextLossGuard onContextLost={onContextLost} />
      <ambientLight intensity={1.35} />
      <directionalLight position={LIGHT_POS_MAIN} intensity={1.8} color="#FFFBEB" />
      <directionalLight position={LIGHT_POS_FILL} intensity={0.75} color="#DCF5EA" />
      <ProceduralPavilionMesh pointerStore={pointerStore} />
    </Canvas>
  );
}
