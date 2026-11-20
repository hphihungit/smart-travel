<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 9. Backlog 24 ngày (mỗi ngày kết thúc bằng một commit chạy được)

> Cập nhật 2026-11-14: PRD đã sửa cho khớp thiết kế Figma (xem đầu `docs/PRD.md`). Bỏ trang `/map` riêng và chat widget nổi; thêm Tự lập (kéo thả), AI Copilot, Yêu thích/Điểm muốn đi, `/weather`, `/account`, `/pricing` (chỉ giao diện). Kéo dài từ 20 lên 24 ngày (D18–D21 mới). Giao diện mỗi ngày làm theo frame Figma ghi trong PRD mục 3.

**Dữ liệu seed làm song song mỗi tối khoảng 1–1,5h** (tuần 1–2): ~60 địa điểm = 25 tham quan/hoạt động · 20 ăn uống/cafe · 12 khách sạn (đủ 4 mức giá, nằm ở TRUNG_TAM và NAM) · 3 mua sắm. Ngoài ra: 10 bài guide, khoảng 150 review demo (`is_seed=true`). Mô tả do bạn tự viết hoặc AI soạn nháp rồi bạn kiểm tra lại; **giá và giờ mở cửa phải do bạn tự xác minh**. Mỗi area phải có ≥ 1 khách sạn (với TRUNG_TAM/NAM) và ≥ 2 quán ăn; test seed tự động kiểm tra bounding box, slug trùng, min ≤ max và độ phủ.

| Ngày | Việc | Xong khi |
|---|---|---|
| **Tuần 1 — Nền tảng & khám phá** | | |
| D1 | Repo, docs/ tách từ plan, compose Postgres, Spring Boot skeleton + Flyway V1–V3, Vite + Tailwind + shadcn + router + layout, CI | `docker compose up` chạy; `/actuator/health` UP; FE gọi được `/api/v1/areas` (trả rỗng); CI xanh |
| D2 | Auth BE (register/login/refresh/logout/me, JWT, rate limit, tạo admin) + ProblemDetail | Test integration auth xanh |
| D3 | Auth FE (form, store, interceptor, RequireAuth/RequireRole) + seed loader + 15 địa điểm đầu | Đăng ký/đăng nhập qua UI; seed nạp được |
| D4 | Place API: list/filter/detail/nearby/autocomplete + search FTS/trgm (bỏ `/places/map` vì không còn trang `/map`) | Bảng truy vấn search xanh (với dữ liệu đang có) |
| D5 | FE theo Figma: header/menu mới, trang chủ đủ các khối (số liệu thật), `/search` (bộ lọc trên URL), thẻ địa điểm, `/places/:slug` (gallery, thẻ giá, giờ mở cửa, gần đây 16:9, bản đồ nhỏ + thẻ địa chỉ, "Có thể bạn cũng thích") | US2.0–2.3 đạt trên dev |
| **Tuần 2 — Review, thời tiết, engine** | | |
| D6 | Review BE+FE (CRUD, report, tự ẩn, avg_rating) | US3.1–3.3 đạt; test rating xanh |
| D7 | Weather BE (Open-Meteo, gợi ý theo thời tiết hôm nay) + trang `/weather` theo Figma (bỏ khí hậu theo tháng/mùa đẹp nhất) | US6.1 đạt; Open-Meteo lỗi → thông báo + "Thử lại", trang không lỗi |
| D8 | Engine bước 1–5 + fixture + test | Test chi phí, hotel, zone xanh |
| D9 | Engine bước 6–10 + recompute + đủ 12 test | Toàn bộ test engine xanh; generate < 500ms |
| D10 | API generate/recompute + `/planner` (chọn cách lập) + form AI 4 bước (tự lưu nháp) + màn "đang tạo" | US4.0–4.1 đạt; tạo được lộ trình 3 ngày từ UI (preview) |
| **Tuần 3 — Lộ trình & AI** | | |
| D11 | ItineraryView theo Figma (khối navy, tab ngày, timeline theo buổi, cơ cấu chi phí, bản đồ tuyến, cảnh báo) + lưu + `/trips` (tab Lộ trình đã lưu) + `/itineraries/:id` | US4.2–4.3, US4.7 đạt |
| D12 | Sửa lộ trình (kéo thả + ↑↓⇄✕, thêm, tạo lại ngày, recompute, version) + đổi tên/nhân bản/xoá + share + in CSS | US4.4–4.7 đạt |
| D13 | Cài Ollama + pull model; Spring AI config; profile ai-fake; RAG indexer + `/ai/status` | Có đủ chunk; embedding khác null; test ai-fake xanh |
| D14 | Pipeline chat (intent, entity, FACTS, hybrid, prompt, SSE, hậu kiểm, lưu message) | `curl -N` thấy event đúng thứ tự; test hậu kiểm xanh |
| D15 | Chat FE trang `/chat` theo Figma (lịch sử hội thoại, màn trống, đang trả lời, stream, thẻ địa điểm, nguồn, tạo lại/sao chép, banner, bộ đếm, trạng thái offline) + chạy rag-eval lần 1, chỉnh prompt | US5.1–5.6 đạt; eval ≥ 80% đúng |
| **Tuần 3–4 — Admin** | | |
| D16 | Admin: địa điểm CRUD (form giá/giờ/tag/toạ độ) + reindex khi lưu | US7.1 đạt |
| D17 | Admin: review, user, dashboard + (tuỳ chọn) lời dẫn AI | US7.2–7.4 đạt |
| **Tuần 4 — Tính năng từ Figma** | | |
| D18 | Yêu thích + Điểm muốn đi BE+FE (♥ trên thẻ/chi tiết, "Thêm vào chuyến đi", tab ở `/trips`, ưu tiên vào "bắt buộc đi" khi lập AI) | US2.5 đạt; test API xanh |
| D19 | Tự lập lịch trình: form ngắn + bảng kéo thả 3 cột (thư viện, ngày/buổi, tổng chi phí) + hoạt động tự do; dùng recompute | US4.8 đạt |
| D20 | AI Copilot (intent → thao tác → recompute, hoàn tác) + panel "Nhờ AI gợi ý thêm"; khoá khi AI tắt | US4.9–4.10 đạt; test "LLM không sinh số" xanh |
| D21 | `/account` (sửa tên, lượt dùng, xoá lịch sử chat) + `/pricing` (chỉ giao diện) + rà link chết. (Avatar menu, đăng nhập/đăng ký theo Figma với nút Google khoá, 404/403 theo Figma đã làm sớm ngày 2026-11-14.) | US1.1–1.4, US8.1 đạt |
| **Tuần 5 — Hoàn thiện, demo** | | |
| D22 | Hoàn thiện seed lên ~60 địa điểm, chạy lại eval, responsive mobile, trạng thái rỗng/lỗi/đang tải, sửa bug | Chạy hết demo-checklist không lỗi chặn |
| D23 | Docker hoá full (backend + nginx FE), chạy trên máy demo, (tuỳ chọn) Cloudflare quick tunnel chỉ cho web, backup DB | Một lệnh khởi động toàn bộ; mở được trên điện thoại |
| D24 | **Buffer** + số liệu cho báo cáo (eval, thời gian phản hồi, ảnh chụp màn hình), slide | — |

**Definition of Done mỗi ngày**: tiêu chí "Xong khi" đạt; test liên quan xanh; CI xanh; không có secret trong code; commit theo Conventional Commits.

---

## 11. Rủi ro (1 tháng, 1 người)
| Rủi ro | Giảm thiểu |
|---|---|
| Không kịp tiến độ | Có D24 làm buffer + danh sách cắt bớt ở mục 1; mỗi ngày phải xong một lát cắt chạy được, không để dở dang |
| Soạn seed tốn thời gian hơn dự kiến | Làm song song mỗi tối; có template JSON; 40 địa điểm đã đủ demo, 60 là mục tiêu |
| Qwen 7B trả lời tiếng Việt chưa tốt hoặc chậm | Số liệu lấy từ FACTS; prompt ngắn; chỉnh prompt dựa trên rag-eval; fallback model 3B; demo luôn dùng GPU |
| Ollama trên Windows/Docker kết nối lỗi | Xử lý ngay ở D13 (sớm), chưa đợi đến D19 |
| Thuật toán sinh lộ trình "lạ" | Zone cố định theo tuyến du lịch thực tế; fixture test; tự kiểm tra bằng mắt với 5 kịch bản mẫu |
| Rò rỉ secret | `.env` gitignore, `.env.example`, không commit mật khẩu admin |

## Để sau
- Kiểm tra phía BE rằng mật khẩu gồm cả chữ và số (PRD US1.1). Hiện `AuthDtos` chỉ có `@Size(min = 8)`, nên FE chỉ ghi gợi ý "Tối thiểu 8 ký tự". Khi BE kiểm thêm thì cập nhật lại gợi ý ở FE. (ghi ngày 2026-11-14)
- Endpoint 🔓 nhận Bearer tuỳ chọn (API.md): hiện gửi Bearer hỏng/hết hạn tới `/places` vẫn bị 401 (resource server chặn trước permitAll). FE tự refresh rồi gọi lại nên chạy được, nhưng cần xử lý khi làm `favorite` (D18). (ghi ngày 2026-11-15)
- `GET /places` chưa hỗ trợ `favoritesOnly` (cần bảng yêu thích, D18): hiện trả 400 "Chưa hỗ trợ" thay vì bỏ qua; khi làm thì bỏ chặn trong `PlaceService.toQuery`. (ghi ngày 2026-11-15; `indoor`, `images/highlights/tips` đã làm ở D5)
- Ảnh địa điểm: 7/15 địa điểm chưa có ảnh (FE hiện nền gradient + tên loại hình); 8 ảnh hiện có là ảnh minh hoạ từ Figma. Cần ảnh thật có giấy phép khi nâng seed lên ~60 địa điểm (D18). (ghi ngày 2026-11-16)
- Nút ♥ (thẻ, trang chi tiết), "Thêm vào chuyến đi" và bộ lọc "Chỉ yêu thích" ở `/search`: nút đang hiện nhưng bị khoá ("sắp có"), bộ lọc đang ẩn; bật khi làm yêu thích/wishlist (D18). (ghi ngày 2026-11-16)
- Bundle JS FE ~512 kB (vượt ngưỡng cảnh báo 500 kB của Vite): tách code theo route (`React.lazy`) khi thêm các trang lớn (planner, chat). (ghi ngày 2026-11-16)
- Khối review trong `/places/:slug` (wireframe PRD) đã làm ở D6. (ghi ngày 2026-11-16, xong 2026-11-18)
- Review D6 (🔵, bỏ qua để kịp tiến độ): nút "Báo cáo"/"Sửa"/"Xoá" thêm `aria-label` kèm tên tác giả (hiện trùng tên); ẩn/disable "Viết review" đến khi trang 0 tải xong (đang tải thì hiện "Viết review" dù đã có review → 409); thêm unit test FE ca xoá + phân trang; e2e `review.spec.ts` mỗi lần chạy tạo 2 review với cùng `E2E_EMAIL` → chạy > 5 lần/ngày mà không khởi động lại BE sẽ 429. Khi làm admin bỏ ẩn review: cân nhắc reset `report_count`. (ghi ngày 2026-11-18)
- Review D6 vòng 2 (🔵, bỏ qua): cắt ký tự `\p{Cf}` ở cuối nội dung làm hỏng emoji cờ dạng tag (England/Scotland/Wales → cờ đen) — chỉ nên cắt danh sách cố định U+200B–200F/U+2060/U+FEFF; FE đếm độ dài bằng `trim().length` trong khi BE bỏ `\p{Cf}` (BE vẫn trả lỗi, chỉ ảnh hưởng UX); PUT/DELETE/report review không kiểm place còn PUBLISHED (list/create thì có). (ghi ngày 2026-11-18)
- Review D6 vòng 3–4 (🟢/🔵, bỏ qua): surrogate đơn lẻ lưu thành `?`; `\x1C`–`\x1F` ở hai đầu bị cắt nhưng ở giữa bị từ chối; lý do báo cáo chỉ gồm ký tự vô hình vẫn lưu; tác giả vẫn né được tự ẩn bằng xoá + đăng lại khi review mới có 1–2 báo cáo (cascade xoá báo cáo) — khi làm admin cân nhắc giữ báo cáo theo (user, place). (ghi ngày 2026-11-18)
- Review D6 vòng 5 (🔵, bỏ qua): multipart đang bật ở mọi endpoint với giới hạn mặc định 10 MB, ghi file tạm, 413 detail chung "Yêu cầu không hợp lệ" — tắt `spring.servlet.multipart.enabled` hoặc đặt `max-request-size` nhỏ cho tới khi làm upload ảnh; `BodyTooLargeException` chỉ thành 413 khi bọc trong `HttpMessageNotReadableException` (sau này có `@RequestBody String/byte[]` sẽ ra 500) — thêm `@ExceptionHandler(BodyTooLargeException.class)`. (ghi ngày 2026-11-18)
- Review D6 vòng 6 (🔵): `server.tomcat.max-http-form-post-size: 64KB` cũng giới hạn TỔNG các trường text của multipart (trước mặc định 2 MB) — trường > 64 KB → 413 detail chung "Yêu cầu không hợp lệ". Khi làm upload ảnh/form admin multipart: tách ngưỡng hoặc nâng giới hạn này. (ghi ngày 2026-11-19)
- Review D5 vòng 10 (🔵, để sau): `loadingAnnounce` khoá theo `history.state.key` thay vì pathname (Back/Forward về cùng địa điểm trong 3 s bị nuốt thông báo); `withTimeout` nhánh tự gộp gỡ listener + test đường hết giờ; bỏ `export` của `pageList` trong `Pagination.tsx` (cảnh báo `only-export-components`); truy vấn danh sách không retry 4xx (hiện `retry: 1` mặc định). (ghi ngày 2026-11-17)
- Review D7 (🟢/🔵, để sau): (1) `OpenMeteoClient` dùng `BodyHandlers.ofByteArray()` nên trần `MAX_BODY_BYTES` chỉ kiểm sau khi đã đọc hết body — đổi sang `ofInputStream()` đọc tối đa N+1 byte; (3) `/weather/suggestions` lấy top 12 theo rating rồi mới bỏ HOTEL — khi seed ~60 điểm (D18) có thể ra < 3 → lọc category trong truy vấn; (4) nhãn "Hôm nay" dựa vào `index === 0` và ngày tiêu đề lấy 1 lần — tab mở qua nửa đêm với dữ liệu cache cũ gắn nhãn sai → so `d.date` với ngày VN hiện tại; (5) ô "Khả năng mưa" lấy `current.rainProb ?? today.rainProb` nhưng nhãn không đổi → ghi rõ "trong ngày" khi dùng giá trị dự phòng; (6) thiếu IT: current OK nhưng daily lỗi ở `/suggestions`, `/suggestions` không có `max-age`. (ghi ngày 2026-11-19)
- Review D7 vòng 3 (🟢/🔵, để sau, ghi 2026-11-19): (a) chữ trên trang chủ vẫn hứa tính năng đã bỏ: `vi.ts` khối "Vì sao" "Cảnh báo khi ngày đi có mưa và gợi ý điểm vui chơi trong nhà", "Cảnh báo thời tiết và gợi ý phương án thay thế", gói Plus "Dự báo thời tiết theo lịch" → sửa cho khớp (dự báo 7 ngày + gợi ý hôm nay); (b) TECH.md 7.4 ghi `daily=weathercode` trong khi code dùng `weather_code`; (c) PARAMS.md chưa ghi FE retry 1 lần với lỗi mạng/hết giờ (chờ tệ nhất ~24 s); (d) mục "Review D7" ở trên đánh số nhảy (thiếu (2)) → đánh số lại; (e) `WeatherPage`: refetch dự báo lỗi mà còn dữ liệu cũ thì vừa hiện thẻ lỗi vừa hiện dải 7 ngày + "Cập nhật HH:mm" cũ (chưa xác minh) → thống nhất điều kiện ẩn/hiện.
- Review D7 vòng 4 (🟢/🔵, để sau, ghi 2026-11-19): (a) IT `slowBodyAfterHeadersTimesOutAndIsNotRetried` không bắt được việc gỡ `call.cancel(true)` (vẫn 503 sau 5 s nhưng kết nối bị giữ ~50 s) → server giả `countDown()` một `CountDownLatch` khi ghi body lỗi, test chờ `await(10 s)`; (b) luồng bị interrupt khi chờ Open-Meteo vẫn ghi `recentFailure` → 503 cho mọi người 1 phút (rủi ro thấp, chưa có gì interrupt luồng Tomcat); (c) `HttpClient` không đóng khi tắt context → `@PreDestroy` `shutdownNow()`; (d) executor của server giả trong IT không `shutdownNow()` ở `@AfterAll`; (e) ngưỡng 7000 ms của 2 test hết giờ chỉ dư ~1,6 s so với 5,4 s đo được — nếu CI đỏ thì nới lên ~8 s.
- Test chập chờn (ghi 2026-11-19): `ErrorHandlingHttpIT.chunkedFormPostOverLimitIs413` lỗi 1 lần trong `mvnw verify` đầy đủ (`IOException: chunked transfer encoding, state: READING_LENGTH` — client đọc phản hồi 413 khi server đóng kết nối giữa chừng); chạy riêng 3/3 xanh. Cần làm client chịu được việc server đóng kết nối sớm.
- Đã bỏ (2026-11-19, theo quyết định của người dùng): khí hậu theo tháng + "mùa đẹp nhất" + gợi ý/lập lịch trình theo tháng ở /weather (`/weather/best-time`, `?month`, V5); thời tiết trong lộ trình (`DayWeather`, cảnh báo `RAIN_OUTDOOR`, chip/thao tác Copilot "Trời mưa"). Bảng `best_time` (V2) để trống, không dùng. Không làm lại trừ khi có yêu cầu mới.
- Engine D8 (để sau, ghi 2026-11-20): (a) zone `MY_SON` là nửa ngày "có thể ghép thêm Hội An" (bảng zone) — bước 5 hiện coi mọi zone là 1 ngày trọn, chưa ghép; (b) hoán đổi ngày theo ngày đóng cửa chỉ duyệt 1 lượt, không tìm được ngày đổi thì để nguyên (D9 gắn `PLACE_CLOSED`); (c) mức chi tiêu PREMIUM mà ngân sách chỉ vừa khách sạn hạng thấp thì engine lặng lẽ chọn hạng thấp (không có mã cảnh báo riêng).
- Review D8 (🟢/🔵, để sau, ghi 2026-11-20): (a) không có ứng viên nào → `dayZones` rỗng trong khi `days` > 0 — D9 phải xử lý hoặc engine báo lỗi rõ; (b) `TripInput` có phần tử null trong `interests/mustInclude/exclude` → NPE (D10 phải chặn trước, nếu không 500); slug sở thích lạ vẫn nhận (Pref = 0); sở thích trùng gộp im lặng còn `mustInclude` trùng → 400; (c) đổi ngày đóng cửa chưa xét điểm BẮT BUỘC đóng cửa ngày đó (vd bảo tàng bắt buộc đóng Thứ Hai, zone vẫn "phần lớn mở"); (d) chưa có review nào → mọi khách sạn điểm 0, chọn id nhỏ nhất bất kể giá → thêm tiêu chí giá tăng dần trước id; (e) `budgetVnd` chưa có trần trên, tỉ lệ tính bằng double + EPS → cân nhắc số nguyên (`b * 9 / 10`) hoặc trần ở D10.
- Review D8 vòng 2 (🔵, để sau, ghi 2026-11-20): `repeatZone` xếp ngày dư theo `zoneScore` = tổng 4 ứng viên tốt nhất BAN ĐẦU, mà 4 điểm đó ngày đầu đã dùng (vd TRUNG_TAM 4×1,0 + 4×0,6 vẫn thắng NAM 8×0,9) → tính điểm trên phần còn lại `subList(used×4, used×4+4)`.
