import json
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

    print(f"[TIXO OTP] To {phone}: {otp_code}")
    return True


def verify_firebase_phone_id_token(id_token: str) -> str | None:
    """
    Verifies a Firebase Phone Auth ID token from the Android app and returns the verified phone number.
    """
    try:
        import firebase_admin
        from firebase_admin import auth, credentials

        if not firebase_admin._apps:
            creds_json = os.getenv("FCM_CREDENTIALS_JSON", "").strip()
            creds_path = os.getenv("FCM_CREDENTIALS_PATH", "").strip()
            if creds_json:
                firebase_admin.initialize_app(credentials.Certificate(json.loads(creds_json)))
            elif creds_path and os.path.exists(creds_path):
                firebase_admin.initialize_app(credentials.Certificate(creds_path))
        decoded = auth.verify_id_token(id_token)
        return decoded.get("phone_number")
    except Exception:
        return None