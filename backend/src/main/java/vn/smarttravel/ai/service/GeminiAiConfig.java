package vn.smarttravel.ai.service;

import com.google.genai.Client;
import org.springframework.ai.embedding.EmbeddingOptions;
import org.springframework.ai.google.genai.embedding.GoogleGenAiEmbeddingConnectionDetails;
import org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingOptions;
import org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingOptions.TaskType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/**
 * Gemini API (ADR 0006), provider mặc định khi không có profile `ollama` / `ai-fake`.
 *
 * <p>Tự dựng {@link Client} và {@link GoogleGenAiEmbeddingConnectionDetails} (autoconfig lùi lại nhờ
 * {@code @ConditionalOnMissingBean}): autoconfig kết nối embedding của Spring AI chạy ở MỌI profile và thiếu key thì
 * chuyển sang chế độ Vertex AI, đòi project-id → app không khởi động. Ở đây luôn dùng chế độ Gemini Developer API;
 * thiếu key thì dùng giá trị giữ chỗ — app vẫn chạy, {@code /ai/status} = false nên chat bị khoá.
 *
 * <p>Key đọc qua {@link Environment#getProperty}, KHÔNG dùng {@code @Value}: {@code Client} bị tạo sớm (trước khi
 * Spring gắn bộ thay placeholder cho {@code @Value}) nên {@code @Value} nhận nguyên chuỗi {@code "${app.ai…}"} — đã gặp
 * khi chạy thật 2026-12-17 (Gemini trả API_KEY_INVALID, {@code /ai/status} vẫn true).
 */
@Configuration(proxyBeanMethods = false)
public class GeminiAiConfig {

    /** Tên bean options khi embed CÂU HỎI (khác task type với lúc index chunk). */
    public static final String QUERY_EMBEDDING_OPTIONS = "queryEmbeddingOptions";

    static final String API_KEY_PROPERTY = "app.ai.gemini.api-key";

    /** Key giữ chỗ khi chưa cấu hình; Gemini từ chối, không bao giờ được gửi vì chat bị khoá. */
    static final String MISSING_KEY = "missing-api-key";

    @Bean
    Client googleGenAiClient(Environment env) {
        return Client.builder().vertexAI(false).apiKey(apiKeyOrPlaceholder(env)).build();
    }

    @Bean
    GoogleGenAiEmbeddingConnectionDetails googleGenAiEmbeddingConnectionDetails(Client client, Environment env) {
        return GoogleGenAiEmbeddingConnectionDetails.builder()
            .apiKey(apiKeyOrPlaceholder(env))
            .genAiClient(client)
            .build();
    }

    /** Key đã cấu hình (đã bỏ khoảng trắng hai đầu) hoặc rỗng. */
    static String apiKey(Environment env) {
        return env.getProperty(API_KEY_PROPERTY, "").strip();
    }

    private static String apiKeyOrPlaceholder(Environment env) {
        String key = apiKey(env);
        return key.isEmpty() ? MISSING_KEY : key;
    }

    @Configuration(proxyBeanMethods = false)
    @Profile("!ollama & !ai-fake")
    static class Active {

        /**
         * Online = đã cấu hình key. Không gọi thử Gemini định kỳ (tốn hạn mức; dịch vụ cloud luôn bật); lỗi lúc gọi
         * (hết hạn mức, key sai) trả event lỗi cho từng câu chat.
         */
        @Bean
        AiStatus geminiAiStatus(Environment env) {
            boolean configured = !apiKey(env).isEmpty();
            return () -> configured;
        }

        /** Embed câu hỏi với RETRIEVAL_QUERY; chunk được index với RETRIEVAL_DOCUMENT (application.yml). */
        @Bean(QUERY_EMBEDDING_OPTIONS)
        EmbeddingOptions queryEmbeddingOptions(Environment env) {
            return GoogleGenAiTextEmbeddingOptions.builder()
                .model(env.getRequiredProperty("spring.ai.google.genai.embedding.text.model"))
                .dimensions(env.getRequiredProperty("spring.ai.google.genai.embedding.text.dimensions", Integer.class))
                .taskType(TaskType.RETRIEVAL_QUERY)
                .build();
        }
    }
}
