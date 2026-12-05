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
from http.cookies import SimpleCookie, CookieError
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
SESSION_TTL = 1800
SESSION_COOKIE = '__Host-delsa-rubika-test'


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


def collect_chat_objects(payload):
    objects = {}
    if isinstance(payload, list):
        for obj in payload:
            if isinstance(obj, dict):
                key = obj.get("object_guid") or obj.get("user_guid") or obj.get("group_guid") or obj.get("channel_guid")
                if isinstance(key, str):
                    objects[key] = obj
    elif isinstance(payload, dict):
        for key, obj in payload.items():
            if key in ("abs_objects", "objects", "users", "groups", "channels"):
                objects.update(collect_chat_objects(obj))
            elif isinstance(obj, dict) and re.fullmatch(r"[ubgc]0[a-zA-Z0-9]{10,60}", key):
                objects[key] = obj
    return objects


def chat_title(obj, chat):
    sources = [obj] + [obj[key] for key in ("abs_object", "object", "user", "group", "channel")
                       if isinstance(obj.get(key), dict)] + [chat]
    for entry in sources:
        name = " ".join(entry[key].strip() for key in ("first_name", "last_name")
                        if isinstance(entry.get(key), str) and entry[key].strip())
        for value in (entry.get("title"), entry.get("object_name"), name, entry.get("username")):
            if isinstance(value, str) and value.strip():
                return value.strip()[:120]
    return None


async def lookup_chat_titles(client, missing):
    batches = {"u": ("getUserInfo","user_guid"), "g": ("getGroupInfo","group_guid"),
               "c": ("getChannelInfo","channel_guid")}
    gate = asyncio.Semaphore(3)

    async def lookup(guid):
        method = batches.get(guid[0])
        if not method or not re.fullmatch(r"[ugc]0[a-zA-Z0-9]{10,60}", guid):
            return guid, None
        name, parameter = method
        try:
            async with gate:
                result = await client.builder(name, dict=True, input={parameter:guid})
            return guid, result if isinstance(result, dict) else None
        except Exception as error:
            print(json.dumps({"event":"rubika-individual-title-lookup-failed","method":name,
                              "errorType":type(error).__name__}),flush=True)
            return guid, None

    return {guid: data for guid, data in await asyncio.gather(*(lookup(guid) for guid in missing))
            if data is not None}


async def list_account_chats(client):
    chats = {}
    objects = {}
    cursor = None
    visited = set()
    for _ in range(3):
        page = await client.builder("getChats", dict=True, input={"start_id": cursor} if cursor else {})
        if not isinstance(page, dict) or not isinstance(page.get("chats"), list):
            raise ValueError("Invalid chat list")
        objects.update(collect_chat_objects(page))
        for chat in page["chats"]:
            if isinstance(chat, dict) and isinstance(chat.get("object_guid"), str):
                chats[chat["object_guid"]] = chat
        next_cursor = page.get("next_start_id")
        if not isinstance(next_cursor, (str, int)) or not next_cursor or next_cursor in visited:
            cursor = None
            break
        visited.add(next_cursor)
        cursor = next_cursor
    missing = [guid for guid, chat in chats.items() if not chat_title(objects.get(guid, {}), chat)]
    if missing:
        try:
            resolved = await client.builder("getAbsObjects", dict=True, input={"object_guids": missing})
            objects.update(collect_chat_objects(resolved))
        except Exception as error:
            print(json.dumps({"event":"rubika-chat-title-lookup-failed","errorType":type(error).__name__}),flush=True)
    missing = [guid for guid, chat in chats.items() if not chat_title(objects.get(guid, {}), chat)]
    if missing:
        objects.update(await lookup_chat_titles(client, missing))
    labels = [chat_title(objects.get(guid, {}), chat) or f"عنوان در دسترس نیست — گفت‌وگو {index}"
              for index, (guid, chat) in enumerate(chats.items(), start=1)]
    print(json.dumps({"event":"rubika-chat-title-result","count":len(labels),
                      "unresolved":sum(label.startswith("عنوان در دسترس نیست") for label in labels)}),flush=True)
    return labels, cursor is not None


async def verify_and_lookup(code, secret, sealed):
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
        stage = "chat-list"
        labels, more = await list_account_chats(client)
        session = seal_state(secret, [client.auth, private_key, endpoint])
        return "ورود موفق بود. " + chat_status(labels, more), "", labels, session
    except Exception as error:
        error.rubika_stage = getattr(error, "rubika_stage", stage)
        raise
    finally:
        await client.disconnect()


async def read_saved_session(secret, token):
    auth, private_key, endpoint = json.loads(cipher(secret).decrypt(token.encode(), ttl=SESSION_TTL))
    client = Client(StringSession(), auth=auth, logger=logger, timeout=10, max_retries=1)
    await connect_verified(client)
    try:
        await require_rubika_https(None, None, SimpleNamespace(url=URL(endpoint)))
        client.connection.api_url = endpoint
        client.key = Crypto.passphrase(auth)
        client.decode_auth = Crypto.decode_auth(auth)
        client.import_key = pkcs1_15.new(RSA.import_key(private_key.encode()))
        return await list_account_chats(client)
    finally:
        await client.disconnect()


def chat_status(labels, more):
    status = f"تعداد گفتگوهای دریافت‌شده: {len(labels)}."
    if more:
        status += " فهرست به سه صفحهٔ اول محدود است."
    return status


class handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def configured_secret(self):
        secret = os.environ.get("RUBIKA_TEST_ACCESS_SECRET", "")
        host = os.environ.get("RUBIKA_TEST_HOST") or os.environ.get("VERCEL_URL", "")
        if len(secret) < 32 or not host or self.headers.get("Host") != host:
            self.send_error(404)
            return None
        return secret

    def authenticate(self, secret):
        try:
            token = SimpleCookie(self.headers.get("Cookie", "")).get("__Host-delsa-rubika-admin")
            return bool(token and json.loads(cipher(secret).decrypt(token.value.encode(), ttl=3600))
                        == ["rubika-preview-admin-v1"])
        except (CookieError, InvalidToken, ValueError):
            return False

    def render_login(self, secret, message=""):
        form_token = seal_state(secret, ["rubika-admin-login-v1"])
        page = f"""<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">
<title>ورود مدیر آزمایش روبیکا</title><h1>ورود مدیر آزمایش روبیکا</h1>
<p role="status">{html.escape(message)}</p>
<form method="post"><input type="hidden" name="action" value="admin-login">
<input type="hidden" name="form_token" value="{form_token}">
<label>نام کاربری <input name="username" value="admin" required autocomplete="username"></label>
<label>رمز آزمایش <input name="password" type="password" required autocomplete="current-password"></label>
<button type="submit">ورود مدیر</button></form></html>"""
        self.send_response(200)
        self.send_header("Content-Type","text/html; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy","default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(page.encode())

    def accept_login(self, secret, values):
        try:
            state = open_state(secret, values.get("form_token", [""])[0])
        except (InvalidToken, ValueError):
            state = None
        if state != ["rubika-admin-login-v1"]:
            self.send_error(403)
            return
        username = values.get("username", [""])[0]
        password = values.get("password", [""])[0]
        if username != "admin" or not hmac.compare_digest(password.encode(), secret.encode()):
            self.render_login(secret, "نام کاربری یا رمز آزمایش پذیرفته نشد.")
            return
        token = seal_state(secret, ["rubika-preview-admin-v1"])
        self.send_response(303)
        self.send_header("Location","/")
        self.send_header("Cache-Control","no-store")
        self.send_header("Set-Cookie",f"__Host-delsa-rubika-admin={token}; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=Strict")
        self.end_headers()

    def render(self, secret, message="", state="", chats=None, session=None):
        form_token = seal_state(secret, ['rubika-form-v1'])
        label = "کد ورود روبیکا" if state else "شمارهٔ حساب آزمایشی"
        action = "verify" if state else "request"
        chat_list = "" if chats is None else "<h2>گفت‌وگوهای روبیکا</h2><ul>" + "".join(
            f"<li>{html.escape(label)}</li>" for label in chats) + "</ul>"
        controls = f'<form method="post"><input type="hidden" name="action" value="forget"><input type="hidden" name="form_token" value="{form_token}"><button>پایان نشست آزمایشی</button></form><p><a href="/">به‌روزرسانی گفتگوها</a></p>' if chats is not None else ""
        login = "" if chats is not None else f'<form method="post"><input type="hidden" name="action" value="{action}"><input type="hidden" name="form_token" value="{form_token}"><input type="hidden" name="state" value="{html.escape(state, quote=True)}"><label>{label}<input required type="password" name="value" autocomplete="off"></label><button>ادامه</button></form>'
        body = f"""<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">
<title>گفت‌وگوهای روبیکا</title><h1>تست ورود روبیکا</h1>
<p>با حساب آزمایشی وارد شوید. پس از ورود، فهرست گفتگوها نمایش داده می‌شود.</p>
<p role="status">{html.escape(message)}</p>{chat_list}
{login}{controls}</html>"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        self.send_header("Referrer-Policy", "no-referrer")
        if session is not None:
            age = SESSION_TTL if session else 0
            self.send_header("Set-Cookie", f"{SESSION_COOKIE}={session}; Path=/; Max-Age={age}; Secure; HttpOnly; SameSite=Strict")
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
        secret = self.configured_secret()
        if not secret:
            return
        if not self.authenticate(secret):
            self.render_login(secret)
            return
        try:
            saved = SimpleCookie(self.headers.get("Cookie", "")).get(SESSION_COOKIE)
        except CookieError:
            saved = None
        if not saved:
            self.render(secret)
            return
        try:
            labels, more = asyncio.run(read_saved_session(secret, saved.value))
            self.render(secret, chat_status(labels, more), chats=labels)
        except InvalidToken:
            self.render(secret, "نشست آزمایشی منقضی شده است.", session="")
        except Exception as error:
            print(json.dumps({"event":"rubika-resume-failure","errorType":type(error).__name__}),flush=True)
            if type(error).__name__ in ("NotRegistered", "InvalidAuth"):
                self.render(secret, "روبیکا نشست قبلی را نپذیرفت. دوباره وارد شوید.", session="")
            else:
                self.render(secret, "خواندن فهرست فعلاً ممکن نشد. دوباره صفحه را باز کنید.", chats=[])

    def do_POST(self):
        secret = self.configured_secret()
        if not secret:
            return
        if self.headers.get("Sec-Fetch-Site") == "cross-site":
            self.send_error(403)
            return
        action = ""
        chats = None
        session = None
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 2048:
                self.send_error(400)
                return
            values = parse_qs(self.rfile.read(length).decode(), max_num_fields=5)
            if values.get("action") == ["admin-login"]:
                self.accept_login(secret, values)
                return
            if not self.authenticate(secret):
                self.send_error(401)
                return
            try:
                form_token = open_state(secret, values.get("form_token", [""])[0])
            except (InvalidToken, ValueError):
                form_token = None
            if form_token != ["rubika-form-v1"]:
                self.send_error(403)
                return
            action = values.get("action", [""])[0]
            value = values.get("value", [""])[0]
            if action == "forget":
                self.render(secret, "نشست از این مرورگر پاک شد.", session="")
                return
            if action == "request":
                message, state = asyncio.run(request_code(value, secret))
            elif action == "verify":
                outcome = asyncio.run(verify_and_lookup(value, secret, values.get("state", [""])[0]))
                message, state = outcome[:2]
                if len(outcome) == 4:
                    chats, session = outcome[2:]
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
        self.render(secret, message, state, chats, session)
