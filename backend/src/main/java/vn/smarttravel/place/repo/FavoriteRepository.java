package vn.smarttravel.place.repo;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class FavoriteRepository {
    private final JdbcClient jdbc;

    public FavoriteRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public boolean publishedPlaceExists(long placeId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM place WHERE id = :id AND status = 'PUBLISHED')")
            .param("id", placeId).query(Boolean.class).single();
    }

    public List<Long> placeIds(long userId) {
        return jdbc.sql("SELECT f.place_id FROM user_favorite_place f JOIN place p ON p.id = f.place_id"
                + " WHERE f.user_id = :userId AND p.status = 'PUBLISHED' ORDER BY f.created_at DESC, f.place_id DESC")
            .param("userId", userId).query(Long.class).list();
    }

    public void add(long userId, long placeId) {
        jdbc.sql("INSERT INTO user_favorite_place (user_id, place_id) VALUES (:userId, :placeId)"
                + " ON CONFLICT (user_id, place_id) DO NOTHING")
            .param("userId", userId).param("placeId", placeId).update();
    }

    public void remove(long userId, long placeId) {
        jdbc.sql("DELETE FROM user_favorite_place WHERE user_id = :userId AND place_id = :placeId")
            .param("userId", userId).param("placeId", placeId).update();
    }
}
