<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 1. Phạm vi

### Trong phạm vi (MVP)
| Epic | Nội dung |
|---|---|
| E1 Tài khoản | Đăng ký, đăng nhập, đăng xuất bằng email + mật khẩu (không xác thực email). Role USER/ADMIN |
| E2 Khám phá | Trang chủ; tìm kiếm có dấu/không dấu kèm bộ lọc; trang chi tiết (giá, giờ mở cửa, review, bản đồ nhỏ, gần đây); trang bản đồ |
| E3 Review | Viết/sửa/xoá review của mình (1 review mỗi địa điểm), báo cáo review; rating trung bình |
| E4 Lộ trình | Form tạo lộ trình → thuật toán sinh kết quả → xem theo ngày + bản đồ tuyến → lưu, sửa (đổi thứ tự/xoá/thêm, tính lại), chia sẻ qua link, in/PDF bằng trình duyệt |
| E5 Chatbot | Widget chat có stream, RAG kết hợp FACTS từ DB, trích nguồn, cảnh báo giá |
| E6 Thời tiết | Dự báo 7 ngày (Open-Meteo) + điểm "thời điểm nên đi" theo tháng |
| E7 Admin | CRUD địa điểm (kèm giá, giờ mở cửa, tag), ẩn/hiện review, khoá user, thống kê số lượng, reindex AI |

### Ngoài phạm vi (không làm trong 1 tháng)
Đa tỉnh; upload ảnh; đăng nhập Google; xác thực email; đa ngôn ngữ; kéo thả (thay bằng nút ↑↓); PDF render phía server; SSR/SEO; CI/CD tự động deploy; Prometheus/k6; audit log; import CSV qua UI; thông báo/email; thanh toán/đặt chỗ.

### Thứ tự cắt bớt nếu bị trễ
(1) lời dẫn AI cho lộ trình → (2) thống kê admin → (3) trang `/map` riêng (giữ bản đồ trong trang chi tiết/lộ trình) → (4) sửa lộ trình (chỉ còn xem/lưu/chia sẻ) → (5) thời tiết trong planner.

---

## 2. User stories & tiêu chí nghiệm thu (AC)

**E1 — Tài khoản**
- **US1.1 Đăng ký**: email hợp lệ, mật khẩu ≥ 8 ký tự gồm chữ và số, tên hiển thị 2–50 ký tự. AC: email trùng thì báo "Email đã được sử dụng" (409 `EMAIL_TAKEN`); thành công thì tự đăng nhập và quay về trang trước đó.
- **US1.2 Đăng nhập/đăng xuất**: sai thông tin thì báo chung "Email hoặc mật khẩu không đúng" (không tiết lộ email có tồn tại không); quá 5 lần/phút thì 429. Reload trang vẫn giữ đăng nhập (refresh cookie 7 ngày). Đăng xuất thì thu hồi refresh token.
- **US1.3 Phân quyền**: chưa đăng nhập mà vào trang cần đăng nhập thì chuyển tới `/login?next=...`. USER vào `/admin` thì thấy trang 403.

**E2 — Khám phá**
- **US2.1 Tìm kiếm**: "ba na", "Bà Nà", "bana" đều ra Bà Nà Hills trong top 3. Bộ lọc gồm loại, khu vực, tag, giá tối đa, rating tối thiểu, sắp xếp (liên quan / rating / giá tăng). Bộ lọc nằm trên URL nên share link được. 12 kết quả mỗi trang. Không có kết quả thì hiện gợi ý xoá bớt bộ lọc.
- **US2.2 Gợi ý khi gõ**: sau 2 ký tự, debounce 250ms, hiện tối đa 8 gợi ý (tên + khu vực); Enter thì mở trang kết quả.
- **US2.3 Chi tiết địa điểm**: ảnh, tên, loại, khu vực, địa chỉ, rating (số lượt), tag, mô tả, bảng giá (nhãn, min–max, "khảo sát tháng MM/YYYY"), giờ mở cửa 7 ngày (đánh dấu hôm nay, trạng thái "Đang mở/Đã đóng"), bản đồ nhỏ, 6 địa điểm gần nhất (kèm km), danh sách review. Nút "Hỏi AI về địa điểm này" mở chat có điền sẵn câu hỏi.
- **US2.4 Bản đồ**: marker có cluster, màu theo loại; bấm vào thì hiện popup (tên, rating, giá từ, link). Lọc theo loại và khu vực.

**E3 — Review**
- **US3.1 Viết review**: cần đăng nhập; chấm 1–5 sao, nội dung 10–1000 ký tự. Mỗi user một review cho mỗi địa điểm; nếu đã có review thì nút chuyển thành "Sửa review". Rating trung bình cập nhật ngay sau khi gửi.
- **US3.2 Báo cáo**: mỗi user báo cáo một review tối đa một lần; review đạt ≥ 3 báo cáo thì tự ẩn và chờ admin. Không được báo cáo review của chính mình.
- **US3.3 Hiển thị**: sắp xếp mới nhất / rating cao / rating thấp, 10 review mỗi trang; nội dung hiển thị dạng text thuần (không render HTML).

**E4 — Lộ trình**
- **US4.1 Tạo lộ trình**: form một trang gồm: ngày bắt đầu, số ngày (1–5), số người lớn (1–10) / trẻ em (0–10), ngân sách tổng (VND, ≥ 500.000), sở thích (chọn 1–5 tag), nhịp độ (Thư thả/Vừa/Dày), phương tiện (Đi bộ+Grab / Xe máy thuê / Ô tô Grab), khách sạn (tự chọn / chọn cụ thể / không cần), địa điểm bắt buộc (tối đa 5), địa điểm loại trừ. AC: kết quả trả về dưới 1 giây; có tổng chi phí chia theo lưu trú/ăn/vé/di chuyển; mọi điểm nằm trong giờ mở cửa; tổng ≤ ngân sách, nếu vượt thì có cảnh báo rõ ràng; ngân sách quá thấp thì báo "Ngân sách tối thiểu khoảng X đ".
- **US4.2 Xem lộ trình**: tab theo ngày; timeline gồm giờ, tên, loại (tham quan/ăn/khách sạn), thời gian di chuyển từ điểm trước, chi phí; bản đồ có đường nối theo thứ tự; thời tiết dự báo của ngày đó (nếu trong vòng 7 ngày tới) hoặc đánh giá theo tháng; danh sách cảnh báo.
- **US4.3 Lưu**: cần đăng nhập (nếu chưa thì đăng nhập xong quay lại và giữ kết quả). Có trang "Lộ trình của tôi" (tên, ngày, số ngày, tổng tiền).
- **US4.4 Sửa**: nút ↑↓ để đổi thứ tự trong ngày, chuyển một mục sang ngày khác, xoá mục, thêm địa điểm (ô tìm kiếm). Sau mỗi lần sửa thì gọi `recompute` để tính lại giờ, tiền và cảnh báo. Lưu kèm `version`: nếu đã bị sửa ở tab khác thì báo 409 và yêu cầu tải lại.
- **US4.5 Chia sẻ**: bật/tắt link chia sẻ; người có link xem được (chỉ đọc) mà không cần đăng nhập; tắt chia sẻ thì link trả về 404.
- **US4.6 In/PDF**: nút "In / Lưu PDF" dùng CSS `@media print` (ẩn header và nút, mỗi ngày một trang); tiếng Việt hiển thị đúng.

**E5 — Chatbot**
- **US5.1 Hỏi đáp**: widget ở mọi trang và trang `/chat`. Token đầu tiên xuất hiện trong vòng 3 giây (có GPU), câu trả lời hiện dần. Câu trả lời có thẻ nguồn bấm được (mở trang địa điểm).
- **US5.2 Đúng dữ liệu**: hỏi giá, giờ mở cửa hay rating thì con số phải khớp DB 100%. Nếu trong câu trả lời có số tiền không khớp FACTS thì hiện banner "Giá có thể chưa chính xác, xem chi tiết tại…".
- **US5.3 Ngoài phạm vi**: câu hỏi không liên quan du lịch Đà Nẵng, hoặc DB không có dữ liệu, thì bot nói rõ là không có thông tin, không bịa.
- **US5.4 Ngữ cảnh**: nhớ 6 lượt gần nhất trong phiên; hiểu câu nối tiếp như "còn giờ mở cửa thì sao?" (lấy địa điểm vừa nhắc).
- **US5.5 Khi AI tắt**: widget hiện "Trợ lý AI đang bảo trì", ô nhập bị khoá; phần còn lại của website vẫn chạy bình thường.
- **US5.6 Giới hạn**: khách tối đa 20 tin/giờ, user 60 tin/giờ; vượt thì 429 kèm thông báo.

**E6 — Thời tiết**
- **US6.1**: trang chủ có dự báo 7 ngày (icon, nhiệt độ min/max, xác suất mưa) và đánh giá tháng hiện tại (1–5 sao + ghi chú). Open-Meteo lỗi thì ẩn khối thời tiết, không làm lỗi cả trang.

**E7 — Admin**
- **US7.1 Địa điểm**: bảng có tìm kiếm, lọc theo trạng thái; form tạo/sửa gồm thông tin, toạ độ (chọn trên bản đồ), tag, giá (nhiều dòng), giờ mở cửa 7 ngày; chuyển trạng thái DRAFT/PUBLISHED. Lưu xong thì địa điểm được reindex AI tự động (bất đồng bộ).
- **US7.2 Review**: lọc "bị báo cáo"/"đã ẩn"; ẩn hoặc hiện lại review.
- **US7.3 User**: danh sách, khoá/mở khoá. User bị khoá không đăng nhập được.
- **US7.4 Dashboard**: số địa điểm, user, review, lộ trình, tin chat trong 7 ngày; trạng thái AI (online/offline, số chunk, số chunk chưa embed); nút "Reindex toàn bộ".

---

## 3. Wireframe (text)

**Layout chung**: Header `[Logo] Khám phá | Lập lộ trình | Bản đồ | [Đăng nhập]/[Avatar▾: Lộ trình của tôi, Admin, Đăng xuất]` · Footer · bong bóng chat 💬 ở góc phải dưới. Mobile: menu hamburger, bộ lọc dạng drawer.

```
/  TRANG CHỦ
┌──────────────────────────────────────────────────────────┐
│  Khám phá Đà Nẵng                                        │
│  [🔍 Tìm địa điểm, món ăn, khu vực...        ] [Tìm]     │
│  (Trung tâm)(Sơn Trà)(Ngũ Hành Sơn)(Bà Nà)(Hội An)(...)  │
├───────────────────────────┬──────────────────────────────┤
│ Thời tiết 7 ngày          │ Tháng 11: ★★☆☆☆ Mùa mưa bão,│
│ ☀32° ⛅30° 🌧28° ...      │ hạn chế đi biển, Cù Lao Chàm│
├───────────────────────────┴──────────────────────────────┤
│ Nổi bật                                                  │
│ [ảnh][ảnh][ảnh]  card: Tên · Khu vực · ★4.6 (120) · Từ 0đ│
│ [ảnh][ảnh][ảnh]                                          │
│        [ ✨ Tạo lộ trình bằng AI ]                         │
└──────────────────────────────────────────────────────────┘

/search?q=&category=&area=&tags=&priceMax=&ratingMin=&sort=&page=
┌─────────────┬────────────────────────────────────────────┐
│ BỘ LỌC      │ [🔍 q.............]   [Danh sách|Bản đồ]   │
│ Loại   ☐☐☐  │ Tìm thấy 23 địa điểm      Sắp xếp [Liên quan▾]
│ Khu vực ☐☐  │ ┌card┐ ┌card┐ ┌card┐                       │
│ Tag (chip)  │ └────┘ └────┘ └────┘   ... 12/trang        │
│ Giá ≤ [——●] │ « 1 2 3 »                                  │
│ Rating ≥ ★3 │ (rỗng: "Không tìm thấy" + [Xoá bộ lọc])    │
│ [Xoá lọc]   │                                            │
└─────────────┴────────────────────────────────────────────┘

/places/:slug
┌──────────────────────────────────────────────────────────┐
│ [Ảnh lớn]                                                │
│ Bà Nà Hills · Điểm tham quan · Bà Nà–Hòa Vang  ★4.5 (210)│
│ #thiên-nhiên #check-in #gia-đình   📍địa chỉ  🟢Đang mở   │
│ [➕ Thêm vào lộ trình] [💬 Hỏi AI]                         │
├────────────────────────────┬─────────────────────────────┤
│ Mô tả...                   │ GIÁ (khảo sát 10/2026)      │
│                            │ Vé người lớn 850k–900k      │
│ REVIEW  [Viết review]      │ Vé trẻ em    700k           │
│ Sắp xếp [Mới nhất▾]        │ GIỜ MỞ CỬA                  │
│ ★★★★★ An · 2 ngày trước    │ T2–CN 07:00–22:00 (hôm nay) │
│ nội dung...      [Báo cáo] │ [Bản đồ nhỏ]                │
│ « 1 2 »                    │ GẦN ĐÂY: 6 mục (km)         │
└────────────────────────────┴─────────────────────────────┘

/planner
┌──────────────────────────────────────────────────────────┐
│ Ngày đi [📅]  Số ngày [3▾]  Người lớn [2] Trẻ em [0]     │
│ Ngân sách [ 6.000.000 ] đ                                │
│ Sở thích (1–5): (biển)(ẩm thực)(lịch sử)(check-in)...    │
│ Nhịp độ ( )Thư thả (•)Vừa ( )Dày                         │
│ Di chuyển (•)Xe máy thuê ( )Ô tô Grab ( )Đi bộ+Grab      │
│ Khách sạn (•)Tự chọn ( )Chọn cụ thể [🔍] ( )Không cần    │
│ Bắt buộc đi [🔍 + chip]   Loại trừ [🔍 + chip]           │
│                     [ ✨ Tạo lộ trình ]                    │
└──────────────────────────────────────────────────────────┘
   → Gửi xong thì hiển thị kết quả dạng ItineraryView (chưa lưu) + [Lưu lộ trình]

ItineraryView  (/itineraries/:id, /share/:token, preview)
┌──────────────────────────────────────────────────────────┐
│ Đà Nẵng 3 ngày · 2 người · 15–17/11  [Lưu][Chia sẻ][In]  │
│ Tổng 5.640.000đ / 6.000.000đ  ▓▓▓▓▓▓▓▓░ (lưu trú|ăn|vé|đi)│
│ ⚠ Cảnh báo (nếu có)                                      │
│ [Ngày 1][Ngày 2][Ngày 3]          🌧 27–30°C, mưa 60%     │
├────────────────────────────┬─────────────────────────────┤
│ 08:00 🏨 Khách sạn X       │                             │
│   ↓ 15 phút                │      BẢN ĐỒ TUYẾN           │
│ 08:15–10:15 🏛 Ngũ Hành Sơn │   (marker đánh số 1..n,     │
│   40.000đ  [↑][↓][⇄][✕]    │    polyline theo thứ tự)    │
│ 11:45–12:45 🍜 Mì Quảng Y   │                             │
│ ...                        │                             │
│ [+ Thêm địa điểm]          │                             │
├────────────────────────────┴─────────────────────────────┤
│ ✨ Giới thiệu của AI (stream, có thể có hoặc không)        │
└──────────────────────────────────────────────────────────┘
   ⇄ = chuyển sang ngày khác. Ở chế độ chia sẻ/in thì ẩn các nút sửa.

Chat widget (360×520, mobile thì toàn màn hình)
┌ Trợ lý du lịch Đà Nẵng        [↗ mở trang][✕] ┐
│ Gợi ý: (Vé Bà Nà bao nhiêu?)(Ăn gì ở Hội An?) │
│ 🧑 Vé Bà Nà bao nhiêu?                         │
│ 🤖 Vé người lớn 850.000–900.000đ [P3]...▌      │
│   [📍 Bà Nà Hills]  (thẻ nguồn)                │
│   ⚠ Giá có thể chưa chính xác... (nếu có)      │
│ [Nhập câu hỏi...                    ] [Gửi]    │
└────────────────────────────────────────────────┘

/admin  (sidebar: Tổng quan | Địa điểm | Review | Người dùng)
 Tổng quan: 5 thẻ số liệu + AI: 🟢 online · 312 chunk · 0 chưa embed [Reindex]
 Địa điểm: [🔍][Trạng thái▾][+ Thêm]  bảng: Tên|Loại|Khu vực|★|Trạng thái|Sửa
 Form: Thông tin | Toạ độ (bản đồ click) | Tag | Giá (+dòng) | Giờ mở cửa 7 dòng | [Lưu]
```

---

