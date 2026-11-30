# Bàn giao kỹ thuật: Khắc phục lỗi không đăng nhập được khi đổi/thêm tên miền mới (`http://bookonwardticket.net` / `https://bookonwardticket.net`) (`TASK-073`)

- **Ngày thực hiện**: 2026-11-30
- **Task**: `TASK-073` (`.ai/tasks/done/TASK-073-fix-domain-switch-login-cookie-and-rewrite.json`)
- **Branch**: `fix/TASK-073-domain-switch-login` (đã merge vào `main`)
- **Trạng thái**: **DONE (Quality Gate PASS)**

---

## 1. Nguyên nhân gốc (Root Causes) khiến `http://bookonwardticket.net/login` không đăng nhập được

1. **Cờ `Secure` của cookie phiên `gas_session` bị bật cứng (`secure: true`) trên kết nối `http://`**:
   - Trong `apps/api/src/auth/cookie.util.ts`, biểu thức cũ dùng `|| authConfig.secureCookie` ở cuối. Vì `APP_BASE_URL` trong `ecosystem.config.js` luôn là `https://...`, `isHttps` luôn trả về `true` kể cả khi truy cập qua `http://bookonwardticket.net/login`. Trình duyệt từ chối lưu/gửi cookie có cờ `Secure` trên `http://`, gây vòng lặp đá về `/login?next=%2Fl`.
2. **Mất `Host` gốc khi `/api/auth/login` đi qua Next.js Rewrite (`127.0.0.1:8075`)**:
   - `req.headers.host` tại NestJS bị đổi thành `127.0.0.1:8075` khi đi qua Next.js rewrite.
3. **Thiếu fallback `/backend-api/api/*` trên Next.js cho tên miền mới**:
   - Nếu vhost Nginx của tên miền mới chỉ trỏ về `:3062` mà chưa có khối `location ^~ /backend-api/`, các request `/backend-api/api/*` từ `apps/web/app/api.ts` bị `middleware.ts` chặn hoặc 404.

---

## 2. Giải pháp đã triển khai (`TASK-073`)
- **`apps/api/src/auth/cookie.util.ts`, `apps/web/app/login/page.tsx`, `apps/web/app/auth-api.ts`**:
  - Gửi `X-Client-Host` và `X-Client-Proto` từ trình duyệt; `cookieOptions()` đọc `x-client-host` / `x-forwarded-host` / `origin` / `referer` / `host` để lấy đúng domain (`.bookonwardticket.net`) và đọc `x-client-proto` / `origin` / `referer` / `cf-visitor` / `x-forwarded-proto` để đặt đúng `secure: false` cho `http://` và `secure: true` cho `https://`.
- **`apps/web/middleware.ts` & `apps/web/next.config.js`**:
  - Cho phép `/backend-api/*` qua `middleware.ts` và thêm rewrite `/backend-api/api/:path* → ${API}/api/:path*`.
- **`deploy/nginx-mmo-coin.conf` & `deploy.sh`**:
  - Thêm `bookonwardticket.net www.bookonwardticket.net dpboss.pet` và `X-Forwarded-Host $host`.
