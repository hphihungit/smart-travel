# Thanh toán gói AI

Backend hỗ trợ tạo đơn và nhận kết quả từ VNPay/MoMo. Giá Plus là 79.000đ, Premium 199.000đ; mỗi giao dịch kích hoạt gói 30 ngày, gia hạn thủ công. Gói chỉ được nâng sau khi callback server-to-server có chữ ký hợp lệ và số tiền khớp đơn. Ứng dụng không nhận hoặc lưu số thẻ/mật khẩu ví.

## Cấu hình sandbox

1. Đăng ký tài khoản merchant/test ở VNPay và MoMo để lấy thông tin sandbox. Không gửi các khóa bí mật qua chat và không đặt chúng trong frontend `.env.local`.
2. Đặt các biến dưới đây trong môi trường chạy **backend** (hoặc file `.env` được Docker Compose nạp):

   - `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`
   - `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`
   - `PAYMENT_FRONTEND_URL` là URL trình duyệt truy cập được.
   - `PAYMENT_BACKEND_URL` là URL backend công khai qua HTTPS; VNPay/MoMo phải gọi được IPN URL trên máy chủ.

3. Mặc định URL thanh toán trỏ tới sandbox. Khi chạy cục bộ, dùng một HTTPS tunnel trỏ tới backend port 8080 và đặt URL tunnel vào `PAYMENT_BACKEND_URL`; để frontend ở `http://localhost:5173` trong `PAYMENT_FRONTEND_URL`.
4. Khởi động backend. Flyway tự tạo bảng đơn hàng và các cột gói trên `app_user` qua migration V8.
5. Đăng nhập, mở `/pricing`, chọn Plus/Premium, chọn VNPay hoặc MoMo. Sau khi thanh toán sandbox, trang kết quả sẽ hỏi API trạng thái cho đến khi callback cập nhật đơn.

URL callback backend:

- VNPay IPN: `/api/v1/payments/vnpay/ipn`
- VNPay return: `/api/v1/payments/vnpay/return`
- MoMo IPN: `/api/v1/payments/momo/ipn`

Không chuyển sang endpoint production hoặc dùng thông tin merchant thật cho tới khi đã cấu hình domain HTTPS, kiểm thử callback/IPN và được nhà cung cấp duyệt merchant. Hệ thống chưa có tự động gia hạn; người dùng thanh toán lại sau 30 ngày.

## Email biên nhận

Sau khi VNPay/MoMo gửi callback hợp lệ và đơn được đánh dấu đã trả, backend gửi biên nhận tới email của tài khoản (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`). Nếu SMTP chưa cấu hình, thanh toán vẫn được ghi nhận nhưng email không gửi được; trang kết quả sẽ báo trạng thái đó.
