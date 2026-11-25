package vn.smarttravel.itinerary.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.ItineraryDto;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.ItinerarySummary;
import vn.smarttravel.itinerary.dto.SavedItineraryDtos.SaveRequest;
import vn.smarttravel.itinerary.service.SavedItineraryService;

import java.util.List;

/** Lộ trình đã lưu (docs/API.md, cần đăng nhập — SecurityConfig: mọi đường còn lại đều authenticated). */
@RestController
@RequestMapping("/api/v1/itineraries")
public class SavedItineraryController {

    private final SavedItineraryService service;

    public SavedItineraryController(SavedItineraryService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ItineraryDto create(@Valid @RequestBody SaveRequest body, Authentication auth) {
        return service.create(userId(auth), body);
    }

    @GetMapping
    public List<ItinerarySummary> list(Authentication auth) {
        return service.list(userId(auth));
    }

    @GetMapping("/{id}")
    public ItineraryDto get(@PathVariable long id, Authentication auth) {
        return service.get(userId(auth), id);
    }

    private static long userId(Authentication auth) {
        try {
            return Long.parseLong(auth.getName());
        } catch (RuntimeException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token không hợp lệ");
        }
    }
}
