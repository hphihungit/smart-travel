<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 9. Backlog 20 ngày (mỗi ngày kết thúc bằng một commit chạy được)
**Dữ liệu seed làm song song mỗi tối khoảng 1–1,5h** (tuần 1–2): ~60 địa điểm = 25 tham quan/hoạt động · 20 ăn uống/cafe · 12 khách sạn (đủ 4 mức giá, nằm ở TRUNG_TAM và NAM) · 3 mua sắm. Ngoài ra: 10 bài guide, 12 dòng best_time, khoảng 150 review demo (`is_seed=true`). Mô tả do bạn tự viết hoặc AI soạn nháp rồi bạn kiểm tra lại; **giá và giờ mở cửa phải do bạn tự xác minh**. Mỗi area phải có ≥ 1 khách sạn (với TRUNG_TAM/NAM) và ≥ 2 quán ăn; test seed tự động kiểm tra bounding box, slug trùng, min ≤ max và độ phủ.

| Ngày | Việc | Xong khi |
|---|---|---|
| **Tuần 1 — Nền tảng & khám phá** | | |
| D1 | Repo, docs/ tách từ plan, compose Postgres, Spring Boot skeleton + Flyway V1–V3, Vite + Tailwind + shadcn + router + layout, CI | `docker compose up` chạy; `/actuator/health` UP; FE gọi được `/api/v1/areas` (trả rỗng); CI xanh |
| D2 | Auth BE (register/login/refresh/logout/me, JWT, rate limit, tạo admin) + ProblemDetail | Test integration auth xanh |
| D3 | Auth FE (form, store, interceptor, RequireAuth/RequireRole) + seed loader + 15 địa điểm đầu | Đăng ký/đăng nhập qua UI; seed nạp được |
| D4 | Place API: list/filter/detail/nearby/autocomplete/map + search FTS/trgm | Bảng truy vấn search xanh (với dữ liệu đang có) |
| D5 | FE: trang chủ, `/search` (bộ lọc trên URL), card, `/places/:slug` (giá, giờ mở cửa, gần đây, bản đồ nhỏ) | US2.1–2.3 đạt trên dev |
| **Tuần 2 — Review, bản đồ, engine** | | |
| D6 | Review BE+FE (CRUD, report, tự ẩn, avg_rating) | US3.1–3.3 đạt; test rating xanh |
| D7 | `/map` (cluster, lọc) + Weather BE+FE (forecast, best_time) | US2.4, US6.1 đạt |
| D8 | Engine bước 1–5 + fixture + test | Test chi phí, hotel, zone xanh |
| D9 | Engine bước 6–10 + recompute + đủ 12 test | Toàn bộ test engine xanh; generate < 500ms |
| D10 | API generate/recompute + planner form FE | Tạo được lộ trình 3 ngày từ UI (preview) |
| **Tuần 3 — Lộ trình & AI** | | |
| D11 | ItineraryView (tab ngày, timeline, bản đồ tuyến, totals, cảnh báo, thời tiết) + lưu + "Lộ trình của tôi" | US4.2–4.3 đạt |
| D12 | Sửa lộ trình (↑↓⇄✕, thêm, recompute, version) + share + in CSS | US4.4–4.6 đạt |
| D13 | Cài Ollama + pull model; Spring AI config; profile ai-fake; RAG indexer + `/ai/status` | Có đủ chunk; embedding khác null; test ai-fake xanh |
| D14 | Pipeline chat (intent, entity, FACTS, hybrid, prompt, SSE, hậu kiểm, lưu message) | `curl -N` thấy event đúng thứ tự; test hậu kiểm xanh |
| D15 | Chat FE (widget + trang, stream, thẻ nguồn, banner, trạng thái offline, gợi ý) + chạy rag-eval lần 1, chỉnh prompt | US5.1–5.6 đạt; eval ≥ 80% đúng |
| **Tuần 4 — Admin, hoàn thiện, demo** | | |
| D16 | Admin: địa điểm CRUD (form giá/giờ/tag/toạ độ) + reindex khi lưu | US7.1 đạt |
| D17 | Admin: review, user, dashboard + (tuỳ chọn) lời dẫn AI | US7.2–7.4 đạt |
| D18 | Hoàn thiện seed lên ~60 địa điểm, chạy lại eval, responsive mobile, trạng thái rỗng/lỗi/đang tải, sửa bug | Chạy hết demo-checklist không lỗi chặn |
| D19 | Docker hoá full (backend + nginx FE), chạy trên máy demo, (tuỳ chọn) Cloudflare quick tunnel chỉ cho web, backup DB | Một lệnh khởi động toàn bộ; mở được trên điện thoại |
| D20 | **Buffer** + số liệu cho báo cáo (eval, thời gian phản hồi, ảnh chụp màn hình), slide | — |

**Definition of Done mỗi ngày**: tiêu chí "Xong khi" đạt; test liên quan xanh; CI xanh; không có secret trong code; commit theo Conventional Commits.

---

## 11. Rủi ro (1 tháng, 1 người)
| Rủi ro | Giảm thiểu |
|---|---|
| Không kịp tiến độ | Có D20 làm buffer + danh sách cắt bớt ở mục 1; mỗi ngày phải xong một lát cắt chạy được, không để dở dang |
| Soạn seed tốn thời gian hơn dự kiến | Làm song song mỗi tối; có template JSON; 40 địa điểm đã đủ demo, 60 là mục tiêu |
| Qwen 7B trả lời tiếng Việt chưa tốt hoặc chậm | Số liệu lấy từ FACTS; prompt ngắn; chỉnh prompt dựa trên rag-eval; fallback model 3B; demo luôn dùng GPU |
| Ollama trên Windows/Docker kết nối lỗi | Xử lý ngay ở D13 (sớm), chưa đợi đến D19 |
| Thuật toán sinh lộ trình "lạ" | Zone cố định theo tuyến du lịch thực tế; fixture test; tự kiểm tra bằng mắt với 5 kịch bản mẫu |
| Rò rỉ secret | `.env` gitignore, `.env.example`, không commit mật khẩu admin |
