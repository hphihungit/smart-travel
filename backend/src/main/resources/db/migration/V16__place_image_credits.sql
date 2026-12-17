-- Ghi công từng ảnh (tác giả, giấy phép, nguồn) — bắt buộc với ảnh giấy phép CC lấy từ Wikimedia Commons.
-- Khoá là URL ảnh (image_url hoặc một phần tử của images), giá trị là dòng ghi công hiện dưới ảnh.
-- Khoá theo URL nên đổi thứ tự ảnh không làm lệch ghi công; image_credit cũ vẫn dùng cho ảnh đại diện.
ALTER TABLE place
    ADD COLUMN image_credits JSONB NOT NULL DEFAULT '{}'::jsonb;
