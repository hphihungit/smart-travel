package vn.smarttravel.place.service;

/** Admin đã tạo/sửa/xoá địa điểm (phát trong transaction; người nghe xử lý sau commit: reindex RAG, xoá cache số liệu). */
public record PlaceChangedEvent(long placeId) {}
