package vn.smarttravel.payment;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

@Service
public class PaymentReceiptEmailService {
    private final JdbcClient jdbc;
    private final JavaMailSender sender;
    private final String from;

    public PaymentReceiptEmailService(JdbcClient jdbc, JavaMailSender sender,
            @Value("${app.mail.from:}") String from) {
        this.jdbc = jdbc; this.sender = sender; this.from = from;
    }

    public boolean sendReceipt(String orderRef) {
        var order = jdbc.sql("SELECT u.email, p.plan, p.amount_vnd, p.provider FROM payment_order p JOIN app_user u ON u.id=p.user_id WHERE p.order_ref=:ref AND p.status='PAID'")
            .param("ref", orderRef).query((rs,n) -> new Receipt(rs.getString("email"), rs.getString("plan"), rs.getLong("amount_vnd"), rs.getString("provider"))).optional().orElse(null);
        if (order == null || !smtpReady()) return false;
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from); message.setTo(order.email);
        message.setSubject("Danang AI · Thanh toán thành công " + orderRef);
        message.setText("Xin chào,\n\n"
            + "Thanh toán gói Danang AI " + order.plan + " đã được " + order.provider + " xác nhận.\n"
            + "Số tiền: " + String.format(java.util.Locale.forLanguageTag("vi-VN"), "%,d", order.amount) + "đ\n"
            + "Thời hạn gói: 30 ngày\nMã giao dịch: " + orderRef + "\n\n"
            + "Gói đã được cập nhật trong tài khoản Danang AI.");
        try { sender.send(message); return true; }
        catch (MailException e) { return false; }
    }

    private boolean smtpReady() {
        if (from == null || from.isBlank() || !(sender instanceof JavaMailSenderImpl impl)) return false;
        return impl.getHost() != null && !impl.getHost().isBlank()
            && impl.getUsername() != null && !impl.getUsername().isBlank()
            && impl.getPassword() != null && !impl.getPassword().isBlank();
    }

    private record Receipt(String email, String plan, long amount, String provider) {}
}
