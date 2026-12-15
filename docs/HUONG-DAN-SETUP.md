# Hướng dẫn cài đặt và chạy Smart Travel Đà Nẵng trên máy của bạn

Làm lần lượt từ bước 1 đến bước 6 là chạy được web (trang chủ, tìm kiếm, chi tiết địa điểm, đánh giá, lập lịch trình, đăng nhập). Bước 7 (chatbot AI) không bắt buộc: thiếu Ollama thì web vẫn chạy, chỉ trang Chat bị tắt.

Lệnh trong tài liệu viết cho **Git Bash** (cài kèm Git for Windows). Nếu dùng PowerShell, chỗ nào khác sẽ ghi riêng.

---

## 1. Cài phần mềm

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Git | bản mới | Windows: Git for Windows (có Git Bash) |
| JDK | **21** (khuyên dùng Eclipse Temurin 21) | JDK mới hơn (vd 25) vẫn chạy được. Không cần cài Maven, repo có sẵn `mvnw` |
| Node.js | **22 LTS** | Kèm `npm` |
| Docker Desktop | bản mới | Phải **mở Docker Desktop** trước khi chạy các lệnh bên dưới |
| Ollama | bản mới | **Không bắt buộc**, chỉ cần cho chatbot (bước 7) |

Kiểm tra nhanh:

```bash
git --version
java -version      # phải ra 21 trở lên
node -v            # v22.x
docker version     # phải có cả phần "Client" và "Server"
```

> `docker version` báo lỗi ở phần Server → Docker Desktop chưa mở hoặc chưa khởi động xong.
> Lệnh `docker` không tìm thấy dù đã cài → mở terminal mới (hoặc khởi động lại máy) để PATH được cập nhật.

## 2. Clone code

```bash
git clone https://github.com/hphihungit/smart-travel.git
cd smart-travel
```

Repo đang để private: nhờ chủ repo thêm tài khoản GitHub của bạn vào mục Collaborators trước.

## 3. Tạo file cấu hình (2 file, không commit)

### 3.1. File `.env` ở thư mục gốc

```bash
cp .env.example .env
```

Mở `.env` và sửa:

```
DB_PASSWORD=smart_travel
```

Các dòng còn lại để nguyên. Lý do để `smart_travel`: backend chạy dev mặc định dùng mật khẩu này, khớp thì không phải cấu hình thêm. Mật khẩu này ai cũng biết, nên `docker-compose.yml` chỉ mở cổng 5432 trên chính máy bạn (`127.0.0.1`); đừng đổi thành `5432:5432` (máy khác cùng mạng Wi-Fi sẽ vào được DB).

### 3.2. File `backend/src/main/resources/application-local.yml`

File này **không có trong repo** (đã bị `.gitignore`), mỗi người tự tạo. Tạo file với đúng nội dung sau:

```yaml
app:
  cookie-secure: false
  jwt:
    secret: dev-secret-chi-dung-tren-may-minh-0123456789
  admin:
    email: admin@example.com
    password: Admin-Dev-123
```

- `jwt.secret`: chuỗi bất kỳ **dài ít nhất 32 ký tự**. Thiếu hoặc ngắn hơn thì backend không khởi động.
- `admin.email` / `admin.password`: tài khoản quản trị, được tạo tự động ở lần chạy đầu. Đổi thành gì cũng được. Sau khi admin đã được tạo, sửa file này **không** đổi được mật khẩu admin nữa.
- `cookie-secure: false`: bắt buộc khi chạy bằng `http://`, nếu không tải lại trang sẽ bị đăng xuất.

## 4. Chạy database (PostgreSQL)

Ở thư mục gốc `smart-travel`:

```bash
docker compose up -d postgres
docker compose ps        # cột STATUS phải là "healthy"
```

Lần đầu Docker tải image khoảng vài trăm MB. Dữ liệu được giữ trong volume Docker, tắt máy không mất.

## 5. Chạy backend (Spring Boot, cổng 8080)

Mở một terminal mới:

```bash
cd backend
./mvnw spring-boot:run "-Dspring-boot.run.profiles=local,seed"
```

PowerShell dùng `.\mvnw.cmd` thay cho `./mvnw` (giữ nguyên dấu ngoặc kép quanh tham số `-D...`).

- **Lần đầu** chạy kèm `seed` để nạp dữ liệu mẫu (8 khu vực, 12 tag, 15 địa điểm). Chạy lại nhiều lần không bị nhân đôi dữ liệu.
- Lần đầu Maven tải thư viện nên mất vài phút. Những lần sau chỉ cần:

  ```bash
  ./mvnw spring-boot:run
  ```

- Xong khi log có dòng `Started SmartTravelApplication`. Kiểm tra:

  ```bash
  curl http://localhost:8080/actuator/health                 # {"status":"UP",...}
  curl "http://localhost:8080/api/v1/places?size=1"           # có "total":15
  ```

Cấu trúc DB được Flyway tự tạo khi backend khởi động, không phải chạy SQL bằng tay.

## 6. Chạy frontend (React + Vite, cổng 5173)

Mở thêm một terminal:

```bash
cd frontend
npm ci
npm run dev
```

Mở trình duyệt: **http://localhost:5173**

- Phải dùng đúng `localhost`, **không dùng `127.0.0.1`**: backend chỉ chấp nhận origin `http://localhost:5173`, dùng địa chỉ khác thì tải lại trang sẽ bị đăng xuất.
- Vite tự chuyển các request `/api` sang backend ở cổng 8080, nên phải chạy backend (bước 5) trước.
- Đăng nhập admin bằng email/mật khẩu đã đặt ở bước 3.2, hoặc tự đăng ký tài khoản mới ở `/register`.

Đến đây là đã chạy xong web. Thứ tự mỗi lần làm việc: mở Docker Desktop → `docker compose up -d postgres` → backend → frontend.

## 7. (Không bắt buộc) Chatbot AI với Ollama

Chatbot chạy model AI ngay trên máy (cần khoảng **10 GB ổ đĩa** và **16 GB RAM** là thoải mái; máy yếu sẽ trả lời rất chậm, 1–2 phút mỗi câu khi chỉ chạy CPU).

1. Cài Ollama từ https://ollama.com/download rồi tải 2 model:

   ```bash
   ollama pull qwen2.5:7b-instruct
   ollama pull bge-m3
   ```

2. Ollama tự chạy nền sau khi cài. Kiểm tra: `curl http://localhost:11434/api/tags` phải liệt kê 2 model trên.
3. Khởi động lại backend. Backend tự tạo dữ liệu tìm kiếm cho chatbot ở nền khi khởi động.
4. Kiểm tra: `curl http://localhost:8080/api/v1/ai/status` → `{"online":true}`. Vào http://localhost:5173/chat để hỏi.

Máy yếu có thể dùng model nhỏ hơn (nhanh gấp đôi nhưng hay trả lời sai giờ mở cửa): `ollama pull qwen2.5:3b-instruct` rồi chạy backend với biến môi trường `AI_CHAT_MODEL=qwen2.5:3b-instruct`.

Không cài Ollama thì `/ai/status` trả `{"online":false}`, trang Chat báo AI tạm tắt, các trang khác vẫn bình thường.

---

## Chạy test

Backend (cần Docker đang mở, test tự dựng PostgreSQL riêng bằng Testcontainers):

```bash
cd backend
./mvnw verify
```

Frontend:

```bash
cd frontend
npm run lint
npm test
npm run build
```

Nếu `npm test` báo lỗi `Cannot read properties of undefined (reading 'config')` ở mọi file test, chạy bằng: `npx vitest run --pool=vmThreads`.

## Chạy toàn bộ bằng Docker (không cần JDK/Node)

```bash
docker compose --profile full up -d --build
```

Mở **http://localhost:8081**. Cách này cần:

- Trong `.env`, dòng `JWT_SECRET=` phải là chuỗi ≥ 32 ký tự (thay giá trị `REPLACE_ME_...`), và đặt `ADMIN_EMAIL` / `ADMIN_PASSWORD` nếu muốn có admin.
- Đã nạp dữ liệu mẫu trước đó bằng bước 5 (chế độ Docker không tự seed; DB rỗng thì web không có địa điểm nào).
- Chatbot không hoạt động ở chế độ này (backend trong container chưa được cấu hình gọi Ollama trên máy).

Tắt: `docker compose --profile full down` (dữ liệu vẫn giữ).

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Backend dừng ngay, log nhắc `jwt` / `secret` | Chưa tạo `application-local.yml` (bước 3.2) hoặc `secret` ngắn hơn 32 ký tự |
| `password authentication failed for user "smart_travel"` | Volume DB đã được tạo với mật khẩu khác. Sửa `DB_PASSWORD=smart_travel` trong `.env` rồi xoá DB làm lại: `docker compose down -v` → `docker compose up -d postgres` → chạy lại bước 5 kèm `seed`. **Lệnh `-v` xoá toàn bộ dữ liệu DB.** |
| `port is already allocated` / cổng 5432 đang bận | Máy đã có PostgreSQL khác đang chạy. Tắt nó (Services → postgresql) rồi chạy lại |
| `Port 8080 was already in use` | Còn backend cũ chạy ở terminal khác; tắt bằng Ctrl+C |
| `./mvnw: Permission denied` (Git Bash/macOS/Linux) | `chmod +x backend/mvnw` |
| Đăng nhập được nhưng F5 bị đăng xuất | Đang mở bằng `127.0.0.1` thay vì `localhost`, hoặc thiếu `cookie-secure: false` |
| Trang web không có địa điểm nào | Chưa chạy backend với `seed` (bước 5) |
| Chat báo AI tắt dù đã cài Ollama | Kiểm tra `curl http://localhost:11434/api/tags` có đủ 2 model. Nếu danh sách rỗng mà bạn từng đổi thư mục model (`OLLAMA_MODELS`): Ollama cũ (chạy nền từ trước khi đổi biến) vẫn giữ cổng 11434 nên chạy lại `ollama serve` chỉ báo bận cổng. Thoát nó trước — chuột phải biểu tượng Ollama ở khay hệ thống → **Quit Ollama** (hoặc tắt tiến trình `ollama` trong Task Manager) — rồi mở terminal mới và chạy `ollama serve` |

## Quy ước khi đóng góp code

- **Không commit** `.env` và `application-local.yml` (đã có trong `.gitignore`; đừng dùng `git add -f`).
- Tạo nhánh riêng cho mỗi việc (`git switch -c feat/ten-viec`), không push thẳng lên `main`.
- Trước khi push: chạy test như mục "Chạy test". CI trên GitHub chạy lại cả backend và frontend.
- Tài liệu dự án nằm trong `docs/`: yêu cầu ở `PRD.md`, API ở `API.md`, tham số ở `PARAMS.md`, kỹ thuật ở `TECH.md`.
