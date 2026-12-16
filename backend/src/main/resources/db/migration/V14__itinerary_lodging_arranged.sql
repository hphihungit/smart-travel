-- 2026-12-15: lodging NONE mà không có prearranged LODGING giờ nghĩa là "chưa có lưu trú" (cảnh báo NO_HOTEL_IN_BUDGET
-- khi sửa/lưu lại). Trước bản này AUTO lấy khách sạn rẻ nhất (chỉ ra NONE khi không có khách sạn nào có giá — hiếm), nên
-- lộ trình AI nhiều ngày đã lưu với NONE gần như luôn là do người dùng chọn "Không cần / đã có chỗ ở" → ghi rõ LODGING để
-- không hiện cảnh báo sai. Không tăng version (nội dung không đổi
-- nghĩa; bản nháp đang mở vẫn lưu được).
UPDATE itinerary
SET plan = jsonb_set(plan, '{request,prearranged}',
                     COALESCE(NULLIF(plan #> '{request,prearranged}', 'null'::jsonb), '[]'::jsonb) || '["LODGING"]'::jsonb)
WHERE mode = 'AI'
  AND days > 1
  AND plan #>> '{request,lodging,mode}' = 'NONE'
  AND NOT COALESCE(NULLIF(plan #> '{request,prearranged}', 'null'::jsonb), '[]'::jsonb) @> '["LODGING"]'::jsonb;
