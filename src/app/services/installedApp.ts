/**
 * True inside an installed app (Electron or the Android app), where the public landing page makes no sense:
 * the app opens on the login. Both always work against the server.
 */
export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    managerStockDesktop?: { isDesktop?: boolean };
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return Boolean(win.managerStockDesktop?.isDesktop || win.Capacitor?.isNativePlatform?.());
}
