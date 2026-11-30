import { authConfig } from './auth.config';
import type { Request } from 'express';

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function parseOriginOrReferer(req?: Request): URL | null {
  if (!req?.headers) return null;
  const raw = (req.headers.origin as string) || (req.headers.referer as string) || '';
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function cleanHostname(raw: string | undefined): string {
  if (!raw) return '';
  return raw.split(',')[0].trim().split(':')[0].toLowerCase();
}

function isLocalHost(h: string): boolean {
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
}

export function cookieOptions(maxAgeMs: number, req?: Request) {
  let domain = authConfig.cookieDomain;
  const originUrl = parseOriginOrReferer(req);

  // Tự động thích ứng theo host thực tế của trình duyệt:
  // Khi request đi qua Next.js rewrite (/api/auth/login -> 127.0.0.1:8075), req.headers.host bị đổi
  // thành 127.0.0.1:8075. Ưu tiên x-client-host / x-forwarded-host / origin / referer để luôn lấy đúng
  // tên miền trình duyệt đang mở (vd: bookonwardticket.net, dpboss.pet, mmo-coin.com).
  if (req?.headers) {
    const clientHost = cleanHostname(req.headers['x-client-host'] as string);
    const xfHost = cleanHostname(req.headers['x-forwarded-host'] as string);
    const originHost = originUrl ? originUrl.hostname.toLowerCase() : '';
    const directHost = cleanHostname(req.headers.host);

    const candidates = [clientHost, xfHost, originHost, directHost].filter(Boolean);
    const nonLocal = candidates.find((h) => !isLocalHost(h));
    const host = nonLocal || candidates[0] || '';

    if (host) {
      if (isLocalHost(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        domain = undefined; // Host-only cho local dev hoặc truy cập trực tiếp bằng IP
      } else {
        const rootDomain = domain ? domain.replace(/^\./, '').toLowerCase() : '';
        if (!rootDomain || !(host === rootDomain || host.endsWith('.' + rootDomain))) {
          const parts = host.split('.');
          if (parts.length >= 2) {
            domain = '.' + parts.slice(-2).join('.');
          } else {
            domain = undefined;
          }
        }
      }
    }
  }

  // Xác định đúng giao thức thực tế của trình duyệt (http vs https):
  // Trước đây dùng `|| authConfig.secureCookie` ở cuối khiến khi APP_BASE_URL=https://mmo-coin.com
  // thì isHttps LUÔN = true kể cả khi người dùng vào domain mới qua http://bookonwardticket.net,
  // làm trình duyệt từ chối lưu/gửi cookie có cờ Secure trên kết nối HTTP.
  let isHttps: boolean | undefined;
  if (req?.headers) {
    const clientProto = cleanHostname(req.headers['x-client-proto'] as string).replace(/:$/, '');
    if (clientProto === 'https' || clientProto === 'http') {
      isHttps = clientProto === 'https';
    } else if (originUrl?.protocol === 'https:' || originUrl?.protocol === 'http:') {
      isHttps = originUrl.protocol === 'https:';
    } else if (typeof req.headers['cf-visitor'] === 'string') {
      if (req.headers['cf-visitor'].includes('"https"')) isHttps = true;
      else if (req.headers['cf-visitor'].includes('"http"')) isHttps = false;
    }
    if (isHttps === undefined && typeof req.headers['x-forwarded-proto'] === 'string') {
      const xfp = req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase();
      if (xfp === 'https' || xfp === 'http') isHttps = xfp === 'https';
    }
    if (isHttps === undefined && req.secure) {
      isHttps = true;
    }
  }
  if (isHttps === undefined) {
    isHttps = authConfig.secureCookie;
  }

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeMs,
    ...(domain ? { domain } : {}),
  };
}
