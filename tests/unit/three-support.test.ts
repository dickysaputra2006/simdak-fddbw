import { describe, expect, it, vi } from "vitest";
import {
  createHeroPointerStore,
  detectWebGLSupport,
  resetWebGLSupportCache,
  shouldEnableHero3D,
} from "@/lib/three-support";

describe("Aturan aktivasi Hero 3D dan fallback SVG (DESIGN_SYSTEM.md §7.5)", () => {
  it("mengaktifkan 3D pada desktop (>= 1024px) dengan WebGL dan tanpa reduced-motion", () => {
    expect(
      shouldEnableHero3D({
        viewportWidth: 1280,
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        webglAvailable: true,
      }),
    ).toBe(true);
  });

  it("menonaktifkan 3D saat prefers-reduced-motion aktif", () => {
    expect(
      shouldEnableHero3D({
        viewportWidth: 1280,
        prefersReducedMotion: true,
        hardwareConcurrency: 16,
        webglAvailable: true,
      }),
    ).toBe(false);
  });

  it("menonaktifkan 3D saat WebGL tidak tersedia", () => {
    expect(
      shouldEnableHero3D({
        viewportWidth: 1280,
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        webglAvailable: false,
      }),
    ).toBe(false);
  });

  it("menonaktifkan 3D pada seluruh tampilan mobile (< 768px)", () => {
    expect(
      shouldEnableHero3D({
        viewportWidth: 390,
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        webglAvailable: true,
      }),
    ).toBe(false);
  });

  it("menonaktifkan 3D pada layar < 1024px jika hardwareConcurrency <= 4", () => {
    expect(
      shouldEnableHero3D({
        viewportWidth: 820,
        prefersReducedMotion: false,
        hardwareConcurrency: 4,
        webglAvailable: true,
      }),
    ).toBe(false);

    expect(
      shouldEnableHero3D({
        viewportWidth: 820,
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        webglAvailable: true,
      }),
    ).toBe(true);
  });

  it("memperbarui posisi pointer 3D melalui HeroPointerStore dan memberi tahu subscriber tanpa re-render React", () => {
    const store = createHeroPointerStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.x).toBe(0);
    expect(store.y).toBe(0);

    store.set(0.75, -0.4);
    expect(store.x).toBe(0.75);
    expect(store.y).toBe(-0.4);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.set(0, 0);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("meng-cache hasil detectWebGLSupport() dan melepas konteks uji setelah pemeriksaan pertama", () => {
    resetWebGLSupportCache();
    const loseContextMock = vi.fn();
    const getContextMock = vi.fn(() => ({
      getParameter: () => "WebGL 2.0",
      getExtension: () => ({ loseContext: loseContextMock }),
    }));
    const createElementSpy = vi.fn(() => ({ getContext: getContextMock }));

    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { createElement: createElementSpy });

    try {
      expect(detectWebGLSupport()).toBe(true);
      expect(detectWebGLSupport()).toBe(true);
      expect(detectWebGLSupport()).toBe(true);

      // Hanya membuat 1 kanvas uji dan langsung melepas konteksnya
      expect(createElementSpy).toHaveBeenCalledTimes(1);
      expect(loseContextMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      resetWebGLSupportCache();
    }
  });
});
