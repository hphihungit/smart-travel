# Smart Travel Đà Nẵng

Đồ án một người làm, 4 tuần (20 ngày). Website du lịch cho TP Đà Nẵng: địa điểm, giá, review, tìm kiếm, lộ trình tối ưu, chatbot RAG chạy model local. Giao diện và nội dung **chỉ tiếng Việt**.

## Nguồn sự thật
- Plan đầy đủ: `docs/plans/2026-11-09-smart-travel-danang.md` (đã được duyệt). Đã tách thành `docs/PRD.md`, `PARAMS.md`, `API.md`, `TECH.md`, `BACKLOG.md`, `SETUP.md`.
- Quyết định kiến trúc: `docs/adr/`.
- Khi làm việc: đọc `docs/BACKLOG.md` để biết ngày hiện tại và tiêu chí "Xong khi".

## Stack
React + Vite + TS + Tailwind 4 (`frontend/`) · Spring Boot 4.1.2, Java 21 mục tiêu, Maven (`backend/`, package `vn.smarttravel`) · PostgreSQL 16 + pgvector + unaccent + pg_trgm + Flyway · Ollama (`qwen2.5:7b-instruct`, `bge-m3`) · Docker Compose.

## Nguyên tắc cốt lõi
- Lộ trình do thuật toán Java tính (tất định). LLM **không bao giờ là nguồn của con số** (giá, giờ, tổng tiền).
- Web vẫn chạy khi Ollama tắt; chỉ chat bị tắt.
- Tiền là `BIGINT` VND. Không đưa entity ra API, dùng DTO record.
- Không commit `.env`. Ollama không mở ra Internet.

## Trạng thái
- **D1 XONG** (2026-11-09, đã commit + push, repo private `hphihungit/smart-travel`, CI xanh cả backend lẫn frontend).
- Có: skeleton backend (Flyway V1–V3, `/api/v1/areas|tags`, SecurityConfig), skeleton frontend (trang chủ, router, layout), docker-compose, Dockerfile, CI, ADR.
- Đã xác minh với Postgres thật (Docker 29.9.3): `mvnw verify` 4/4 `AreaControllerIT` + context test; `f_unaccent('đ')` = `d`; `search_tsv` là cột generated; `/actuator/health` UP; `/api/v1/areas|tags` trả `[]`.
- Chưa làm: shadcn/ui (cài ở D3); chưa xem trang chủ FE trên trình duyệt (chỉ kiểm tra qua proxy Vite).
- Lưu ý CI: `backend/mvnw` phải giữ bit thực thi trong Git (`git update-index --chmod=+x`), nếu không job backend lỗi exit 126.
- **Việc tiếp theo: D2 — Auth BE** (register/login/refresh/logout/me, JWT, rate limit, tạo admin, ProblemDetail). Xong khi: test integration auth xanh.

## Lưu ý môi trường (Windows)
- Docker Desktop cài ở `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` và chưa nằm trong PATH của shell; thêm đường dẫn này vào PATH (hoặc mở terminal mới) trước khi chạy `docker`.
- JDK trên máy là 25 (dự án nhắm 21). Chưa có Maven toàn cục, dùng `mvnw.cmd`.
- Spring Boot 4: package test là `org.springframework.boot.webmvc.test.autoconfigure.*`; starter là `spring-boot-starter-webmvc`, `spring-boot-starter-flyway`.
- TypeScript 7: không dùng `baseUrl`; alias `@/*` qua `paths` với `./src/*`.
- PowerShell 5.1 ghi UTF-8 kèm BOM khi dùng `Set-Content -Encoding utf8`, làm hỏng file Java/SQL. Dùng công cụ Write hoặc `UTF8Encoding($false)`.

## Cách làm việc (tiết kiệm token)

### Đọc tài liệu
- Mỗi phiên chỉ đọc `CLAUDE.md` + đúng dòng của ngày hiện tại trong `docs/BACKLOG.md`. KHÔNG đọc cả file plan gốc `docs/plans/...` — nội dung đã tách vào các file trong `docs/`.
- Cần chi tiết thì đọc đúng file liên quan: API → `docs/API.md`, tham số → `docs/PARAMS.md`, quyết định kỹ thuật → `docs/TECH.md` / `docs/adr/`. Dùng Grep tìm mục trước, rồi Read theo `offset/limit`, không đọc nguyên file dài.
- Không đọc lại file vừa Edit/Write để "kiểm tra".

### Tìm kiếm
- Luôn loại trừ: `node_modules/`, `frontend/dist/`, `backend/target/`, `.git/`. Ưu tiên công cụ Grep/Glob thay vì `find`/`ls -R`.
- Không liệt kê cây thư mục toàn repo; cấu trúc chính:
  - BE: `backend/src/main/java/vn/smarttravel/<module>/{web,service,repo,domain,dto}`, migration ở `backend/src/main/resources/db/migration/`
  - FE: `frontend/src/`

### Lệnh build/test (dùng bản im lặng, chỉ chạy phần liên quan)
- BE compile nhanh: `cd backend; .\mvnw.cmd -q test-compile`
- BE một test: `.\mvnw.cmd -q test -Dtest=AreaControllerIT` (IT cần Docker đang chạy)
- BE đầy đủ: `.\mvnw.cmd -q verify` — chỉ chạy trước khi commit.
- FE: `cd frontend; npm run lint; npm test -- --run; npm run build`
- Log dài: chỉ xem phần lỗi (`| Select-String -Pattern "ERROR|FAIL" -Context 0,5` hoặc `tail`), không in toàn bộ.

### Môi trường
- Trước khi làm việc cần Docker: chạy `docker version` 1 lần; nếu lỗi thì dừng và báo người dùng, không thử các cách thay thế (Postgres local/embedded không có pgvector).
- Dùng Bash (Git Bash) cho lệnh shell; ghi file bằng công cụ Write/Edit (tránh BOM của PowerShell).

### Phạm vi & phong cách
- Chỉ làm đúng việc của ngày hiện tại trong BACKLOG; ý tưởng ngoài phạm vi ghi vào `docs/BACKLOG.md` mục "Để sau", không tự làm.
- Thay đổi nhỏ, tối thiểu; không refactor/format lại code không liên quan.
- Không tự spawn subagent hay chạy review nhiều agent trừ khi được yêu cầu.
- Trả lời ngắn gọn bằng tiếng Việt; không tóm tắt lại diff đã thấy; báo kết quả test bằng số liệu thật (pass/fail), không phỏng đoán.
- Cuối mỗi ngày: cập nhật mục "Trạng thái" trong `CLAUDE.md` (≤ 10 dòng, ghi việc đã xong/chưa xác minh/việc tiếp theo) để phiên sau không phải khám phá lại.
