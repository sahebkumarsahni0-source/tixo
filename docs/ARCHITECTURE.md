# System Architecture — Tixo

## 1. High-Level Overview

Tixo follows a modular, event-driven architecture optimized for low-latency vertical video streaming, mandatory AI safety moderation, real-time messaging/live streaming, and atomic financial transactions (Coin Wallet: `1 Coin = ₹1.00 INR`).

```text
[React Native Android App] ──HTTPS/REST──▶ [Nginx / API Gateway] ──▶ [Django + DRF (ASGI/Daphne)]
        │                                                                      │
        ├──WSS (Chat / Live)───────────────────────────────────────────▶ [Django Channels + Redis]
        ├──HLS/MP4 CDN────────────────────────────────────────────────▶ [Object Storage / Media]
        └──FCM Push◀─────────────────────────────────────────────────── [Firebase Cloud Messaging]

[React.js Admin Dashboard] ──HTTPS/REST──▶ [Django Admin API]

[Async Pipeline]
[Django Upload API] ──▶ [Celery + Redis] ──▶ [FFmpeg Processor] ──▶ [AI Moderation Engine]
                                                  │                        │
                                      (HLS, 720p, Thumbnail)     (Frames, Audio, Text Score)
                                                                           │
                                                   ┌───────────────────────┼───────────────────────┐
                                                   ▼                       ▼                       ▼
                                            Score < 0.45            0.45 <= Score < 0.85     Score >= 0.85
                                            AUTO-APPROVED            HUMAN REVIEW QUEUE      AUTO-REJECTED
                                         (Published to Feed)        (Admin Moderation UI)   (Notify + Appeal)
```

## 2. Core Subsystems

1. **Accounts & Blue Tick Verification (`apps.accounts`)**
   - Phone/Email + OTP verification (6-digit hashed OTP with 5-minute TTL & rate limiting).
   - JWT authentication (`SimpleJWT` access + refresh rotation).
   - Follow graph, creator profiles, strike counters, and **Blue Tick Verification** (`BlueTickRequest` with eligibility checks, KYC/ID doc reference, and Admin approval).
2. **Video Processing & Feed (`apps.videos`)**
   - Multipart upload with MIME/size/duration validation.
   - **FFmpeg** normalizes video (H.264/AAC MP4, 720x1280 vertical, HLS `.m3u8` segments, WebP/JPEG thumbnail, audio track extraction).
   - Personalized ranking combines recency, completion rate, likes, comments, shares, and creator Blue Tick boost.
3. **Mandatory AI Content Moderation (`apps.moderation`)**
   - Every uploaded video enters `PENDING_MODERATION` — never publicly visible until cleared.
   - **Visual Frame Analysis**: FFmpeg extracts keyframes at 1 fps; frames are scored for nudity, sexual content, and graphic violence.
   - **Audio Analysis**: Extracted WAV/MP3 is transcribed and scored for abusive language, threats, and hate speech.
   - **Text Analysis**: Captions, hashtags, and comments are scanned for spam, scams, phishing, and hate speech.
   - **Decision Matrix**:
     - `risk_score >= 0.85`: **AUTO_REJECTED**, strike incremented, user notified via FCM + in-app notification, appeal allowed.
     - `0.45 <= risk_score < 0.85`: **HUMAN_REVIEW**, queued for Admin moderators (never auto-deleted on uncertain AI prediction).
     - `risk_score < 0.45`: **APPROVED** and published.
   - **Repeat Offender Guard**: Users reaching 3+ strikes in 30 days are auto-suspended from uploading and flagged for Admin ban review.
   - **Audit Trail**: Immutable `ModerationLog` records every AI score, human decision, and appeal outcome.
4. **Coin Wallet & Creator Monetization (`apps.wallet`)**
   - Fixed transparent exchange rate: **`1 Coin = ₹1.00 INR`**.
   - Atomic `transaction.atomic()` + `select_for_update()` row locking prevents double-spending.
   - Users buy Coin Packages (UPI/Razorpay/Card verified via webhook/signature), gift coins to creators on videos or live streams, and creators view real-time coin balance + INR equivalent (`₹`) and request bank/UPI payouts.
5. **Messaging, Notifications & Live Streaming (`apps.messaging`, `apps.livestream`)**
   - Direct Messages & Group Chats via REST + WebSocket (`channels`).
   - Firebase Cloud Messaging (FCM) for likes, comments, follows, coin gifts, live alerts, and moderation/appeal updates.
   - Live Streaming with RTMP/WebRTC stream key lifecycle, real-time viewer count, live chat, and live coin gifting.
6. **Legal, Privacy & Platform Safety Compliance**
   - Compliant with India's Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules and Digital Personal Data Protection (DPDP) Act: grievance/report mechanism, 24-hour takedown workflow for severe violations, user appeal rights, audit logs, copyright/music attribution, and age/safety enforcement.
