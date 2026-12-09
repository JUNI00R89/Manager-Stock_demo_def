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

/**
 * True when the page opens as an app, also the web app installed from the browser (full screen, or
 * «Agregar a inicio» on iPhone): there the landing page makes no sense and the app opens on the login.
 */
export function opensAsApp(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    isInstalledApp() ||
    nav.standalone === true ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
  );
}
