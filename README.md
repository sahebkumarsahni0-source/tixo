# Tixo — Short Video Social Media Platform

Production-ready Tixo short video social media Android application with Django REST Framework backend, PostgreSQL, FFmpeg video processing, mandatory AI Content Moderation pipeline, Coin Wallet (`1 Coin = ₹1.00 INR`), Blue Tick Verification, Live Streaming, Direct/Group Messaging, Firebase Cloud Messaging, and React.js Admin Dashboard.

## Repository Structure

```text
tiki_app/
├── README.md
├── docker-compose.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── API_ENDPOINTS.md
│   └── DEPLOYMENT.md
├── backend/                 # Python Django + DRF + Celery + Channels + FFmpeg + AI Moderation
├── mobile/                  # React Native Android App
└── admin-dashboard/         # React.js Admin Dashboard
```

## Quick Start (Docker)

```bash
cp backend/.env.example backend/.env
docker-compose up --build
```

- Backend API: `http://localhost:8000/api/v1/`
- Admin Dashboard: `http://localhost:3000/`
- Mobile App: `cd mobile && npm install && npx react-native run-android`

See `docs/DEPLOYMENT.md` for full local & production setup instructions.
