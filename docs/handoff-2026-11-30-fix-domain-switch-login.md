# Bàn giao kỹ thuật: Khắc phục lỗi không đăng nhập được khi đổi/thêm tên miền mới (`http://bookonwardticket.net` / `https://bookonwardticket.net`) (`TASK-073`)

- **Ngày thực hiện**: 2026-11-30
- **Task**: `TASK-073` (`.ai/tasks/done/TASK-073-fix-domain-switch-login-cookie-and-rewrite.json`)
- **Branch**: `fix/TASK-073-domain-switch-login` (đã merge vào `main`)
- **Trạng thái**: **DONE (Quality Gate PASS)**

---

## 1. Nguyên nhân gốc (Root Causes) khiến `http://bookonwardticket.net/login` không đăng nhập được

1. **Cờ `Secure` của cookie phiên `gas_session` bị bật cứng (`secure: true`) trên kết nối `http://`**:
   - Trong `apps/api/src/auth/cookie.util.ts`, biểu thức cũ:
     ```ts
     const isHttps =
       (req?.headers['x-forwarded-proto'] as string)?.toLowerCase().includes('https') ||
       Boolean(req?.secure) ||
       authConfig.secureCookie;
     ```
   - Trên production, `APP_BASE_URL` trong `ecosystem.config.js` luôn bắt đầu bằng `https://` (`https://mmo-coin.com` hoặc `https://dpboss.pet`), nên `authConfig.secureCookie` **luôn bằng `true`**.
   - Do phép `|| authConfig.secureCookie` ở cuối, `isHttps` **luôn trả về `true`** kể cả khi người dùng mở trang qua giao thức HTTP (`http://bookonwardticket.net/login`).
   - Khi trình duyệt đang ở `http://bookonwardticket.net`, nó từ chối lưu và từ chối gửi lại cookie mang cờ `Secure`. Hệ quả là `POST /api/auth/login` trả 201 thành công nhưng khi chuyển hướng sang trang đích (`?next=%2Fl`), `middleware.ts` không nhận được cookie `gas_session` và đá ngược về `/login?next=%2Fl`.

2. **Mất `Host` gốc khi `/api/auth/login` đi qua Next.js Rewrite (`127.0.0.1:8075`)**:
   - Trang `/login` gọi đường dẫn tương đối `fetch('/api/auth/login')`, được Next.js rewrite sang `http://127.0.0.1:8075/api/auth/login`.
   - Khi qua rewrite, `req.headers.host` tại NestJS bị đổi thành `127.0.0.1:8075`. Nếu Nginx phía trước chưa cấu hình `proxy_set_header X-Forwarded-Host $host;`, hàm `cookieOptions` cũ không đọc `Origin` / `Referer` nên không biết tên miền thật là `bookonwardticket.net`.

3. **Các API `/backend-api/api/*` trên tên miền mới chưa có fallback ở Next.js**:
   - Khi mở trên tên miền mới `bookonwardticket.net`, `apps/web/app/api.ts` tự động đổi biến `API` sang `http://bookonwardticket.net/backend-api`.
   - Nếu vhost Nginx của `bookonwardticket.net` chỉ trỏ về Next.js (`127.0.0.1:3062`) mà chưa khai báo khối `location ^~ /backend-api/` trỏ về `:8075`, thì `middleware.ts` và `next.config.js` trước đây chưa xử lý prefix `/backend-api/`, gây lỗi 307/404 cho các API công cụ.

---

## 2. Giải pháp đã triển khai (`TASK-073`)

1. **`apps/api/src/auth/cookie.util.ts`, `apps/web/app/login/page.tsx`, `apps/web/app/auth-api.ts`**:
   - Giao diện `/login` gửi kèm header `X-Client-Host` (`window.location.hostname`) và `X-Client-Proto` (`http` hoặc `https`).
   - `cookieOptions(maxAgeMs, req)` tự động xác định:
     - **Domain**: ưu tiên `x-client-host` → `x-forwarded-host` → hostname từ `origin` / `referer` → `host` (bỏ qua `127.0.0.1`/`localhost` của bước proxy nội bộ khi có domain thật), tự động chuyển thành `.bookonwardticket.net` (hoặc `.dpboss.pet`, `.mmo-coin.com`).
     - **Secure (`isHttps`)**: ưu tiên `x-client-proto` → protocol từ `origin` / `referer` → `cf-visitor` → `x-forwarded-proto` → `req.secure`, chỉ fallback về `authConfig.secureCookie` khi request không mang bất kỳ thông tin giao thức nào. Nhờ đó `http://bookonwardticket.net` nhận `secure: false` và `https://bookonwardticket.net` nhận `secure: true`.

2. **`apps/web/middleware.ts` & `apps/web/next.config.js`**:
   - Cho phép `/backend-api/*` đi qua `middleware.ts` (không chặn 307).
   - Bổ sung rule rewrite `{ source: '/backend-api/api/:path*', destination: '${API}/api/:path*' }` trong `next.config.js` làm fallback tự động nếu Nginx của tên miền mới chưa tách khối `/backend-api/`.

3. **`deploy/nginx-mmo-coin.conf` & `deploy.sh`**:
   - Thêm `bookonwardticket.net www.bookonwardticket.net dpboss.pet` vào `server_name` và thêm `proxy_set_header X-Forwarded-Host $host;`.
   - Cập nhật `deploy.sh` tự động nhận diện `bookonwardticket.net`.

---

## 3. Kiểm thử (Quality Gate)
- **Unit Tests**: `npx jest src/auth/cookie.util.spec.ts src/auth/auth.controller.spec.ts` — **10/10 PASS**.
- **Build**: `apps/api` và `apps/web` build **PASS**.
