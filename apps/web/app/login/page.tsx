'use client';
import { useState } from 'react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const nextUrl = () => {
    if (typeof window === 'undefined') return '/home';
    const n = new URLSearchParams(window.location.search).get('next');
    // Chỉ nhận đường dẫn NỘI BỘ. Kiểm bằng startsWith('/') && !startsWith('//') là KHÔNG đủ: "/\evil.com"
    // qua được cả hai (ký tự thứ 2 là '\'), mà trình duyệt coi "/\" như "//" → điều hướng ra evil.com
    // (open redirect, audit 2026-08-18). Phân giải qua new URL rồi đòi origin PHẢI trùng — cách chắc chắn.
    if (!n) return '/home';
    try {
      const u = new URL(n, window.location.origin);
      return u.origin === window.location.origin ? u.pathname + u.search + u.hash : '/home';
    } catch {
      return '/home';
    }
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true); setErr('');
    try {
      const clientHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (typeof window !== 'undefined') {
        clientHeaders['X-Client-Host'] = window.location.hostname;
        clientHeaders['X-Client-Proto'] = window.location.protocol.replace(':', '');
      }
      const r = await fetch('/api/auth/login', { method: 'POST', headers: clientHeaders, body: JSON.stringify({ email, password: pw }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        // Khách (role user) → thẳng công cụ Shopify (gated); staff → next/'/home'.
        if (data?.user?.role === 'user') { window.location.href = '/shophuntershopify'; return; }
        window.location.href = nextUrl();
        return;
      }
      setErr(data?.message || 'Email hoặc mật khẩu không đúng');
    } catch { setErr('Lỗi kết nối'); }
    setLoading(false);
  };

  const forgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true); setErr(''); setMsg('');
    try {
      await fetch('/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      setMsg('Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi.');
    } catch { setErr('Lỗi kết nối'); }
    setLoading(false);
  };

  const inputStyle = { padding: '11px 12px', borderRadius: 9, border: '1px solid #d1d5db', fontSize: 15, outline: 'none' } as const;
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f6f8', fontFamily: 'system-ui, sans-serif' }}>
      <form onSubmit={mode === 'login' ? login : forgot} style={{ width: 340, background: '#fff', padding: 28, borderRadius: 14, boxShadow: '0 8px 30px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 22, fontWeight: 700, textAlign: 'center' }}>Ads <span style={{ color: '#16a34a' }}>Spy</span></div>
        <div style={{ fontSize: 13, color: '#6b7280', textAlign: 'center', marginTop: -6 }}>{mode === 'login' ? 'Đăng nhập' : 'Đặt lại mật khẩu'}</div>
        <input type="email" value={email} autoFocus placeholder="Email" onChange={(e) => { setEmail(e.target.value); setErr(''); }} style={inputStyle} />
        {mode === 'login' && (
          <div style={{ position: 'relative', display: 'flex' }}>
            <input type={showPw ? 'text' : 'password'} value={pw} placeholder="Mật khẩu" onChange={(e) => { setPw(e.target.value); setErr(''); }} style={{ ...inputStyle, flex: 1, paddingRight: 42 }} />
            <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} title={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              style={{ position: 'absolute', right: 4, top: 0, bottom: 0, display: 'flex', alignItems: 'center', padding: '0 8px', background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}>
              {showPw ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
              )}
            </button>
          </div>
        )}
        <button type="submit" disabled={loading} style={{ padding: '11px 12px', borderRadius: 9, border: 'none', background: loading ? '#9ca3af' : '#16a34a', color: '#fff', fontSize: 15, fontWeight: 600, cursor: loading ? 'default' : 'pointer' }}>
          {loading ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : 'Gửi liên kết đặt lại'}
        </button>
        {/* TODO(saas): tạm ẩn Đăng nhập bằng Google — OAuth chưa xong, phát triển sau */}
        {err && <div style={{ color: '#e0384f', fontSize: 13, textAlign: 'center' }}>{err}</div>}
        {msg && <div style={{ color: '#16a34a', fontSize: 13, textAlign: 'center' }}>{msg}</div>}
        {/* TODO(saas): tạm ẩn "Quên mật khẩu?" + "Đăng ký" — phát triển sau (giữ hàm forgot() + mode để bật lại) */}
      </form>
    </div>
  );
}
