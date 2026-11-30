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
  - Tạo OAuth Client ID loại Web application trong Google Cloud Console và thêm Authorized JavaScript origins `http://localhost:5173` (dev) và `http://localhost:8081` (Docker demo).
  - Dùng cùng Client ID cho backend (`GOOGLE_CLIENT_ID` hoặc `app.auth.google.client-id`) và frontend (`VITE_GOOGLE_CLIENT_ID` trong `frontend/.env.local`). Luồng này không cần Client Secret.
  - Với Docker demo, đặt `GOOGLE_CLIENT_ID` trong `.env` trước khi build image.
- **Chạy demo**: `docker compose --profile full up -d`. Backend trong container gọi `http://host.docker.internal:11434`. Nếu không kết nối được thì đặt `OLLAMA_HOST=0.0.0.0` và chặn cổng 11434 trên Windows Firewall cho mạng Public.
- **Biến môi trường**: xem `.env.example`. File `.env` bị gitignore.
- **Cấu hình auth (backend)**:
  - `JWT_SECRET` ≥ 32 byte là bắt buộc, thiếu thì app không khởi động. `ADMIN_EMAIL`/`ADMIN_PASSWORD` dùng để tạo admin lần đầu.
  - Chạy dev: `spring-boot:run` tự dùng profile `local` (file `backend/src/main/resources/application-local.yml`, gitignore, chứa secret và admin dev, `cookie-secure=false`). Tạo file này từ các biến trong `.env.example`.
  - `CORS_ORIGINS` phải chứa origin của frontend; `/auth/refresh` và `/auth/logout` trả 403 nếu thiếu header `Origin` hoặc không nằm trong danh sách.
  - Chạy sau reverse proxy (nginx) thì **bắt buộc** đặt `FORWARD_HEADERS_STRATEGY=native`, nếu không mọi người dùng chung một IP (IP của proxy) và rate limit đăng nhập 5/phút/IP áp lên cả site. Không bật khi backend mở thẳng ra mạng.
  - Chạy qua HTTP (không TLS) phải đặt `COOKIE_SECURE=false`, nếu không trình duyệt không gửi cookie `rt`.

---

