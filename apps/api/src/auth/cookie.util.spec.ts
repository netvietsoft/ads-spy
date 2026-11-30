import { cookieOptions, parseCookies } from './cookie.util';
import { authConfig } from './auth.config';

describe('parseCookies', () => {
  it('parse nhiều cookie', () => {
    expect(parseCookies('a=1; b=2')).toEqual({ a: '1', b: '2' });
  });
  it('giải mã URL-encoded', () => {
    expect(parseCookies('t=a%20b')).toEqual({ t: 'a b' });
  });
  it('rỗng khi không có header', () => {
    expect(parseCookies(undefined)).toEqual({});
  });
});

describe('cookieOptions', () => {
  const origDomain = authConfig.cookieDomain;
  const origBaseUrl = process.env.APP_BASE_URL;

  beforeEach(() => {
    authConfig.cookieDomain = '.mmo-coin.com';
    process.env.APP_BASE_URL = 'https://mmo-coin.com';
  });

  afterEach(() => {
    authConfig.cookieDomain = origDomain;
    process.env.APP_BASE_URL = origBaseUrl;
  });

  it('tự động đổi domain sang .bookonwardticket.net và tắt secure khi truy cập qua http://bookonwardticket.net (kể cả qua Next rewrite host=127.0.0.1:8075)', () => {
    const req: any = {
      headers: {
        host: '127.0.0.1:8075',
        origin: 'http://bookonwardticket.net',
        referer: 'http://bookonwardticket.net/login?next=%2Fl',
        'x-forwarded-proto': 'http',
      },
      secure: false,
    };
    const opts = cookieOptions(60_000, req);
    expect(opts.domain).toBe('.bookonwardticket.net');
    expect(opts.secure).toBe(false);
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe('lax');
  });

  it('bật secure=true khi truy cập qua https://bookonwardticket.net', () => {
    const req: any = {
      headers: {
        host: '127.0.0.1:8075',
        'x-client-host': 'bookonwardticket.net',
        'x-client-proto': 'https',
        origin: 'https://bookonwardticket.net',
      },
      secure: false,
    };
    const opts = cookieOptions(60_000, req);
    expect(opts.domain).toBe('.bookonwardticket.net');
    expect(opts.secure).toBe(true);
  });

  it('giữ secure=true khi Origin là https://mmo-coin.com dù nginx nội bộ cổng 80 gửi x-forwarded-proto=http', () => {
    const req: any = {
      headers: {
        host: '127.0.0.1:8075',
        origin: 'https://mmo-coin.com',
        'x-forwarded-proto': 'http',
      },
      secure: false,
    };
    const opts = cookieOptions(60_000, req);
    expect(opts.domain).toBe('.mmo-coin.com');
    expect(opts.secure).toBe(true);
  });

  it('bỏ domain (host-only) và secure=false trên localhost dev', () => {
    const req: any = {
      headers: {
        host: 'localhost:3100',
        origin: 'http://localhost:3101',
      },
      secure: false,
    };
    const opts = cookieOptions(60_000, req);
    expect(opts.domain).toBeUndefined();
    expect(opts.secure).toBe(false);
  });
});
