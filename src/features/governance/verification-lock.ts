const globalForVerification = globalThis as typeof globalThis & {
  simdakVerificationWrites?: Map<string, Promise<void>>;
};

const pendingWrites = (globalForVerification.simdakVerificationWrites ??= new Map());

/** Mengantrekan pembuatan dokumen per prodi agar dua permintaan bersamaan tidak mendapat ID sama. */
export function withDocumentCreation<T>(prodiId: string, write: () => Promise<T>): Promise<T> {
  return withVerificationWrite(`CREATE:${prodiId.trim()}`, write);
}

export async function withVerificationWrite<T>(docId: string, write: () => Promise<T>): Promise<T> {
  const key = docId.trim().toUpperCase();
  const previous = pendingWrites.get(key);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  pendingWrites.set(key, pending);

  try {
    await previous;
    return await write();
  } finally {
    release();
    if (pendingWrites.get(key) === pending) {
      pendingWrites.delete(key);
    }
  }
}
