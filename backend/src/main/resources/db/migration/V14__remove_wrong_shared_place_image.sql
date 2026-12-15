-- Chợ Hàn and Bánh xèo Bà Dưỡng were incorrectly assigned the same market image.
-- Leave Bánh xèo without a photo until a matching image is supplied.
UPDATE place
SET image_url = NULL,
    image_credit = NULL
WHERE slug = 'banh-xeo-ba-duong'
  AND image_url = '/images/places/cho-han.jpg';
