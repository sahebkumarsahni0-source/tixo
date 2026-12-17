import os
import requests


def send_sms_otp(phone: str, otp_code: str) -> bool:
    """
    Sends 6-digit OTP via configured SMS provider:
    - 'msg91'  (India DLT-compliant)
    - 'twilio' (Global SMS)
    - 'console' (Local dev / DEBUG mode)
    """
    provider = os.getenv("SMS_PROVIDER", "console").lower()

    if provider == "msg91":
        auth_key = os.getenv("MSG91_AUTH_KEY", "")
        template_id = os.getenv("MSG91_TEMPLATE_ID", "")
        if not auth_key or not template_id:
            return False
        resp = requests.post(
            "https://control.msg91.com/api/v5/otp",
            headers={"authkey": auth_key, "Content-Type": "application/json"},
            json={"template_id": template_id, "mobile": phone.lstrip("+"), "otp": otp_code},
            timeout=10,
        )
        return resp.ok

    if provider == "twilio":
        sid = os.getenv("TWILIO_ACCOUNT_SID", "")
        token = os.getenv("TWILIO_AUTH_TOKEN", "")
        from_num = os.getenv("TWILIO_FROM_NUMBER", "")
        if not sid or not token or not from_num:
            return False
        resp = requests.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
            auth=(sid, token),
            data={"From": from_num, "To": phone, "Body": f"Your Tixo login OTP is {otp_code}. Valid for 5 minutes."},
            timeout=10,
        )
        return resp.ok

    # Console fallback for development
    print(f"[TIXO OTP] To {phone}: {otp_code}", flush=True)
    return True


def verify_firebase_phone_id_token(id_token: str) -> str | None:
    """
    Verifies a Firebase Phone Auth ID token from the Android app and returns the verified phone number.
    """
    try:
        import firebase_admin
        from firebase_admin import auth, credentials

        creds_path = os.getenv("FCM_CREDENTIALS_PATH", "")
        if not firebase_admin._apps and creds_path and os.path.exists(creds_path):
            firebase_admin.initialize_app(credentials.Certificate(creds_path))
        decoded = auth.verify_id_token(id_token)
        return decoded.get("phone_number")
    except Exception:
        return None


def verify_google_id_token(id_token: str) -> dict | None:
    """
    Verifies a Google / Firebase Google Sign-In ID token and returns
    {"email": ..., "name": ..., "picture": ...} or None.
    """
    if not id_token:
        return None
    # Try Firebase Admin SDK first (covers Firebase Auth Google Sign-In tokens)
    try:
        import firebase_admin
        from firebase_admin import auth, credentials

        creds_path = os.getenv("FCM_CREDENTIALS_PATH", "")
        if not firebase_admin._apps and creds_path and os.path.exists(creds_path):
            firebase_admin.initialize_app(credentials.Certificate(creds_path))
        decoded = auth.verify_id_token(id_token)
        if decoded.get("email") and decoded.get("email_verified", True):
            return {
                "email": decoded["email"].lower().strip(),
                "name": (decoded.get("name") or "").strip(),
                "picture": (decoded.get("picture") or "").strip(),
            }
    except Exception:
        pass

    # Fallback: Google OAuth2 tokeninfo endpoint (covers direct Google Sign-In id_tokens)
    try:
        resp = requests.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=10,
        )
        if resp.ok:
            info = resp.json()
            email = (info.get("email") or "").lower().strip()
            verified = str(info.get("email_verified", "")).lower() in {"true", "1"}
            if email and verified:
                return {
                    "email": email,
                    "name": (info.get("name") or "").strip(),
                    "picture": (info.get("picture") or "").strip(),
                }
    except Exception:
        pass
    return None
