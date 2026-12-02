"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PavilionSvgFallback } from "@/features/dashboard/components/three/PavilionSvgFallback";
import {
  readBrowserThreeEnvironment,
  shouldEnableHero3D,
  type HeroPointerStore,
} from "@/lib/three-support";

const DynamicPavilionSceneCanvas = dynamic(
  () => import("@/features/dashboard/components/three/PavilionSceneCanvas"),
  {
    ssr: false,
  },
);

function subscribeHero3DSupport(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  window.addEventListener("resize", onStoreChange, { passive: true });
  motionQuery.addEventListener("change", onStoreChange);
  return () => {
    window.removeEventListener("resize", onStoreChange);
    motionQuery.removeEventListener("change", onStoreChange);
  };
}

function getHero3DSnapshot(): boolean {
  return shouldEnableHero3D(readBrowserThreeEnvironment());
}

function subscribeTabVisibility(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function getTabVisibilitySnapshot(): boolean {
  if (typeof document === "undefined") {
    return true;
  }
  return document.visibilityState === "visible";
}

export interface HeroPavilion3DProps {
  pointerStore: HeroPointerStore;
}

/**
 * Pembungkus adegan 3D prosedural spanduk utama dengan fallback SVG otomatis.
 * Memuat kanvas WebGL secara dinamis setelah konten utama tampil dan menjeda render saat
 * tab tidak terlihat atau hero keluar dari area pandang (IntersectionObserver).
 */
export function HeroPavilion3D({ pointerStore }: HeroPavilion3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const enable3D = useSyncExternalStore(subscribeHero3DSupport, getHero3DSnapshot, () => false);
  const tabVisible = useSyncExternalStore(
    subscribeTabVisibility,
    getTabVisibilitySnapshot,
    () => true,
  );
  const [inViewport, setInViewport] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const show3D = enable3D && !contextLost;

  useEffect(() => {
    const target = containerRef.current;
    if (!target || typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-hero-visual={show3D ? "webgl-3d" : "svg-fallback"}
      className="pointer-events-none absolute inset-y-0 right-0 flex items-end justify-end overflow-hidden"
    >
      {/* Fallback SVG selalu menjadi dasar (dan satu-satunya tampilan saat 3D nonaktif) */}
      <PavilionSvgFallback className={show3D ? "opacity-35" : "opacity-100"} />

      {show3D ? (
        <div className="pointer-events-none absolute inset-y-0 right-2 w-72 sm:w-80 lg:w-96">
          <DynamicPavilionSceneCanvas
            pointerStore={pointerStore}
            active={inViewport && tabVisible}
            onContextLost={() => setContextLost(true)}
          />
        </div>
      ) : null}
    </div>
  );
}
