<!-- Tách từ docs/plans/2026-11-09-smart-travel-danang.md -->

## 5. API contract (`/api/v1`, JSON, OpenAPI tự sinh tại `/api/docs`)

**Quy ước**
- Lỗi theo ProblemDetail: `{type, title, status, detail, code, errors?: [{field, message}]}`.
- `code` ∈ `VALIDATION_ERROR, UNAUTHORIZED, FORBIDDEN, NOT_FOUND, EMAIL_TAKEN, INVALID_CREDENTIALS, ACCOUNT_LOCKED, ALREADY_REVIEWED, ALREADY_REPORTED, VERSION_CONFLICT, BUDGET_TOO_LOW, RATE_LIMITED, AI_UNAVAILABLE`.
- Phân trang: `?page=0&size=12` → `{items, page, size, total}`.
- Tiền: số nguyên VND. Ngày: `YYYY-MM-DD`. Giờ: `HH:mm`. Timestamp: ISO-8601 UTC.
- Auth: header `Authorization: Bearer <access>`; refresh token nằm trong cookie `rt` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`).

**Kiểu dữ liệu chung (TS)**
```
PlaceCard  { id, slug, name, category, area:{slug,name}, imageUrl, avgRating, reviewCount, priceFrom|null, tags:string[] }
PlaceDetail extends PlaceCard { address, lat, lng, description, avgVisitMinutes,
   prices:[{type,label,minVnd,maxVnd,surveyedAt}], openingHours:[{dow:1-7,open,close}] (thiếu ngày = đóng cửa),
   openNow:boolean, nearby: (PlaceCard & {distanceKm})[] }
Review     { id, rating, content, author:{id,displayName}, createdAt, updatedAt, mine:boolean }
TripRequest{ startDate, days:1-5, adults:1-10, children:0-10, budgetVnd>=500000, interests:tag[1..5],
   pace:RELAXED|NORMAL|PACKED, transport:MOTORBIKE|CAR|WALK_GRAB,
   lodging:{mode:AUTO|PLACE|NONE, placeId?}, mustInclude:id[<=5], exclude:id[] }
TripPlan   { request:TripRequest, hotel:PlaceCard|null,
   days:[{dayIndex, date, zone, items:[ItineraryItem]}],
   totals:{lodging, meals, tickets, transport, grand}, budgetVnd,
   warnings:[{code, params}], unscheduled:[{placeId, reason}] }
ItineraryItem { id?, type:HOTEL|VISIT|MEAL, place:PlaceCard, start, end, travelMinutes, estCostVnd, note? }
Itinerary  extends TripPlan { id, title, version, shareToken|null, createdAt, updatedAt, narrative|null }
```
Mã cảnh báo: `OVER_BUDGET`, `MUST_INCLUDE_DROPPED`, `PLACE_CLOSED`, `OUTSIDE_OPENING_HOURS`, `DAY_UNDERFILLED`, `DAY_OVERFILLED`, `NO_HOTEL_IN_BUDGET`.

**Endpoints** (🔓 public · 👤 USER · 🛡 ADMIN)
| Method & path | Quyền | Request → Response |
|---|---|---|
| POST /auth/register | 🔓 | `{email,password,displayName}` → 201 `{accessToken, user}` + set cookie |
| POST /auth/login | 🔓 | `{email,password}` → `{accessToken, user}` + set cookie |
| POST /auth/refresh | 🔓 cookie | → `{accessToken, user}` (xoay vòng refresh token) |
| POST /auth/logout | 🔓 cookie | → 204 |
| GET /me | 👤 | → `{id,email,displayName,role}` |
| GET /areas · GET /tags | 🔓 | → danh sách |
| GET /places | 🔓 | `q,category,area,tags(csv),priceMax,ratingMin,sort(relevance\|rating\|price),page,size` → Page<PlaceCard> |
| GET /places/autocomplete?q= | 🔓 | → `[{id,slug,name,area}]` (≤ 8) |
| GET /places/map?category=&area= | 🔓 | → `[{id,slug,name,category,lat,lng,avgRating,priceFrom}]` |
| GET /places/{slug} | 🔓 | → PlaceDetail |
| GET /places/{id}/reviews?sort=new\|high\|low&page | 🔓 | → Page<Review> |
| POST /places/{id}/reviews | 👤 | `{rating,content}` → 201 Review · 409 `ALREADY_REVIEWED` |
| PUT/DELETE /reviews/{id} | 👤 chủ | → Review / 204 |
| POST /reviews/{id}/report | 👤 | `{reason?}` → 204 · 409 `ALREADY_REPORTED` |
| GET /weather/forecast | 🔓 | → `{days:[{date,code,tMin,tMax,rainProb}], bestTime:{month,score,note}}` |
| GET /weather/best-time | 🔓 | → 12 × `{month,score,note}` |
| POST /itineraries/generate | 🔓 | TripRequest → TripPlan · 422 `BUDGET_TOO_LOW {minBudgetVnd}` |
| POST /itineraries/recompute | 🔓 | `{request, days:[{dayIndex, items:[{type,placeId}]}]}` → TripPlan (giữ nguyên thứ tự) |
| POST /itineraries | 👤 | `{title, plan:TripPlan}` → 201 Itinerary |
| GET /itineraries | 👤 | → `[{id,title,startDate,days,grand,updatedAt}]` |
| GET /itineraries/{id} | 👤 chủ | → Itinerary |
| PUT /itineraries/{id} | 👤 chủ | `{title, plan, version}` → Itinerary · 409 `VERSION_CONFLICT` |
| DELETE /itineraries/{id} | 👤 chủ | → 204 |
| POST/DELETE /itineraries/{id}/share | 👤 chủ | → `{shareToken}` / 204 |
| GET /public/itineraries/{token} | 🔓 | → Itinerary (bỏ các trường riêng tư) |
| POST /itineraries/narrative | 🔓 | TripPlan → SSE `token*`, `done` |
| GET /ai/status | 🔓 | → `{online:boolean}` |
| POST /chat/messages | 🔓 | `{sessionId?, message(1..500)}` → SSE (xem 7.3) |
| GET /chat/sessions/{id}/messages | 🔓 chủ phiên | → `[{role,content,sources,createdAt}]` |
| GET /admin/stats | 🛡 | → `{places,users,reviews,itineraries,chats7d, ai:{online,chunks,pending}}` |
| GET /admin/places?q&status&page | 🛡 | → Page<PlaceCard & {status}> |
| GET/POST/PUT/DELETE /admin/places[/{id}] | 🛡 | AdminPlaceForm = PlaceDetail (bỏ field tính toán) + `status, tagSlugs, prices[], openingHours[]` |
| GET /admin/reviews?filter=reported\|hidden&page | 🛡 | → Page<Review & {status,reportCount,place}> |
| POST /admin/reviews/{id}/hide · /unhide | 🛡 | → 204 |
| GET /admin/users?q&page · PATCH /admin/users/{id} | 🛡 | `{locked}` → 204 |
| POST /admin/ai/reindex | 🛡 | → 202 |

---

