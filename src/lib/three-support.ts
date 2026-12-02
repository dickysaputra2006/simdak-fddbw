export interface ThreeEnvironmentSnapshot {
  viewportWidth: number;
  prefersReducedMotion: boolean;
  hardwareConcurrency: number;
  webglAvailable: boolean;
}

export interface HeroPointerStore {
  x: number;
  y: number;
  set: (x: number, y: number) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createHeroPointerStore(): HeroPointerStore {
  const listeners = new Set<() => void>();
  const store: HeroPointerStore = {
    x: 0,
    y: 0,
    set(nextX: number, nextY: number) {
      store.x = nextX;
      store.y = nextY;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return store;
}

let cachedWebGLSupport: boolean | null = null;

export function resetWebGLSupportCache(): void {
  cachedWebGLSupport = null;
}

/**
 * Menentukan apakah kanvas 3D WebGL (React Three Fiber) boleh diaktifkan pada Hero Banner
 * berdasarkan kemampuan perangkat dan preferensi aksesibilitas pengguna:
 * - Nonaktif (pakai fallback SVG) bila prefers-reduced-motion: reduce
 * - Nonaktif bila WebGL tidak tersedia
 * - Nonaktif pada seluruh tampilan mobile (< 768 px)
 * - Nonaktif pada layar < 1024 px dengan navigator.hardwareConcurrency <= 4
 */
export function shouldEnableHero3D(env: ThreeEnvironmentSnapshot): boolean {
  if (env.prefersReducedMotion) {
    return false;
  }
  if (!env.webglAvailable) {
    return false;
  }
  if (env.viewportWidth < 768) {
    return false;
  }
  if (env.viewportWidth < 1024 && env.hardwareConcurrency <= 4) {
    return false;
  }
  return true;
}

/**
 * Memeriksa dukungan WebGL pada peramban secara aman dengan cache per sesi
 * dan langsung melepas konteks uji agar tidak menghabiskan kuota konteks WebGL GPU.
 */
export function detectWebGLSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (cachedWebGLSupport !== null) {
    return cachedWebGLSupport;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    const supported = Boolean(gl && "getParameter" in gl);
    if (gl && "getExtension" in gl) {
      const loseCtx = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
      loseCtx?.loseContext();
    }
    cachedWebGLSupport = supported;
    return supported;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

/**
 * Mendeteksi apakah aplikasi berjalan di dalam shell native Capacitor (Android/iOS WebView)
 * sehingga adegan 3D berat dinonaktifkan demi efisiensi baterai dan memori perangkat.
 */
export function isCapacitorNativeShell(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/**
 * Membaca kondisi peramban saat ini untuk keputusan aktivasi Hero 3D.
 */
export function readBrowserThreeEnvironment(): ThreeEnvironmentSnapshot {
  if (typeof window === "undefined") {
    return {
      viewportWidth: 0,
      prefersReducedMotion: true,
      hardwareConcurrency: 1,
      webglAvailable: false,
    };
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hardwareConcurrency =
    typeof navigator !== "undefined" && typeof navigator.hardwareConcurrency === "number"
      ? navigator.hardwareConcurrency
      : 4;
  const webglAvailable = isCapacitorNativeShell() ? false : detectWebGLSupport();

  return {
    viewportWidth: window.innerWidth,
    prefersReducedMotion,
    hardwareConcurrency,
    webglAvailable,
  };
}
