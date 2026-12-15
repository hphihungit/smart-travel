package vn.smarttravel.place.web;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.place.dto.PlaceDtos.PlaceCard;
import vn.smarttravel.place.service.FavoriteService;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class FavoriteController {
    private final FavoriteService favorites;

    public FavoriteController(FavoriteService favorites) {
        this.favorites = favorites;
    }

    @GetMapping("/me/favorites")
    public List<PlaceCard> list(Authentication auth) {
        return favorites.list(userId(auth));
    }

    @PutMapping("/me/favorites/{placeId}")
    public ResponseEntity<Void> add(@PathVariable long placeId, Authentication auth) {
        favorites.add(userId(auth), placeId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/me/favorites/{placeId}")
    public ResponseEntity<Void> remove(@PathVariable long placeId, Authentication auth) {
        favorites.remove(userId(auth), placeId);
        return ResponseEntity.noContent().build();
    }

    private static long userId(Authentication auth) {
        if (!(auth instanceof JwtAuthenticationToken)) {
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Cần đăng nhập");
        }
        try {
            return Long.parseLong(auth.getName());
        } catch (RuntimeException e) {
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Token không hợp lệ");
        }
    }
}
