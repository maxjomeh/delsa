"""Protected, stateless Rubika login experiment for a separate preview project."""
import asyncio
import base64
import hashlib
import hmac
import html
import json
import os
import re
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs

from cryptography.fernet import Fernet, InvalidToken
from Crypto.PublicKey import RSA
from Crypto.Signature import pkcs1_15
from rubpy import Client
from rubpy.crypto import Crypto
from rubpy.exceptions import InvalidInput
from rubpy.sessions import StringSession

from api.transport import connect_verified, logger
from yarl import URL
from types import SimpleNamespace
from api.transport import require_rubika_https

DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
TTL = 180


def cipher(secret):
    return Fernet(base64.urlsafe_b64encode(
        hmac.digest(secret.encode(), b"delsa-rubika-test-v1", hashlib.sha256)
    ))


def seal_state(secret, state):
    return cipher(secret).encrypt(json.dumps(state).encode()).decode()


def open_state(secret, value):
    return json.loads(cipher(secret).decrypt(value.encode(), ttl=TTL))


async def network_probe():
    client = Client(StringSession(), logger=logger, timeout=8, max_retries=1)
    stage = "transport"
    try:
        await connect_verified(client)
        stage = "discovery"
        await client.connection.get_dcs(max_retries=1)
        stage = "upstream"
        async with client.connection.session.head(client.connection.api_url, allow_redirects=False) as response:
            return {"stage": stage, "http": response.status}
    except Exception as error:
        return {"stage": stage, "errorType": type(error).__name__}
    finally:
        if hasattr(client, "connection"):
            await client.disconnect()


async def request_code(phone, secret):
    phone = re.sub(r"[\s()-]", "", phone.translate(DIGITS))
    if re.fullmatch(r"09[0-9]{9}", phone):
        phone = "98" + phone[1:]
    phone = phone.removeprefix("+")
    if not re.fullmatch(r"989[0-9]{9}", phone):
        return "شمارهٔ آزمایشی معتبر وارد کنید.", ""
    client = Client(StringSession(), logger=logger, timeout=10, max_retries=1)
    await connect_verified(client)
    try:
        try:
            result = await client.send_code(phone)
        except InvalidInput:
            return "روبیکا درخواست پیامک را نامعتبر تشخیص داد. شماره باید متعلق به حساب آزمایشی فعال باشد.", ""
        if result.status != "OK" or not result.phone_code_hash:
            return "روبیکا درخواست کد را تأیید نکرد.", ""
        state = seal_state(secret, [phone, result.phone_code_hash, client.auth, client.connection.api_url])
        return "درخواست ارسال پیامک تأیید شد.", state
    finally:
        await client.disconnect()


async def inspect_botfather_menu(client, bot, sealed):
    peer = bot.user or bot.bot
    guid = getattr(peer, "user_guid", None) or getattr(peer, "bot_guid", None)
    if not isinstance(guid, str) or not re.fullmatch(r"[ub]0[a-zA-Z0-9]{10,60}", guid):
        return "شناسهٔ حساب BotFather تأیید نشد."
    username = getattr(peer, "username", None)
    if not isinstance(username, str) or username.lstrip("@").lower() != "botfather":
        return "نام کاربری دقیق BotFather در پاسخ روبیکا تأیید نشد."
    # Repeated submissions reuse the same provider request ID for this challenge.
    request_id = int.from_bytes(hashlib.sha256(sealed.encode()).digest()[:4], "big") or 1
    sent = await client.builder("sendMessage", input={"object_guid":guid,"text":"/start","rnd":request_id})
    message_id = str(getattr(sent, "message_id", "") or "")
    if not message_id.isdecimal():
        return "درخواست شروع ثبت شد. شناسهٔ پیام برای بررسی منو برنگشت."
    for delay in (1, 2):
        await asyncio.sleep(delay)
        result = await client.get_messages(guid, max_id="0", limit="8")
        for message in getattr(result, "messages", None) or []:
            reply_id = str(getattr(message, "message_id", "") or "")
            if (not reply_id.isdecimal() or int(reply_id) <= int(message_id)
                    or getattr(message, "author_object_guid", None) != guid):
                continue
            body = getattr(message, "text", "") or ""
            commands = sorted(set(re.findall(r"(?<![\w/])/[a-zA-Z][a-zA-Z0-9_]{1,24}\b", body)))
            if commands:
                return "پاسخ جدید BotFather دریافت شد. دستورها: " + "، ".join(commands[:10])
            return "پاسخ جدید BotFather دریافت شد. دستور متنی در پاسخ پیدا نشد."
    return "دستور شروع به BotFather ارسال شد. هنوز پاسخ تازه‌ای در این بررسی پیدا نشد."


async def verify_and_lookup(code, secret, sealed, start_botfather=False):
    code = code.translate(DIGITS).strip()
    if not re.fullmatch(r"[0-9]{4,8}", code):
        return "کد تأیید معتبر وارد کنید.", sealed
    try:
        phone, phone_hash, temporary_auth, endpoint = open_state(secret, sealed)
    except (InvalidToken, ValueError):
        return "مهلت ورود پایان یافته یا درخواست معتبر نیست.", ""
    client = Client(StringSession(), auth=temporary_auth, logger=logger, timeout=10, max_retries=1)
    await connect_verified(client)
    stage = 'sign-in'
    try:
        await require_rubika_https(None, None, SimpleNamespace(url=URL(endpoint)))
        client.connection.api_url = endpoint
        public_key, private_key = Crypto.create_keys()
        result = await client.sign_in(code, phone, phone_hash, public_key)
        if result.status != "OK":
            return "روبیکا ورود را تأیید نکرد.", ""
        client.auth = Crypto.decrypt_RSA_OAEP(private_key, result.auth)
        client.key = Crypto.passphrase(client.auth)
        client.decode_auth = Crypto.decode_auth(client.auth)
        client.import_key = pkcs1_15.new(RSA.import_key(private_key.encode()))
        stage = "register-device"
        await client.register_device(device_model="Delsa Rubika Test")
        stage = "lookup"
        bot = await client.get_object_by_username("BotFather")
        if getattr(bot, "user", None) or getattr(bot, "bot", None):
            if start_botfather:
                stage = "botfather-start"
                return await inspect_botfather_menu(client, bot, sealed), ""
            return "ورود موفق بود و جست‌وجوی BotFather یک حساب برگرداند.", ""
        return "ورود موفق بود ولی جست‌وجوی BotFather حسابی برنگرداند.", ""
    except Exception as error:
        error.rubika_stage = stage
        raise
    finally:
        await client.disconnect()


class handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def authenticate(self):
        secret = os.environ.get("RUBIKA_TEST_ACCESS_SECRET", "")
        host = os.environ.get("RUBIKA_TEST_HOST") or os.environ.get("VERCEL_URL", "")
        if len(secret) < 32 or not host or self.headers.get("Host") != host:
            self.send_error(404)
            return None
        expected = "Basic " + base64.b64encode(f"admin:{secret}".encode()).decode()
        if not hmac.compare_digest(self.headers.get("Authorization", "").encode(), expected.encode()):
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Basic realm="Rubika test"')
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return None
        return secret

    def render(self, secret, message="", state=""):
        form_token = seal_state(secret, ['rubika-form-v1'])
        label = "کد ورود روبیکا" if state else "شمارهٔ حساب آزمایشی"
        action = "verify" if state else "request"
        consent = '<label><input type="checkbox" name="start_botfather" value="1"> بعد از ورود، دستور شروع به BotFather ارسال شود</label>' if state else ""
        body = f"""<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">
<title>تست ورود روبیکا</title><h1>تست ورود روبیکا</h1>
<p>از حساب آزمایشی استفاده کنید. این فرم فقط ورود و جست‌وجوی BotFather را تست می‌کند.</p>
<p role="status">{html.escape(message)}</p>
<form method="post">
<input type="hidden" name="action" value="{action}">
<input type="hidden" name="form_token" value="{form_token}">
<input type="hidden" name="state" value="{html.escape(state, quote=True)}">
<label>{label}<input required type="password" name="value" autocomplete="off"></label>
{consent}<button>ادامه</button></form></html>"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        host = os.environ.get("RUBIKA_TEST_HOST") or os.environ.get("VERCEL_URL", "")
        if self.path == "/api/index?network=1" and host and self.headers.get("Host") == host:
            payload = json.dumps(asyncio.run(network_probe())).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)
            return
        secret = self.authenticate()
        if secret:
            self.render(secret)

    def do_POST(self):
        secret = self.authenticate()
        if not secret:
            return
        if self.headers.get("Sec-Fetch-Site") == "cross-site":
            self.send_error(403)
            return
        action = ""
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 2048:
                self.send_error(400)
                return
            values = parse_qs(self.rfile.read(length).decode(), max_num_fields=5)
            try:
                form_token = open_state(secret, values.get("form_token", [""])[0])
            except (InvalidToken, ValueError):
                form_token = None
            if form_token != ["rubika-form-v1"]:
                self.send_error(403)
                return
            action = values.get("action", [""])[0]
            value = values.get("value", [""])[0]
            if action == "request":
                message, state = asyncio.run(request_code(value, secret))
            elif action == "verify":
                message, state = asyncio.run(verify_and_lookup(value, secret, values.get("state", [""])[0],
                    start_botfather=values.get("start_botfather") == ["1"]))
            else:
                self.send_error(400)
                return
        except Exception as error:
            reference = os.urandom(6).hex()
            print(json.dumps({"event":"rubika-preview-failure","reference":reference,
                              "action":action if action in ("request","verify") else "form",
                              "stage":getattr(error,"rubika_stage",None),
                              "errorType":type(error).__name__}),flush=True)
            message, state = f"پاسخ روبیکا قابل بررسی نبود. کد پیگیری: {reference}", ""
        self.render(secret, message, state)
