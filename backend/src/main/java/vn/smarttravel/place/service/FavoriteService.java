package vn.smarttravel.place.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.smarttravel.common.error.ApiException;
import vn.smarttravel.place.dto.PlaceDtos.PlaceCard;
import vn.smarttravel.place.repo.FavoriteRepository;
import vn.smarttravel.place.repo.PlaceRepository;

import java.util.Map;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional
public class FavoriteService {
    private final FavoriteRepository favorites;
    private final PlaceRepository places;

    public FavoriteService(FavoriteRepository favorites, PlaceRepository places) {
        this.favorites = favorites;
        this.places = places;
    }

    @Transactional(readOnly = true)
    public List<PlaceCard> list(long userId) {
        List<Long> ids = favorites.placeIds(userId);
        Map<Long, PlaceCard> byId = places.findCardsByIds(ids).stream()
            .collect(Collectors.toMap(PlaceCard::id, Function.identity()));
        return ids.stream().map(byId::get).filter(java.util.Objects::nonNull).toList();
    }

    public void add(long userId, long placeId) {
        if (placeId < 1 || !favorites.publishedPlaceExists(placeId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy địa điểm");
        }
        favorites.add(userId, placeId);
    }

    public void remove(long userId, long placeId) {
        if (placeId < 1) throw new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy địa điểm");
        favorites.remove(userId, placeId);
    }
}
