# PostgreSQL Database Schema — Tixo

All primary keys use `UUID` (or `BIGSERIAL` for high-volume logs) with indexed foreign keys and `created_at`/`updated_at` timestamps.

## 1. Accounts & Verification (`apps.accounts`)
- `accounts_user`: `id (UUID PK)`, `username (unique, indexed)`, `email (unique)`, `phone (unique)`, `password (hashed)`, `full_name`, `bio`, `avatar`, `is_verified_blue_tick (bool, default False)`, `blue_tick_verified_at`, `is_banned (bool)`, `is_upload_blocked (bool)`, `strike_count (int)`, `followers_count (int)`, `following_count (int)`, `date_joined`.
- `accounts_otpverification`: `id`, `identifier (phone/email)`, `otp_hash`, `purpose (register/login/reset)`, `expires_at`, `is_used`, `attempts`.
- `accounts_follow`: `id`, `follower_id (FK -> User)`, `following_id (FK -> User)`, `created_at`. Unique `(follower_id, following_id)`.
- `accounts_bluetickrequest`: `id`, `user_id (FK -> User)`, `category (creator/celebrity/brand/journalist)`, `document_type`, `document_number_masked`, `document_file`, `social_links (JSONB)`, `reason`, `status (pending/approved/rejected)`, `reviewed_by_id`, `admin_notes`, `reviewed_at`.
- `accounts_userdevice`: `id`, `user_id (FK -> User)`, `fcm_token (unique)`, `platform (android)`, `is_active`.

## 2. Videos & Engagement (`apps.videos`)
- `videos_musictrack`: `id`, `title`, `artist`, `audio_file`, `duration_seconds`, `usage_count`.
- `videos_hashtag`: `id`, `name (unique, indexed)`, `usage_count`.
- `videos_video`: `id (UUID PK)`, `creator_id (FK -> User)`, `music_id (FK -> MusicTrack, nullable)`, `raw_file`, `processed_file`, `hls_playlist_url`, `thumbnail`, `caption`, `duration_seconds`, `visibility (public/followers/private)`, `moderation_status (pending/approved/human_review/rejected)`, `risk_score (float)`, `views_count`, `likes_count`, `comments_count`, `shares_count`, `saves_count`, `allow_comments (bool)`, `created_at`.
- `videos_video_hashtags`: M2M join table `(video_id, hashtag_id)`.
- `videos_videolike`: `id`, `user_id`, `video_id`, `created_at`. Unique `(user_id, video_id)`.
- `videos_videosave`: `id`, `user_id`, `video_id`, `created_at`. Unique `(user_id, video_id)`.
- `videos_videocomment`: `id`, `video_id`, `user_id`, `parent_id (self-FK)`, `text`, `is_flagged (bool)`, `is_hidden (bool)`, `likes_count`, `created_at`.
- `videos_report`: `id`, `reporter_id`, `target_type (video/comment/user/livestream)`, `target_id`, `reason`, `details`, `status (open/reviewed/resolved/dismissed)`, `resolved_by_id`, `created_at`.

## 3. AI Moderation & Appeals (`apps.moderation`)
- `moderation_moderationresult`: `id`, `video_id (OneToOne -> Video)`, `visual_score (float)`, `audio_score (float)`, `text_score (float)`, `overall_risk_score (float)`, `detected_labels (JSONB)`, `frame_findings (JSONB)`, `audio_transcript (text)`, `decision (auto_approved/human_review/auto_rejected/human_approved/human_rejected)`, `reviewed_by_id`, `reviewer_notes`, `reviewed_at`.
- `moderation_moderationlog`: `id`, `video_id`, `actor_id (nullable for AI)`, `actor_type (ai/admin/system)`, `action`, `previous_status`, `new_status`, `risk_score`, `metadata (JSONB)`, `created_at`.
- `moderation_appeal`: `id`, `video_id`, `user_id`, `reason`, `supporting_notes`, `status (pending/approved/rejected)`, `reviewed_by_id`, `admin_response`, `reviewed_at`.

## 4. Wallet, Coins & Monetization (`apps.wallet`) — `1 Coin = ₹1.00 INR`
- `wallet_coinpackage`: `id`, `name`, `coins (int)`, `price_inr (decimal 10,2)`, `bonus_coins (int)`, `is_active`.
- `wallet_wallet`: `id`, `user_id (OneToOne -> User)`, `coin_balance (bigint, >= 0)`, `total_earned_coins (bigint)`, `total_spent_coins (bigint)`, `total_withdrawn_inr (decimal 12,2)`. *(Property `inr_value` = `coin_balance * 1.00`)*.
- `wallet_cointransaction`: `id (UUID PK)`, `wallet_id`, `tx_type (purchase/gift_sent/gift_received/withdrawal/refund)`, `coins (bigint)`, `inr_amount (decimal 10,2)`, `payment_gateway_ref`, `status (pending/completed/failed)`, `metadata (JSONB)`, `created_at`.
- `wallet_gifttransaction`: `id`, `sender_id`, `receiver_id`, `video_id (nullable)`, `livestream_id (nullable)`, `coins (int)`, `inr_value (decimal 10,2)`, `platform_fee_coins (int)`, `creator_net_coins (int)`, `message`, `created_at`.
- `wallet_withdrawalrequest`: `id`, `creator_id`, `coins (bigint)`, `inr_amount (decimal 10,2)`, `upi_id`, `bank_account_masked`, `ifsc_code`, `status (pending/approved/paid/rejected)`, `processed_by_id`, `admin_notes`, `created_at`.

## 5. Messaging, Notifications & Live (`apps.messaging`, `apps.livestream`)
- `messaging_chatroom`: `id (UUID PK)`, `is_group (bool)`, `name`, `created_by_id`, `created_at`.
- `messaging_chatparticipant`: `room_id`, `user_id`, `is_admin`, `joined_at`.
- `messaging_message`: `id`, `room_id`, `sender_id`, `text`, `media_url`, `is_read`, `created_at`.
- `messaging_notification`: `id`, `recipient_id`, `actor_id`, `notif_type`, `title`, `body`, `data (JSONB)`, `is_read`, `created_at`.
- `livestream_livestream`: `id (UUID PK)`, `host_id`, `title`, `stream_key (unique)`, `hls_playback_url`, `status (live/ended)`, `viewer_count`, `total_coins_received`, `started_at`, `ended_at`.
