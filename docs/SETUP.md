<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 10. Setup môi trường (`SETUP.md`)
- **Cài**: JDK 21 (Temurin), Maven 3.9+, Node 22 LTS, Docker Desktop, Git, Ollama for Windows (chạy native; máy dev chỉ dùng CPU, xem mục Model).
- **Model**: `ollama pull qwen2.5:7b-instruct` và `ollama pull bge-m3`. (D13, 2026-11-25: đã cài Ollama 0.40.18 bằng bộ cài chính thức vì máy không có `winget`; model nằm ở `OLLAMA_MODELS` = `D:\DevCache\ollama\models` (biến môi trường người dùng) — chạy `ollama serve` từ một shell không có biến này thì Ollama không thấy model và embed báo 404 `model not found`. Máy: i5-4200H (2 nhân/4 luồng) + GeForce 845M 2 GB. GPU làm chậm hơn CPU (model 7B không vừa 2 GB, phải chia CPU/GPU; CUDA của Ollama crash khi dò card, chỉ Vulkan chạy được) nên đã TẮT GPU bằng biến môi trường người dùng `GGML_VK_VISIBLE_DEVICES=-1` và `CUDA_VISIBLE_DEVICES=-1` (2026-11-26; CUDA_VISIBLE_DEVICES ảnh hưởng mọi ứng dụng CUDA khác, xoá biến nếu cần GPU cho việc khác). Đo 2026-11-25 (prompt RAG 351 token, không cache, num_ctx 8192): chỉ CPU — `qwen2.5:7b-instruct` đọc prompt ~10 tok/s, sinh ~2,8 tok/s, ~70 s/câu, nạp ~47 s; `qwen2.5:3b-instruct` ~23 / ~6,4 tok/s, ~34 s/câu nhưng bịa giờ và tự mâu thuẫn trong câu thử; có Vulkan — 7B ~150 s/câu, 3B ~80 s/câu. Chọn 7B vì chính xác (quyết định của người dùng 2026-11-26). D14 (2026-11-26): chat thật với prompt ~3.350 ký tự → token đầu ~60 s, cả câu ~80–140 s (nạp lại model nguội thêm ~56 s nên giữ model `keep-alive` 30 phút); read-timeout HTTP 300 s, hạn tổng chat 240 s (`AI_CHAT_TIMEOUT`); trong lúc sinh câu trả lời máy gần như hết CPU (log Hikari báo "thread starvation" 48–71 s) — chạy app + Ollama cùng máy khi demo thì chỉ một người hỏi một lúc.) Muốn nhanh hơn có thể đặt `AI_CHAT_MODEL=qwen2.5:3b-instruct` (nhanh gấp đôi nhưng kém chính xác, từng bịa giờ — xem số đo trên); không cần AI thì chạy profile `ai-fake` trên DB riêng (vector giả sẽ ở lại nếu dùng chung DB dev).
- **Chạy dev**:
  - `docker compose up -d postgres`
  - Backend: `./mvnw spring-boot:run -Dspring-boot.run.profiles=local,seed`
  - Frontend: `npm run dev` (Vite proxy `/api` → 8080)
  - Backend gọi Ollama tại `http://localhost:11434`
- **Đăng nhập Google (tùy chọn)**:
  - Trong Google Cloud Console, tạo OAuth Client ID loại **Web application** và thêm Authorized JavaScript origins `http://localhost:5173` (dev) và `http://localhost:8081` (Docker demo). Không cần Authorized redirect URI cho luồng này.
  - Đặt Client ID trong `backend/src/main/resources/application-local.yml` dưới `app.auth.google.client-id`, hoặc biến môi trường backend `GOOGLE_CLIENT_ID`.
  - Tạo `frontend/.env.local` với `VITE_GOOGLE_CLIENT_ID=<Client ID>` rồi khởi động lại Vite. Với `docker compose --profile full`, đặt `GOOGLE_CLIENT_ID` trong `.env` trước khi build.
  - Ứng dụng xác minh Google ID token tại backend; **không cần Client Secret**. Không đưa Client Secret vào frontend. Email Google đã xác minh được dùng để đăng nhập tài khoản trùng email hoặc tự tạo tài khoản mới; tài khoản bị khóa vẫn bị từ chối.
- **Chạy demo có link công khai** (từ thư mục chính, nơi có `.env`; Git Bash):
  - Cần: Docker Desktop đang chạy, Ollama đang chạy trên máy (đủ 3 biến ở mục Model), `cloudflared` bản chính thức (máy dev: `D:\DevCache\cloudflared\cloudflared.exe`, không cần tài khoản Cloudflare).
  - Bật: `bash scripts/demo-up.sh` → in link `https://<ngẫu nhiên>.trycloudflare.com`. Script tạo DB riêng `smart_travel_demo` (nạp seed, index RAG lúc khởi động), mở quick tunnel CHỈ tới nginx FE (cổng 8081), rồi build + chạy backend/FE với `COOKIE_SECURE=true`, `FORWARD_HEADERS_STRATEGY=native` và `CORS_ORIGINS` = link tunnel.
  - Tắt: `bash scripts/demo-down.sh` (đóng tunnel → link hết hiệu lực, dừng backend/FE, giữ Postgres + dữ liệu). Quick tunnel: mỗi lần bật lại link ĐỔI.
  - **Link cố định bằng tên miền riêng** (named tunnel): (1) thêm tên miền vào Cloudflare (gói Free), đổi nameserver ở nhà đăng ký sang 2 nameserver Cloudflare đưa, chờ trạng thái Active; (2) Cloudflare Zero Trust → Networks → Tunnels → Create tunnel (Cloudflared) → Public hostname, ví dụ `danang.<tên-miền>`, Service `HTTP` `localhost:8081`; (3) chép token (chuỗi dài sau `--token` trong lệnh cài) vào `.demo/tunnel-token`, ghi hostname vào `.demo/hostname` (cả hai gitignore, không commit/chia sẻ token); (4) `bash scripts/demo-up.sh` → link `https://<hostname>`, giữ nguyên qua các lần bật. Link chỉ sống khi máy bật, Docker + script đang chạy (tắt chế độ ngủ khi cắm sạc).
  - Admin của DB demo: email = `ADMIN_EMAIL` trong `.env`, mật khẩu sinh ngẫu nhiên một lần ở `.demo/admin-password` (gitignore), hoặc đặt `DEMO_ADMIN_PASSWORD` trước lần bật đầu tiên.
  - Ollama KHÔNG mở ra mạng: vẫn chỉ nghe `127.0.0.1`; backend trong container gọi `http://host.docker.internal:11434` (Docker Desktop chuyển về loopback của máy — đã thử 2026-11-30). Mọi cổng compose chỉ bind `127.0.0.1`.
  - Giới hạn: chat chạy CPU ~1–1,5 phút/câu, một người hỏi một lúc; quick tunnel không có SLA, chỉ dùng cho demo.
- **Biến môi trường**: xem `.env.example`. File `.env` bị gitignore.
- **Cấu hình auth (backend)**:
  - `JWT_SECRET` ≥ 32 byte là bắt buộc, thiếu thì app không khởi động. `ADMIN_EMAIL`/`ADMIN_PASSWORD` dùng để tạo admin lần đầu.
  - Chạy dev: `spring-boot:run` tự dùng profile `local` (file `backend/src/main/resources/application-local.yml`, gitignore, chứa secret và admin dev, `cookie-secure=false`). Tạo file này từ các biến trong `.env.example`.
  - Đăng nhập Google: tạo OAuth Client ID loại Web application trong Google Cloud Console, thêm Authorized JavaScript origin `http://localhost:5173`, rồi đặt cùng Client ID ở `app.auth.google.client-id` trong `application-local.yml` và `VITE_GOOGLE_CLIENT_ID` trong `frontend/.env.local`. Không cần Client Secret trong ứng dụng; không đưa secret vào frontend.
  - Google ID token được backend xác minh chữ ký, issuer, audience và email đã xác minh. Nếu email đã tồn tại, đăng nhập vào tài khoản đó; nếu chưa, tài khoản USER được tạo tự động. Tài khoản bị khóa không thể đăng nhập.
  - `CORS_ORIGINS` phải chứa origin của frontend; `/auth/refresh` và `/auth/logout` trả 403 nếu thiếu header `Origin` hoặc không nằm trong danh sách.
  - Chạy sau reverse proxy (nginx) thì **bắt buộc** đặt `FORWARD_HEADERS_STRATEGY=native`, nếu không mọi người dùng chung một IP (IP của proxy) và rate limit đăng nhập 5/phút/IP áp lên cả site. Không bật khi backend mở thẳng ra mạng.
  - Chạy qua HTTP (không TLS) phải đặt `COOKIE_SECURE=false`, nếu không trình duyệt không gửi cookie `rt`.

---

