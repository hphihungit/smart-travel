package vn.smarttravel.common.error;

import org.springframework.http.HttpStatus;

/** Lỗi nghiệp vụ có mã `code` ổn định (xem docs/API.md). */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }
}
