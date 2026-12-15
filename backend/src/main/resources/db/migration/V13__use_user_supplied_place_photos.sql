UPDATE place
SET image_url = CASE slug
        WHEN 'banh-xeo-ba-duong' THEN '/images/places/banh-xeo.jpg'
        WHEN 'cho-han' THEN '/images/places/cho-han.jpg'
        WHEN 'ca-phe-cong-bach-dang' THEN '/images/places/cong-cafe.jpg'
        WHEN 'cu-lao-cham' THEN '/images/places/cu-lao-cham.jpg'
    END,
    image_credit = 'Ảnh do người dùng cung cấp'
WHERE slug IN ('banh-xeo-ba-duong', 'cho-han', 'ca-phe-cong-bach-dang', 'cu-lao-cham');
