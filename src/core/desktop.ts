/** Ponte esposto dalla versione desktop (Electron, desktop/preload.cjs). Assente nel browser. */
export interface DesktopBridge {
  isDesktop: true;
  info(): Promise<{ version: string; dataDir: string; portableData: boolean; platform: string }>;
  backupGet(): Promise<string | null>;
  backupChoose(): Promise<string | null>;
  backupClear(): Promise<boolean>;
  backupList(): Promise<string[]>;
  backupWrite(name: string, text: string): Promise<boolean>;
  backupRemove(name: string): Promise<boolean>;
  openDataDir(): Promise<string>;
  openBackupDir(): Promise<string>;
  onBeforeClose(cb: () => Promise<unknown>): void;
}

declare global {
  interface Window {
    mlosDesktop?: DesktopBridge;
  }
}

export const getDesktop = (): DesktopBridge | null => (typeof window !== 'undefined' && window.mlosDesktop) || null;
export const isDesktop = () => !!getDesktop();
