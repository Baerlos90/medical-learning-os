/** Richiede storage persistente: il browser non cancellerà IndexedDB sotto pressione di spazio. */
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function isPersisted(): Promise<boolean | null> {
  return navigator.storage?.persisted ? navigator.storage.persisted() : null;
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}

/** Download file; su iOS/Android usa il foglio di condivisione se disponibile ("Salva in File"). */
export async function saveFile(filename: string, text: string, mime: string, preferShare = false): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([text], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (preferShare && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: filename });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export const canShareFiles = () =>
  typeof navigator !== 'undefined' &&
  !!navigator.canShare?.({ files: [new File(['x'], 'x.json', { type: 'application/json' })] });
