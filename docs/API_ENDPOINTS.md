# REST API & WebSocket Endpoints — Tixo

Base URL: `/api/v1`

## 1. Auth & Profile (`/accounts/`)
- `POST /accounts/otp/request/` — Request 6-digit OTP (phone/email)
- `POST /accounts/register/` — Register with OTP verification -> returns JWT tokens
- `POST /accounts/login/` — Login with password or OTP -> returns JWT tokens
- `POST /accounts/token/refresh/` — Refresh JWT access token
- `GET/PATCH /accounts/me/` — Get or update authenticated user profile
- `GET /accounts/users/<username>/` — Public creator profile (includes `is_verified_blue_tick`, follower stats)
- `POST /accounts/users/<uuid>/follow/` — Toggle Follow / Unfollow
- `GET /accounts/users/<uuid>/followers/` & `/following/` — Paginated lists
- `POST /accounts/blue-tick/apply/` — Submit Blue Tick verification request
- `GET /accounts/blue-tick/status/` — Check user's Blue Tick application status
- `POST /accounts/devices/fcm/` — Register Android FCM device token

## 2. Videos, Feed & Explore (`/videos/`)
- `GET /videos/feed/` — Personalized vertical short-video feed (`?tab=foryou|following`)
- `GET /videos/explore/` — Trending videos, trending hashtags, and search (`?q=...&hashtag=...`)
- `POST /videos/upload/` — Upload video with caption, hashtags, music -> triggers FFmpeg + AI Moderation
- `GET /videos/<uuid>/` — Video details & moderation status
- `DELETE /videos/<uuid>/` — Delete own video
- `POST /videos/<uuid>/like/` — Toggle Like
- `POST /videos/<uuid>/save/` — Toggle Save
- `POST /videos/<uuid>/share/` — Record share count
- `GET/POST /videos/<uuid>/comments/` — List or add comment (runs text moderation check)
- `GET /videos/music/` — List available background music tracks
- `POST /videos/reports/` — Report a video, comment, user, or livestream

## 3. Moderation & Appeals (`/moderation/`)
- `GET /moderation/my-videos/` — Creator's videos with AI moderation status & risk breakdown
- `POST /moderation/appeals/` — Submit appeal for a rejected video
- `GET /moderation/appeals/` — List user's appeals

## 4. Coin Wallet & Monetization (`/wallet/`) — `1 Coin = ₹1.00 INR`
- `GET /wallet/` — Current `coin_balance`, `inr_equivalent`, and transaction summary
- `GET /wallet/packages/` — List coin packages (`₹10 = 10 Coins`, `₹100 = 100 Coins`, etc.)
- `POST /wallet/purchase/` — Create coin purchase order & verify payment -> credits coins atomically
- `POST /wallet/gift/` — Send coins to a creator (`1 Coin = ₹1`) on a video or livestream
- `GET /wallet/transactions/` — Full coin & INR ledger
- `GET/POST /wallet/withdrawals/` — Creator withdrawal requests (UPI/Bank)
- `GET /wallet/analytics/` — Creator analytics (views, likes, engagement rate, coin earnings in INR)

## 5. Messaging & Notifications (`/messaging/`)
- `GET/POST /messaging/rooms/` — List DM/Group chats or create a chat room
- `GET/POST /messaging/rooms/<uuid>/messages/` — Fetch or send messages
- `GET /messaging/notifications/` — List notifications
- `POST /messaging/notifications/read-all/` — Mark all notifications read
- **WebSocket**: `ws/chat/<room_id>/` — Real-time chat messages

## 6. Live Streaming (`/livestream/`)
- `GET /livestream/active/` — List currently live streams
- `POST /livestream/start/` — Start live stream (returns `stream_key` & playback URL)
- `POST /livestream/<uuid>/end/` — End live stream
- `POST /livestream/<uuid>/gift/` — Send coin gift during live stream
- **WebSocket**: `ws/live/<stream_id>/` — Real-time live comments, viewer count, and coin gift alerts

## 7. Admin Panel (`/admin-api/`) — Requires `is_staff=True`
- `GET /admin-api/analytics/` — Platform KPIs, revenue, moderation stats
- `GET /admin-api/users/` & `POST /admin-api/users/<uuid>/action/` — Ban, suspend, unban, block/unblock uploads
- `GET /admin-api/moderation/queue/` — Videos awaiting human review
- `POST /admin-api/moderation/<uuid>/decide/` — Approve or Reject with audit log
- `GET /admin-api/moderation/logs/` — Full AI & human moderation audit history
- `GET /admin-api/appeals/` & `POST /admin-api/appeals/<uuid>/decide/` — Approve/reject appeals
- `GET /admin-api/blue-tick/` & `POST /admin-api/blue-tick/<uuid>/decide/` — Approve/reject Blue Tick badges
- `GET /admin-api/reports/` & `POST /admin-api/reports/<uuid>/resolve/` — Resolve user reports
- `GET/PATCH /admin-api/settings/` — Platform settings (coin rate, commission, moderation thresholds)
