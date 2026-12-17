# ADR 0006: Chat RAG dùng Gemini API thay model local

**Ngày**: 2026-12-17 (theo yêu cầu người dùng: chat quá chậm).

**Bối cảnh**: Ollama `qwen2.5:7b-instruct` chạy CPU trên máy dev đọc prompt ~10 token/s, sinh ~2,8 token/s →
~70 s/câu trên máy, ~156 s qua VPS + Tailscale; chat chỉ chạy khi máy cá nhân bật. Model 3B nhanh gấp đôi nhưng bịa giờ.
Không có GPU dùng được (docs/SETUP.md).

**Quyết định**: mặc định gọi Gemini API (Google AI Studio, key `API_KEY_AI`) qua `spring-ai-starter-model-google-genai`:
chat `gemini-3.5-flash-lite` (`thinking-level` LOW; `gemini-2.5-flash` không còn mở cho key mới), embedding `gemini-embedding-001` cắt 1024 chiều (giữ cột `vector(1024)`),
task type `RETRIEVAL_DOCUMENT` cho chunk và `RETRIEVAL_QUERY` cho câu hỏi. Ollama giữ làm tuỳ chọn qua profile `ollama`.

**Giữ nguyên**: pipeline RAG, intent, DỮ KIỆN từ DB, hậu kiểm giá (`PriceAudit`) — LLM vẫn không phải nguồn của con số.
Web vẫn chạy khi thiếu key / Gemini lỗi; chỉ chat tắt.

**Hệ quả**:
- Câu hỏi của người dùng và ngữ cảnh RAG (mô tả địa điểm, review) được gửi tới Google. Gói miễn phí có giới hạn lượt
  và Google có thể dùng dữ liệu để cải thiện dịch vụ; gói trả phí thì không (xem điều khoản Gemini API).
- Đổi model embedding → vector cũ không dùng được: cột `rag_chunk.embedding_model` (V15), vector khác model coi như chưa
  embed và được embed lại khi khởi động.
- Hết hạn mức / mạng lỗi → câu đó trả `AI_ERROR`; `/ai/status` chỉ xét đã có key (không gọi thử để khỏi tốn hạn mức).
