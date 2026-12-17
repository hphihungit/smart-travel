package vn.smarttravel.ai.service;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.google.genai.GoogleGenAiChatModel;
import org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import vn.smarttravel.FixedClockTestConfiguration;
import vn.smarttravel.TestcontainersConfiguration;
import vn.smarttravel.ai.rag.RagRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cấu hình mặc định (Gemini, không profile ai-fake) khi CHƯA có key: app vẫn khởi động (trước đây autoconfig
 * embedding chuyển sang Vertex AI và đòi project-id), chat tắt, bean Gemini được chọn thay Ollama.
 */
@Import({TestcontainersConfiguration.class, FixedClockTestConfiguration.class})
@SpringBootTest(properties = {"spring.profiles.active=", "API_KEY_AI="})
@AutoConfigureMockMvc
class GeminiProviderIT {

    @Autowired MockMvc mvc;
    @Autowired ApplicationContext ctx;
    @Autowired RagRepository rag;

    @Test
    void startsWithoutKeyUsesGeminiBeansAndReportsAiOffline() throws Exception {
        assertThat(ctx.getEnvironment().getActiveProfiles()).isEmpty();
        assertThat(ctx.getBean(ChatModel.class)).isInstanceOf(GoogleGenAiChatModel.class);
        assertThat(ctx.getBean(EmbeddingModel.class)).isInstanceOf(GoogleGenAiTextEmbeddingModel.class);
        assertThat(ctx.getBeansOfType(OllamaAiStatus.class)).isEmpty();
        assertThat(ctx.containsBean(GeminiAiConfig.QUERY_EMBEDDING_OPTIONS)).isTrue();
        assertThat(rag.embeddingModel()).isEqualTo("google-genai:gemini-embedding-001@1024");

        mvc.perform(get("/api/v1/ai/status"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.online").value(false));
    }
}
