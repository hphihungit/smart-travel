-- D17: admin đã quyết định giữ ẩn review (bấm "Ẩn") → rời hàng "Bị báo cáo". NULL = chưa xử lý.
-- "Hiện lại" đặt về NULL (kèm report_count = 0), nên báo cáo mới sau đó đưa review vào hàng đợi lại.
ALTER TABLE review ADD COLUMN moderated_at TIMESTAMPTZ;
