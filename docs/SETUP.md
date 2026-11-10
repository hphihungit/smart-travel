<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 10. Setup môi trường (`SETUP.md`)
- **Cài**: JDK 21 (Temurin), Maven 3.9+, Node 22 LTS, Docker Desktop, Git, Ollama for Windows (chạy native để dùng GPU).
- **Model**: `ollama pull qwen2.5:7b-instruct` và `ollama pull bge-m3`. Máy yếu hoặc không có GPU thì dùng `qwen2.5:3b-instruct` qua biến `AI_CHAT_MODEL`, hoặc chạy profile `ai-fake`.
- **Chạy dev**:
  - `docker compose up -d postgres`
  - Backend: `./mvnw spring-boot:run -Dspring-boot.run.profiles=local,seed`
  - Frontend: `npm run dev` (Vite proxy `/api` → 8080)
  - Backend gọi Ollama tại `http://localhost:11434`
- **Chạy demo**: `docker compose --profile full up -d`. Backend trong container gọi `http://host.docker.internal:11434`. Nếu không kết nối được thì đặt `OLLAMA_HOST=0.0.0.0` và chặn cổng 11434 trên Windows Firewall cho mạng Public.
- **Biến môi trường**: xem `.env.example`. File `.env` bị gitignore.
- **Cấu hình auth (backend)**:
  - `JWT_SECRET` ≥ 32 byte là bắt buộc, thiếu thì app không khởi động. `ADMIN_EMAIL`/`ADMIN_PASSWORD` dùng để tạo admin lần đầu.
  - Chạy dev: `spring-boot:run` tự dùng profile `local` (file `backend/src/main/resources/application-local.yml`, gitignore, chứa secret và admin dev, `cookie-secure=false`). Tạo file này từ các biến trong `.env.example`.
  - `CORS_ORIGINS` phải chứa origin của frontend; `/auth/refresh` và `/auth/logout` trả 403 nếu thiếu header `Origin` hoặc không nằm trong danh sách.
  - Chạy sau reverse proxy (nginx) thì **bắt buộc** đặt `FORWARD_HEADERS_STRATEGY=native`, nếu không mọi người dùng chung một IP (IP của proxy) và rate limit đăng nhập 5/phút/IP áp lên cả site. Không bật khi backend mở thẳng ra mạng.
  - Chạy qua HTTP (không TLS) phải đặt `COOKIE_SECURE=false`, nếu không trình duyệt không gửi cookie `rt`.

---

