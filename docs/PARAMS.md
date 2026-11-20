<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 4. Tham số nghiệp vụ & enum (`PARAMS.md`, nằm trong `application.yml` dưới `app.*`)

**Enum**
- `category`: `ATTRACTION` (tham quan), `FOOD` (ăn uống), `CAFE`, `HOTEL`, `ACTIVITY` (vui chơi/trải nghiệm), `SHOPPING`.
- `price_type`: `TICKET_ADULT`, `TICKET_CHILD`, `MEAL_PER_PERSON`, `ROOM_PER_NIGHT`, `SERVICE` (cáp treo, thuê thuyền… có `label` riêng).
- `place.status`: `DRAFT`, `PUBLISHED`. `review.status`: `VISIBLE`, `HIDDEN`. `role`: `USER`, `ADMIN`. `item_type`: `HOTEL`, `VISIT`, `MEAL`.
- **Tag** (slug): `bien`, `thien-nhien`, `lich-su`, `van-hoa`, `tam-linh`, `am-thuc`, `check-in`, `gia-dinh`, `mao-hiem`, `ve-dem`, `mua-sam`, `mien-phi`.
- **Area → zone**:

| Zone (1 ngày) | Area | Ghi chú |
|---|---|---|
| `TRUNG_TAM` | Hải Châu, Sơn Trà, Liên Chiểu–Hải Vân | Gồm khu trung tâm và bán đảo Sơn Trà |
| `NAM` | Ngũ Hành Sơn, Hội An | Tuyến Ngũ Hành Sơn sáng → Hội An chiều tối |
| `BA_NA` | Bà Nà–Hòa Vang | Một ngày trọn |
| `MY_SON` | Mỹ Sơn | Nửa ngày, có thể ghép thêm Hội An |
| `CU_LAO_CHAM` | Cù Lao Chàm | Một ngày trọn, đi tàu |

**Tham số lộ trình**
| Tham số | Giá trị |
|---|---|
| Khung giờ ngày | 08:00–21:00 |
| Nhịp độ: số giờ tham quan / đệm mỗi điểm | Thư thả 5h/20' · Vừa 7h/15' · Dày 9h/10' |
| Bữa trưa / tối | 11:30–13:30, ăn 60' · 18:00–20:00, ăn 75' |
| Hệ số đường vòng (haversine) | 1.3 |
| Xe máy thuê | 30 km/h, 2.000đ/km + 150.000đ/xe/ngày, 1 xe cho 2 người lớn |
| Ô tô Grab | 30 km/h, 14.000đ/km (tối thiểu 30.000đ/chặng) |
| Đi bộ + Grab | đi bộ 4.5 km/h nếu ≤ 1.2km; xa hơn thì tính Grab bike 30 km/h, 6.000đ/km (tối thiểu 15.000đ) |
| Phòng khách sạn | ceil(người lớn / 2); trẻ em ở chung |
| Trần ngân sách khách sạn | 40% tổng |
| Dự phòng | 10% tổng (không phân bổ, nằm trong "còn lại") |
| Giá có khoảng min–max | Ước tính dùng **max** |
| Trọng số điểm | Pref 0.45 · Rating 0.25 · Pop 0.15 · Fit 0.15 · λ = 0.2 (tăng lên 0.5 nếu ngân sách tham quan/người/ngày < 300.000đ) |
| Bayesian rating | C = 5, m = rating trung bình toàn hệ thống |
| Phạt trùng loại trong ngày | ×0.8 cho mỗi điểm cùng category đã chọn |
| Số vòng sửa lỗi tối đa | 10 |

**Mức chi tiêu (`spendLevel`, D8)** — khoảng `price_level` (1–4) dùng cho khách sạn AUTO và trung vị giá bữa ăn:
| Mức | Khách sạn | Quán ăn (FOOD) |
|---|---|---|
| `SAVING` (Tiết kiệm) | 1–2 | 1 |
| `STANDARD` (Tiêu chuẩn) | 2–3 | 1–2 |
| `PREMIUM` (Cao cấp) | 3–4 | 2–4 |

**Engine bước 1–5 (D8, `itinerary/engine`)**: khách sạn AUTO chỉ xét HOTEL ở zone TRUNG_TAM/NAM có giá `ROOM_PER_NIGHT`; trần = min(40% ngân sách, floor(budget × 0,9) − bữa ăn − thuê xe − 200.000đ × ngày) (≥ 0), ưu tiên đúng hạng và ≤ trần, hạng đó không vừa thì xét mọi hạng (không cảnh báo), không cái nào vừa thì lấy rẻ nhất + `NO_HOTEL_IN_BUDGET {capVnd, hotelCostVnd}`; không có khách sạn nào có giá → không lưu trú + `NO_HOTEL_IN_BUDGET {capVnd}`. Điểm khách sạn = `bayes / ln(giá 1 đêm)`. Đi 1 ngày hoặc `NONE` → không khách sạn (kể cả đã chọn `PLACE`); `PLACE` phải là HOTEL có giá phòng (không thì 400 `lodging.placeId`). Giá bữa = trung vị `MEAL_PER_PERSON.max` của FOOD đúng hạng (chẵn → trung bình 2 giá giữa, làm tròn lên); không quán đúng hạng → mọi FOOD; không quán nào có giá → 50.000đ. Bữa ăn = 2 × ngày × (người lớn + trẻ em) × giá bữa. Xe máy = ceil(người lớn / 2) × ngày × 150.000đ. Ngân sách chi được = floor(budget × 0,9); `minBudgetVnd` = max(ceil((cố định + 200.000đ × ngày) / 0,9), ceil(khách sạn rẻ nhất / 0,4) — chỉ khi AUTO), làm tròn lên tới nghìn đồng; gửi lại đúng mức này thì không lỗi, không `NO_HOTEL_IN_BUDGET`, tham quan ≥ 200.000đ/ngày (test quét AUTO + PLACE). Chi phí tham quan cả nhóm = vé người lớn × người lớn + vé trẻ em (thiếu → vé người lớn) × trẻ em; không có vé → `MEAL_PER_PERSON` × số người (cà phê); giá `SERVICE` là tuỳ chọn, không tính. Bayes `m` = rating trung bình các địa điểm có review (không có → 0); `Bayes` trong điểm chia 5; `Pop` = ln(1+review) / ln(1+review nhiều nhất trong ứng viên). Thứ trong tuần: snapshot không có giờ mở cửa nào (vd khách sạn) coi là luôn mở; "phần lớn đóng cửa" = hơn nửa ứng viên của zone đóng ngày đó. Zone có điểm bắt buộc xếp trước (giữa chúng theo điểm), hoà điểm theo thứ tự `TRUNG_TAM, NAM, BA_NA, MY_SON, CU_LAO_CHAM`. Ngày dư (số ngày > số zone): mỗi ngày đã gán coi như dùng 4 ứng viên của zone; chọn zone còn ≥ 4 ứng viên có điểm cao nhất (không ưu tiên điểm bắt buộc), không có thì zone còn nhiều ứng viên nhất.

**Tham số khác**: access JWT 15 phút, refresh 7 ngày; rate limit đăng nhập 5/phút/IP, đăng ký 3/ngày/IP, review 10/ngày/user, chat 20/giờ khách – 60/giờ user, generate 30/giờ; review tự ẩn khi report ≥ 3; LLM temperature 0.3, num_ctx 8192, lịch sử 6 lượt, top 6 chunk, timeout 60s, tối đa 2 request LLM chạy song song; thời tiết cache 1h; toạ độ Đà Nẵng 16.0544, 108.2022; bounding box seed: lat 15.40–16.25, lng 107.80–108.80. Place API (D4): trang mặc định 12, tối đa 50; `q` ≤ 100 ký tự (đơn vị UTF-16 như `String.length()`, emoji tính 2; FE cắt `q` từ URL theo cùng đơn vị, không cắt đôi ký tự hiển thị (trình duyệt thiếu `Intl.Segmenter` thì cắt theo code point); `maxLength` của ô nhập do trình duyệt cắt theo code point); ngưỡng word_similarity ≥ 0,35 (toán tử `<%` + `set_config` cục bộ trong transaction để dùng index GIN); `nearby` ≤ 6 điểm trong 5 km (haversine); `similar` tối đa 3 điểm, chỉ lấy cùng loại hoặc cùng khu vực và không trùng `nearby` (có thể ít hơn 3 hoặc rỗng), ưu tiên cùng loại+khu vực → cùng loại → cùng khu vực → rating; autocomplete từ 2 ký tự, ≤ 8 gợi ý; `priceFrom` = giá thấp nhất trong TICKET_ADULT/MEAL_PER_PERSON/ROOM_PER_NIGHT, không có thì giá thấp nhất bất kỳ; lọc `priceMax`/sắp theo giá coi địa điểm không có giá là 0; `tags` lọc theo "có ít nhất một tag"; `openNow` theo giờ Asia/Ho_Chi_Minh (bean `Clock`), `close = 23:59` nghĩa là mở tới hết ngày; slug `autocomplete` dành riêng (`place.domain.PlaceRules.RESERVED_SLUGS`, SeedValidator chặn; form admin dùng lại); giờ mở cửa cho phép qua đêm (close < open), cấm open = close; `q/area/tags/category` chứa ký tự điều khiển → 400; `q` tối đa 100 ký tự tính trên chuỗi người dùng gõ (trước alias), autocomplete cắt bớt thay vì báo lỗi. D5 (V4): `indoor` lọc đúng giá trị (true/false), thiếu = không lọc; `images` trong DB là ảnh phụ, API trả gallery = `imageUrl` + ảnh phụ (bỏ trùng); ảnh đặt ở `frontend/public/images/places/<slug>.jpg` (đường dẫn `/images/...`); URL ảnh (`PlaceRules.isSafeImageUrl`, dùng chung seed/admin) chỉ nhận `/images/...` (chữ thường, số, `/_.-`, không `..`) hoặc `https://host/...` không có khoảng trắng hay `\` (chặn `//host`, `/\host`, `javascript:`, http); `highlights`/`tips` ≤ 6 dòng, mỗi dòng ≤ 200 ký tự; ảnh phụ ≤ 10. `GET /stats/public`: chỉ đếm PUBLISHED; `foodPlaces` = FOOD + CAFE; `categories` = số loại hình đang có địa điểm; `tags` = số tag đang được gắn; cache Caffeine 10 phút + `Cache-Control: max-age=600, public`. Trang chi tiết (FE): route loader chờ dữ liệu tối đa 1,5 s (để F5/Back khôi phục đúng vị trí cuộn; BE chậm hơn thì vẫn chuyển trang, vị trí cuộn có thể lệch); `GET /places/{slug}` không retry 4xx, retry 1 lần với 5xx/lỗi mạng/hết giờ (mỗi request tối đa 8 s → BE treo hiện "Thử lại" sau ~18 s). Review (D6): `rating` 1–5, `content` tối thiểu 10 ký tự thấy được (không tính ký tự định dạng vô hình `\p{Cf}` như U+200B/U+FEFF/ZWJ), tối đa 1000 đơn vị UTF-16; bỏ khoảng trắng (kể cả NBSP) và ký tự vô hình ở đầu/cuối; cho phép xuống dòng/tab, chặn ký tự điều khiển khác, 10 review/trang, sắp xếp `new` (mặc định)/`high`/`low`; giới hạn 10 review MỚI/ngày/user (chỉ tính lần tạo thành công; 400/404/409, sửa/xoá không tính; hai request song song lúc còn 1 lượt có thể cùng lọt); `avg_rating` (làm tròn 2 số) và `review_count` chỉ tính review VISIBLE, tính lại trong cùng transaction khi tạo/sửa/xoá/tự ẩn (khoá dòng place để các ghi đồng thời không lệch); report thứ 3 tự ẩn review; tác giả không xoá được review đang ẩn (409 `REVIEW_HIDDEN`: xoá sẽ cascade mất báo cáo rồi đăng lại để né ẩn). Body request (trừ multipart) ≤ 64 KB (`RequestSizeConfig`, filter ngay sau Spring Security, đếm byte cả body chunked → 413); `FormContentFilter` đã tắt (đọc hết body form PUT/PATCH/DELETE trước Security); form POST do Tomcat tự đọc nên dùng `server.tomcat.max-http-form-post-size: 64KB` (vượt → 413); nội dung review thô > 4000 ký tự → 400 trước khi xử lý. Xoá user thì review bị xoá theo (cascade) nhưng rating KHÔNG tự tính lại — chưa có chức năng xoá user. 7 ảnh seed là ảnh minh hoạ lấy từ thiết kế Figma (không phải ảnh chụp thực tế, ghi ở `image_credit`); `highlights`/`tips`/`indoor` do AI nhập từ kiến thức chung, phải kiểm chứng trước khi demo. Thời tiết (D7): Open-Meteo `timezone=Asia/Ho_Chi_Minh`, lấy 8 ngày (dư 1 ngày cho lúc qua nửa đêm), `/forecast` trả 7 ngày đầu; cache Caffeine: current 15 phút, daily 1 giờ; mỗi request tới Open-Meteo timeout 5 s (connect 3 s), lỗi thì 1 phút không gọi lại (trả 503 ngay); dữ liệu daily cũ qua nửa đêm thì bỏ các ngày đã qua. "Hôm nay mưa" = mã WMO đang có mưa (51–67, 80–82, 95–99) hoặc xác suất mưa trong ngày ≥ 60%. Open-Meteo lỗi → `/forecast` và `/suggestions` đều 503, FE hiện thông báo + "Thử lại" (gọi lại cả hai). FE gọi /forecast tối đa 12 s, không retry lỗi từ BE.

---

