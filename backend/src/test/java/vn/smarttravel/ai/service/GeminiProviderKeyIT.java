package vn.smarttravel.ai.service;

import com.google.genai.Client;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import vn.smarttravel.FixedClockTestConfiguration;
import vn.smarttravel.TestcontainersConfiguration;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Key đi đúng đường thật: biến API_KEY_AI → placeholder `${API_KEY_AI:}` trong application.yml → Client. Lỗi đã gặp
 * khi chạy thật: Client nhận nguyên chuỗi "${app.ai.gemini.api-key:}" (Gemini trả API_KEY_INVALID).
 */
@Import({TestcontainersConfiguration.class, FixedClockTestConfiguration.class})
@SpringBootTest(properties = {"spring.profiles.active=", "API_KEY_AI=  AQ.fake-key-for-test_0123456789  "})
class GeminiProviderKeyIT {

    @Autowired Client client;
    @Autowired AiStatus status;

    @Test
    void clientGetsTheResolvedKeyAndStatusIsOnline() {
        assertThat(client.apiKey()).isEqualTo("AQ.fake-key-for-test_0123456789");
        assertThat(client.vertexAI()).isFalse();
        assertThat(status.online()).isTrue();
    }
}
