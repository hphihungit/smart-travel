UPDATE place AS p
SET image_url = seed.image_url,
    image_credit = COALESCE(p.image_credit, 'Ảnh minh hoạ trong bộ ảnh điểm đến của dự án')
FROM (VALUES
    ('bao-tang-dieu-khac-cham', '/images/places/ngu-hanh-son.jpg'),
    ('banh-xeo-ba-duong', '/images/places/cho-han.jpg'),
    ('ca-phe-cong-bach-dang', '/images/places/cau-rong.jpg'),
    ('thanh-dia-my-son', '/images/places/ngu-hanh-son.jpg'),
    ('cu-lao-cham', '/images/places/bai-bien-my-khe.jpg'),
    ('deo-hai-van', '/images/places/ba-na-hills.jpg'),
    ('novotel-danang-han-river', '/images/places/cau-rong.jpg')
) AS seed(slug, image_url)
WHERE p.slug = seed.slug AND p.image_url IS NULL;
