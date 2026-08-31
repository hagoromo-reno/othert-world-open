import { Request } from 'express';

export interface IpGeoResult {
  lat: number;
  lng: number;
  city?: string;
  region?: string;
  country?: string;
  source: 'gps' | 'ip' | 'fallback';
}

const DEFAULT_FALLBACK_GEO: IpGeoResult = {
  lat: -23.5505,
  lng: -46.6333,
  city: 'São Paulo',
  region: 'São Paulo',
  country: 'Brasil',
  source: 'fallback',
};

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket.remoteAddress || req.ip || '';
}

export async function resolveLocationFromIp(clientIp: string): Promise<IpGeoResult> {
  const isPrivateOrLocal =
    !clientIp ||
    clientIp === '127.0.0.1' ||
    clientIp === '::1' ||
    clientIp.startsWith('192.168.') ||
    clientIp.startsWith('10.') ||
    clientIp.startsWith('172.16.') ||
    clientIp === '::ffff:127.0.0.1';

  try {
    // If local development / private IP, we can ask an external IP API to get public egress IP info
    const url = isPrivateOrLocal
      ? 'http://ip-api.com/json/'
      : `http://ip-api.com/json/${clientIp}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data: any = await response.json();
      if (data && data.status === 'success' && Number.isFinite(data.lat) && Number.isFinite(data.lon)) {
        return {
          lat: data.lat,
          lng: data.lon,
          city: data.city,
          region: data.regionName,
          country: data.country,
          source: 'ip',
        };
      }
    }
  } catch (err) {
    console.warn('[GeoService] Could not resolve IP via primary service:', err);
  }

  // Secondary fallback attempt: ipwho.is
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const response = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(timeoutId);
    if (response.ok) {
      const data: any = await response.json();
      if (data && data.success && Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
        return {
          lat: data.latitude,
          lng: data.longitude,
          city: data.city,
          region: data.region,
          country: data.country,
          source: 'ip',
        };
      }
    }
  } catch {
    // Silent fallback
  }

  return DEFAULT_FALLBACK_GEO;
}
