# Installation, Testing & Deployment Guide

## 1. Prerequisites
- Python 3.11+
- PostgreSQL 15+
- Redis 7+
- FFmpeg (`sudo apt-get install ffmpeg`)
- Node.js 18+ & JDK 17 + Android SDK (for React Native Android)

## 2. Backend Setup (Local)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Configure DATABASE_URL, REDIS_URL, SECRET_KEY, FCM_CREDENTIALS_PATH in .env
python manage.py migrate
python manage.py createsuperuser
python manage.py seed_initial_data  # Seeds Coin Packages (1 Coin = ₹1) & sample music
```

Run ASGI server + Celery worker:
```bash
daphne -b 0.0.0.0 -p 8000 config.asgi:application
celery -A config worker -l info
```

## 3. Running Backend Tests
```bash
cd backend
python manage.py test tests
```

## 4. Admin Dashboard Setup (React.js)
```bash
cd admin-dashboard
npm install
npm start
```

## 5. React Native Android App Setup
```bash
cd mobile
npm install
# Update API_BASE_URL in src/services/api.ts to your server IP (e.g., http://10.0.2.2:8000/api/v1 for Android Emulator)
npx react-native run-android
```

## 6. Production Deployment Checklist
- Set `DEBUG=False`, strong `SECRET_KEY`, and `ALLOWED_HOSTS`.
- Terminate TLS/HTTPS via Nginx or Cloud Load Balancer (supports WSS for Channels).
- Store media/HLS segments on AWS S3 / Cloudflare R2 + CDN.
- Use Razorpay/Cashfree webhook signature verification in `apps/wallet/views.py` for live INR coin purchases.
- Run Celery with systemd/Supervisor or Kubernetes HPA for FFmpeg + AI moderation scaling.
- Build signed Android release AAB: `cd mobile/android && ./gradlew bundleRelease`.
