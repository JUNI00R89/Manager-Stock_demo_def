import { api, API_ORIGIN } from './dataService';

/** QR impreso: /qr/<code> nunca cambia; el SUPERADMIN cambia a dónde lleva. */
export interface QrLinkRecord {
  code: string;
  destination: string;
  updatedAt: string | null;
}

/** Sin sesión: quien escanea el afiche no ha iniciado sesión. */
export async function getPublicQrDestination(code: string): Promise<string> {
  const response = await fetch(`${API_ORIGIN}/api/public/qr/${encodeURIComponent(code)}`);
  if (!response.ok) throw new Error(`QR ${code}: ${response.status}`);
  const body = (await response.json()) as { destination: string };
  return body.destination;
}

export function leaveTo(url: string) {
  window.location.replace(url);
}

export async function getPlatformQrLinks() {
  return api<QrLinkRecord[]>('/platform/qr-links');
}

export async function updatePlatformQrLink(code: string, destination: string) {
  return api<QrLinkRecord>(`/platform/qr-links/${encodeURIComponent(code)}`, {
    method: 'PUT',
    body: JSON.stringify({ destination }),
  });
}
