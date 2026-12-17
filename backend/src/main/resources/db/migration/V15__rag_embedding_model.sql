-- Ghi model đã tạo vector của từng chunk. Đổi model embedding (vd bge-m3 → Gemini, cùng 1024 chiều nhưng khác
-- không gian vector) thì vector cũ bị coi như chưa embed: không dùng khi tìm kiếm, indexer embed lại.
-- Dòng cũ để NULL (không biết chắc model nào) → embed lại một lần.
ALTER TABLE rag_chunk ADD COLUMN embedding_model VARCHAR(100);
