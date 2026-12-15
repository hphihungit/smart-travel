package vn.smarttravel.payment;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import vn.smarttravel.common.error.ApiException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

@Service
public class PaymentService {
    private static final DateTimeFormatter VNP_TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final Map<String, Long> PRICES = Map.of("PLUS", 79_000L, "PREMIUM", 199_000L);
    private final JdbcClient jdbc;
    private final RestClient http;
    private final PaymentReceiptEmailService receipts;
    private final String frontendUrl, backendUrl;
    private final String vnpTmnCode, vnpHashSecret, vnpUrl;
    private final String momoPartnerCode, momoAccessKey, momoSecretKey, momoEndpoint;

    public PaymentService(JdbcClient jdbc, RestClient.Builder rest, PaymentReceiptEmailService receipts,
            @Value("${app.payment.frontend-url:http://localhost:5173}") String frontendUrl,
            @Value("${app.payment.backend-url:http://localhost:8080}") String backendUrl,
            @Value("${app.payment.vnpay.tmn-code:}") String vnpTmnCode,
            @Value("${app.payment.vnpay.hash-secret:}") String vnpHashSecret,
            @Value("${app.payment.vnpay.url:}") String vnpUrl,
            @Value("${app.payment.momo.partner-code:}") String momoPartnerCode,
            @Value("${app.payment.momo.access-key:}") String momoAccessKey,
            @Value("${app.payment.momo.secret-key:}") String momoSecretKey,
            @Value("${app.payment.momo.endpoint:}") String momoEndpoint) {
        this.jdbc = jdbc; this.http = rest.build(); this.receipts = receipts; this.frontendUrl = stripSlash(frontendUrl);
        this.backendUrl = stripSlash(backendUrl);
        this.vnpTmnCode = vnpTmnCode; this.vnpHashSecret = vnpHashSecret; this.vnpUrl = vnpUrl;
        this.momoPartnerCode = momoPartnerCode; this.momoAccessKey = momoAccessKey;
        this.momoSecretKey = momoSecretKey; this.momoEndpoint = momoEndpoint;
    }

    public Checkout create(long userId, String rawPlan, String provider, String ip) {
        String plan = rawPlan == null ? "" : rawPlan.toUpperCase();
        Long amount = PRICES.get(plan);
        String gateway = provider == null ? "" : provider.toUpperCase();
        if (amount == null || !(gateway.equals("VNPAY") || gateway.equals("MOMO")))
            throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "INVALID_PAYMENT", "Gói hoặc cổng thanh toán không hợp lệ");
        if (gateway.equals("VNPAY")) requireConfigured(vnpTmnCode, vnpHashSecret, vnpUrl);
        else requireConfigured(momoPartnerCode, momoAccessKey, momoSecretKey, momoEndpoint);
        String ref = UUID.randomUUID().toString().replace("-", "");
        jdbc.sql("INSERT INTO payment_order(order_ref,user_id,plan,provider,amount_vnd) VALUES(:ref,:uid,:plan,:provider,:amount)")
            .param("ref", ref).param("uid", userId).param("plan", plan).param("provider", gateway).param("amount", amount).update();
        try {
            String url = gateway.equals("VNPAY") ? vnpayUrl(ref, plan, amount, ip) : momoUrl(ref, plan, amount);
            return new Checkout(ref, url, plan, amount, gateway);
        } catch (RuntimeException e) {
            jdbc.sql("UPDATE payment_order SET status='FAILED' WHERE order_ref=:ref AND status='PENDING'").param("ref", ref).update();
            throw e;
        }
    }

    private String vnpayUrl(String ref, String plan, long amount, String ip) {
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        TreeMap<String,String> p = new TreeMap<>();
        p.put("vnp_Version", "2.1.0"); p.put("vnp_Command", "pay"); p.put("vnp_TmnCode", vnpTmnCode);
        p.put("vnp_Amount", Long.toString(amount * 100)); p.put("vnp_CurrCode", "VND"); p.put("vnp_TxnRef", ref);
        p.put("vnp_OrderInfo", "Danang AI " + plan + " " + ref); p.put("vnp_OrderType", "other");
        p.put("vnp_Locale", "vn"); p.put("vnp_ReturnUrl", backendUrl + "/api/v1/payments/vnpay/return");
        p.put("vnp_IpAddr", safeIp(ip)); p.put("vnp_CreateDate", VNP_TIME.format(now));
        p.put("vnp_ExpireDate", VNP_TIME.format(now.plusMinutes(15)));
        String query = encodeParams(p);
        return vnpUrl + "?" + query + "&vnp_SecureHash=" + hmac("HmacSHA512", vnpHashSecret, rawParams(p));
    }

    @SuppressWarnings("unchecked")
    private String momoUrl(String ref, String plan, long amount) {
        String requestId = ref;
        String orderInfo = "Danang AI " + plan;
        String redirect = frontendUrl + "/payment/result?order=" + ref;
        String ipn = backendUrl + "/api/v1/payments/momo/ipn";
        String requestType = "captureWallet";
        String raw = "accessKey=" + momoAccessKey + "&amount=" + amount + "&extraData=&ipnUrl=" + ipn
            + "&orderId=" + ref + "&orderInfo=" + orderInfo + "&partnerCode=" + momoPartnerCode
            + "&redirectUrl=" + redirect + "&requestId=" + requestId + "&requestType=" + requestType;
        Map<String,Object> body = Map.ofEntries(Map.entry("partnerCode", momoPartnerCode), Map.entry("requestId", requestId),
            Map.entry("amount", amount), Map.entry("orderId", ref), Map.entry("orderInfo", orderInfo),
            Map.entry("redirectUrl", redirect), Map.entry("ipnUrl", ipn), Map.entry("requestType", requestType),
            Map.entry("extraData", ""), Map.entry("lang", "vi"), Map.entry("signature", hmac("HmacSHA256", momoSecretKey, raw)));
        Map<String,Object> response = http.post().uri(momoEndpoint).body(body).retrieve().body(Map.class);
        if (response == null || number(response.get("resultCode"), -1) != 0 || !(response.get("payUrl") instanceof String url))
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "MoMo chưa tạo được giao dịch. Vui lòng thử lại.");
        return url;
    }

    @Transactional
    public boolean vnpayCallback(Map<String,String> params) {
        String received = params.get("vnp_SecureHash");
        if (received == null) return false;
        TreeMap<String,String> signed = new TreeMap<>(params);
        signed.remove("vnp_SecureHash"); signed.remove("vnp_SecureHashType");
        String canonical = rawParams(signed);
        if (!constantEquals(received, hmac("HmacSHA512", vnpHashSecret, canonical))) return false;
        String ref = params.get("vnp_TxnRef");
        if (ref == null) return false;
        Payment order = order(ref);
        if (order == null || !order.provider.equals("VNPAY") || !vnpTmnCode.equals(params.get("vnp_TmnCode"))
            || number(params.get("vnp_Amount"), -1) != order.amount * 100) return false;
        if ("00".equals(params.get("vnp_ResponseCode")) && "00".equals(params.get("vnp_TransactionStatus"))) markPaid(ref, params.get("vnp_TransactionNo"));
        else markFailed(ref);
        return true;
    }

    @Transactional
    public boolean momoIpn(Map<String,Object> p) {
        String raw = "accessKey=" + momoAccessKey + "&amount=" + p.get("amount") + "&extraData=" + p.get("extraData")
            + "&message=" + p.get("message") + "&orderId=" + p.get("orderId") + "&orderInfo=" + p.get("orderInfo")
            + "&orderType=" + p.get("orderType") + "&partnerCode=" + p.get("partnerCode") + "&payType=" + p.get("payType")
            + "&requestId=" + p.get("requestId") + "&responseTime=" + p.get("responseTime") + "&resultCode=" + p.get("resultCode")
            + "&transId=" + p.get("transId");
        if (!constantEquals(String.valueOf(p.get("signature")), hmac("HmacSHA256", momoSecretKey, raw))) return false;
        String ref = String.valueOf(p.get("orderId"));
        Payment order = order(ref);
        if (order == null || !order.provider.equals("MOMO") || !momoPartnerCode.equals(String.valueOf(p.get("partnerCode")))
            || number(p.get("amount"), -1) != order.amount) return false;
        if (number(p.get("resultCode"), -1) == 0) markPaid(ref, String.valueOf(p.get("transId"))); else markFailed(ref);
        return true;
    }

    public OrderStatus status(long userId, String ref) {
        Payment p = jdbc.sql("SELECT order_ref,plan,provider,amount_vnd,status,created_at,paid_at,receipt_email_sent FROM payment_order WHERE order_ref=:ref AND user_id=:uid")
            .param("ref", ref).param("uid", userId).query((rs, n) -> new Payment(rs.getString("order_ref"), rs.getString("plan"), rs.getString("provider"), rs.getLong("amount_vnd"), rs.getString("status"), rs.getTimestamp("created_at").toInstant().toString(), rs.getTimestamp("paid_at") == null ? null : rs.getTimestamp("paid_at").toInstant().toString(), rs.getBoolean("receipt_email_sent"))).optional().orElse(null);
        return p == null ? null : new OrderStatus(p.ref, p.plan, p.provider, p.amount, p.status, p.createdAt, p.paidAt, p.emailSent);
    }

    public PlanStatus planStatus(long userId) {
        return jdbc.sql("""
            SELECT CASE WHEN plan_expires_at > now() THEN plan
                        WHEN preview_plan_expires_at > now() THEN preview_plan ELSE 'FREE' END AS plan,
                   CASE WHEN plan_expires_at > now() THEN plan_expires_at
                        WHEN preview_plan_expires_at > now() THEN preview_plan_expires_at ELSE NULL END AS expires_at,
                   CASE WHEN plan_expires_at > now() THEN 'PAID'
                        WHEN preview_plan_expires_at > now() THEN 'PREVIEW' ELSE 'FREE' END AS source
            FROM app_user WHERE id=:uid
            """).param("uid",userId).query((rs,n) -> new PlanStatus(rs.getString("plan"), rs.getTimestamp("expires_at") == null ? null : rs.getTimestamp("expires_at").toInstant().toString(), rs.getString("source"))).optional().orElse(new PlanStatus("FREE",null,"FREE"));
    }

    /** Saves the selected tier for the signed-in prototype flow without changing paid entitlements. */
    public PlanStatus completeDemoPlan(long userId, String rawPlan) {
        String selected = rawPlan == null ? "" : rawPlan.toUpperCase(java.util.Locale.ROOT);
        if (!selected.equals("PLUS") && !selected.equals("PREMIUM"))
            throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST,"INVALID_PLAN","Gói AI không hợp lệ");
        jdbc.sql("UPDATE app_user SET preview_plan=:plan, preview_plan_expires_at=now()+interval '30 days' WHERE id=:uid")
            .param("plan",selected).param("uid",userId).update();
        return planStatus(userId);
    }

    /** Free accounts get 20 messages per hour; Plus/Premium receive a practically unlimited fair-use bucket. */
    public int chatLimit(long userId) {
        boolean upgraded = jdbc.sql("SELECT EXISTS(SELECT 1 FROM app_user WHERE id=:uid AND ((plan_expires_at>now() AND plan<>'FREE') OR (preview_plan_expires_at>now() AND preview_plan<>'FREE')))")
            .param("uid",userId).query(Boolean.class).single();
        return upgraded ? 10_000 : 20;
    }

    private Payment order(String ref) {
        return jdbc.sql("SELECT order_ref,plan,provider,amount_vnd,status FROM payment_order WHERE order_ref=:ref")
            .param("ref", ref).query((rs,n) -> new Payment(rs.getString(1),rs.getString(2),rs.getString(3),rs.getLong(4),rs.getString(5),null,null,false)).optional().orElse(null);
    }

    private void markPaid(String ref, String txn) {
        int changed = jdbc.sql("UPDATE payment_order SET status='PAID',provider_transaction_id=:txn,paid_at=now() WHERE order_ref=:ref AND status='PENDING'")
            .param("txn", txn).param("ref", ref).update();
        if (changed == 1) jdbc.sql("UPDATE app_user SET plan=(SELECT plan FROM payment_order WHERE order_ref=:ref), plan_expires_at=GREATEST(COALESCE(plan_expires_at,now()),now())+interval '30 days' WHERE id=(SELECT user_id FROM payment_order WHERE order_ref=:ref)")
            .param("ref", ref).update();
        if (changed == 1 && receipts.sendReceipt(ref)) jdbc.sql("UPDATE payment_order SET receipt_email_sent=TRUE WHERE order_ref=:ref")
            .param("ref", ref).update();
    }
    private void markFailed(String ref) { jdbc.sql("UPDATE payment_order SET status='FAILED' WHERE order_ref=:ref AND status='PENDING'").param("ref", ref).update(); }
    private static void requireConfigured(String... values) { for (String v : values) if (v == null || v.isBlank()) throw new ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"PAYMENT_NOT_CONFIGURED","Cổng thanh toán chưa được cấu hình thông tin merchant."); }
    private static String encodeParams(Map<String,String> p) { return p.entrySet().stream().map(e -> enc(e.getKey()) + "=" + enc(e.getValue())).reduce((a,b) -> a + "&" + b).orElse(""); }
    private static String rawParams(Map<String,String> p) { return p.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).reduce((a,b) -> a + "&" + b).orElse(""); }
    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20").replace("%21","!").replace("%27","'").replace("%28","(").replace("%29",")").replace("%7E","~"); }
    private static String hmac(String algorithm, String key, String value) { try { Mac mac=Mac.getInstance(algorithm); mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8),algorithm)); return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException("Không tạo được chữ ký thanh toán",e); } }
    private static boolean constantEquals(String a,String b) { return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8),b.getBytes(StandardCharsets.UTF_8)); }
    private static int number(Object n,int fallback) { try { return Integer.parseInt(String.valueOf(n)); } catch(Exception e) { return fallback; } }
    private static String safeIp(String ip) { if(ip==null || !ip.matches("[0-9a-fA-F:.]{2,45}")) return "127.0.0.1"; return ip; }
    private static String stripSlash(String s) { return s.endsWith("/") ? s.substring(0,s.length()-1) : s; }

    public record Checkout(String orderRef,String checkoutUrl,String plan,long amount,String provider) {}
    public record OrderStatus(String orderRef,String plan,String provider,long amount,String status,String createdAt,String paidAt,boolean receiptEmailSent) {}
    public record PlanStatus(String plan,String expiresAt,String source) {}
    private record Payment(String ref,String plan,String provider,long amount,String status,String createdAt,String paidAt,boolean emailSent) {}
}
