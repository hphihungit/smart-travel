package vn.smarttravel.payment;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.view.RedirectView;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.common.security.RateLimiter;
import vn.smarttravel.common.security.RateLimiter.Rule;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {
    private final PaymentService payments;
    private final RateLimiter limiter;
    private final String frontendUrl;
    public PaymentController(PaymentService payments, RateLimiter limiter,
            @org.springframework.beans.factory.annotation.Value("${app.payment.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.payments = payments; this.limiter = limiter; this.frontendUrl = frontendUrl.endsWith("/") ? frontendUrl.substring(0,frontendUrl.length()-1) : frontendUrl;
    }

    @PostMapping("/checkout")
    public PaymentService.Checkout checkout(@RequestBody CheckoutRequest req, Authentication auth, HttpServletRequest http) {
        long uid = userId(auth);
        limiter.consume(Rule.PAYMENT, String.valueOf(uid));
        return payments.create(uid, req.plan(), req.provider(), http.getRemoteAddr());
    }

    @GetMapping("/{ref}")
    public PaymentService.OrderStatus status(@PathVariable String ref, Authentication auth) {
        var status = payments.status(userId(auth), ref);
        if (status == null) throw new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","Không tìm thấy giao dịch");
        return status;
    }

    @GetMapping("/plan")
    public PaymentService.PlanStatus plan(Authentication auth) { return payments.planStatus(userId(auth)); }

    @PostMapping("/demo/complete")
    public PaymentService.PlanStatus completeDemo(@RequestBody CheckoutRequest req, Authentication auth) {
        long uid = userId(auth);
        limiter.consume(Rule.PAYMENT, String.valueOf(uid));
        return payments.completeDemoPlan(uid, req.plan());
    }


    @GetMapping("/vnpay/ipn")
    public Map<String,String> vnpayIpn(@RequestParam Map<String,String> params) {
        boolean valid = payments.vnpayCallback(params);
        return Map.of("RspCode", valid ? "00" : "97", "Message", valid ? "Confirm Success" : "Invalid signature or order");
    }

    @GetMapping("/vnpay/return")
    public RedirectView vnpayReturn(@RequestParam Map<String,String> params) {
        boolean valid = payments.vnpayCallback(params);
        String ref = params.getOrDefault("vnp_TxnRef", "");
        return new RedirectView(frontendUrl + "/payment/result?order=" + encode(ref) + "&verified=" + valid);
    }

    @PostMapping("/momo/ipn")
    public ResponseEntity<Map<String,Object>> momoIpn(@RequestBody Map<String,Object> body) {
        boolean valid = payments.momoIpn(body);
        Map<String,Object> response = new HashMap<>();
        response.put("partnerCode", body.getOrDefault("partnerCode", ""));
        response.put("requestId", body.getOrDefault("requestId", ""));
        response.put("orderId", body.getOrDefault("orderId", ""));
        response.put("resultCode", valid ? 0 : 1);
        response.put("message", valid ? "Confirm Success" : "Invalid signature or order");
        return ResponseEntity.ok(response);
    }

    private static long userId(Authentication auth) {
        try { return Long.parseLong(auth.getName()); }
        catch (Exception e) { throw new ApiException(HttpStatus.UNAUTHORIZED,"UNAUTHORIZED","Token không hợp lệ"); }
    }
    private static String encode(String text) { return java.net.URLEncoder.encode(text, java.nio.charset.StandardCharsets.UTF_8); }
    public record CheckoutRequest(String plan,String provider) {}
}
