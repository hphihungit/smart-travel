# Nguồn dữ liệu seed địa điểm

File này chỉ để tra cứu nội bộ; web không hiện nguồn theo từng địa điểm. Seed: `backend/src/main/resources/seed/places.json` (62 địa điểm, lấy và gộp ngày 2026-12-17).

## Nguồn

| Dữ liệu | Nguồn | Ghi chú |
|---|---|---|
| Toạ độ, tên, địa chỉ, giờ mở cửa (khi có) | OpenStreetMap qua Overpass API và Nominatim | Giấy phép ODbL: ghi công "© OpenStreetMap" ở footer. Làm tròn 4 chữ số thập phân (~10 m). |
| Giá vé, giờ mở cửa các điểm tham quan | Cổng du lịch TP Đà Nẵng: [Plan Your Da Nang Journey 2026 – Updated Admission Prices](https://danangfantasticity.com/en/news/plan-your-da-nang-journey-2026-updated-admission-prices-for-attractions-and-tourist-sites) (đăng 22/01/2026) | Giá có phân biệt cư dân / người Việt / khách quốc tế thì ghi khoảng min–max, nhãn nói rõ từng mức. Engine dùng mức cao (max). |
| Giá mì Quảng 1A | mia.vn (cẩm nang du lịch) | 25.000–40.000 đ |
| Giá một bữa Morning Glory | Vietnam Airlines, vietnamtourism.com (hướng dẫn nhà hàng Hội An) | 100.000–300.000 đ/người, tham khảo |
| Giá phòng khách sạn | Ước theo mặt bằng giá trên các trang đặt phòng (Kayak, HotelsCombined…) | Chỉ là khoảng tham khảo, đổi theo mùa; nhãn ghi "(tham khảo, đổi theo mùa)". |
| Ảnh gallery (`images`, ảnh bìa của điểm chưa có ảnh) | Wikimedia Commons (ảnh thật, giấy phép CC BY / CC BY-SA / CC0 / public domain), dùng link ảnh thu nhỏ 1920px của Commons, không chép về repo | Chọn tay ngày 2026-12-17: ảnh có toạ độ gần điểm hoặc tên file/mô tả nêu đúng địa điểm, rộng ≥ 1600 px. Không dùng ảnh món ăn/nơi khác để thay. Tác giả + giấy phép + link lưu ở `imageCredits` và hiện dưới ảnh lớn ở trang chi tiết. |
| Mô tả, điểm nổi bật, lưu ý | Tự viết | Không chép mô tả/đánh giá của trang khác. |

Không dùng Google Maps, TripAdvisor, Foody (điều khoản sử dụng, bản quyền nội dung).

## Chưa có / cần kiểm chứng

- Quán ăn không tìm được giá đáng tin → `prices: []` (web hiện "Chưa có giá"; engine dùng giá bữa trung vị).
- Bán đảo Sơn Trà, Nhà thờ Chính tòa, Chợ Cồn, Công viên APEC, Bãi biển Non Nước, Biển An Bàng, Biển Cửa Đại, Làng Nam Ô, Nhà trưng bày Hoàng Sa, Tượng Phật Phước Lý, Triêm Tây và các quán/khách sạn không có giờ trên OSM → `hours: null`.
- Toạ độ Cầu Tình Yêu ước theo vị trí cầu Rồng (bờ đông) trên OSM, sai số ~100 m. Biển An Bàng lấy theo cụm quán ven biển trên OSM.
- Bảo tàng Quân khu 5: bảng giá chỉ ghi vé khách quốc tế 60.000 đ → để trống giá.
- Các điểm có sẵn từ trước (15 điểm D3) giữ nguyên mô tả; giá/giờ Bà Nà, Hội An, Mỹ Sơn, Cù Lao Chàm, Bảo tàng Chăm, Ngũ Hành Sơn đã cập nhật theo bảng giá 2026.
