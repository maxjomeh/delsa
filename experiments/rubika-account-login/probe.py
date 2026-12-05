"""Local-only Rubika login and BotFather discovery experiment."""
import asyncio
import html
import logging
import os
import re
import secrets
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs

import aiohttp
from Crypto.PublicKey import RSA
from Crypto.Signature import pkcs1_15
from rubpy import Client
from rubpy.crypto import Crypto
from rubpy.sessions import StringSession

HOST = "127.0.0.1"
PORT = 8765
ORIGIN = f"http://{HOST}:{PORT}"
CSRF = secrets.token_urlsafe(32)
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
logger = logging.getLogger("rubika-probe")
logger.disabled = True
logging.getLogger("rubpy.network").disabled = True


async def require_rubika_https(_session, _context, params):
    host = params.url.host or ""
    if (params.url.scheme != "https" or params.url.port != 443 or
            not host.endswith((".rubika.ir", ".iranlms.ir"))):
        raise ValueError("Unexpected Rubika endpoint")


async def reject_redirect(_session, _context, _params):
    raise ValueError("Unexpected Rubika redirect")


async def connect_verified(client):
    await client.connect()
    transport = client.connection
    # Rubpy 7.3.5 defaults to unverified TLS. Replace its unused session
    # before any request can carry an account credential.
    await transport.session.close()
    trace = aiohttp.TraceConfig()
    trace.on_request_start.append(require_rubika_https)
    trace.on_request_redirect.append(reject_redirect)
    transport.session = aiohttp.ClientSession(
        headers=transport.headers,
        trust_env=os.environ.get("RUBIKA_PROBE_USE_CONFIGURED_PROXY") == "1",
        connector=aiohttp.TCPConnector(ssl=True, limit=4),
        timeout=aiohttp.ClientTimeout(total=client.timeout),
        trace_configs=[trace],
    )


class Probe:
    def __init__(self):
        self.client = None
        self.phone = None
        self.phone_hash = None
        self.expires = 0

    async def close(self):
        client, self.client = self.client, None
        self.phone = self.phone_hash = None
        self.expires = 0
        if client is not None and hasattr(client, "connection"):
            await client.disconnect()

    async def request_code(self, value):
        phone = re.sub(r"[\s()-]", "", value.translate(DIGITS))
        if re.fullmatch(r"09[0-9]{9}", phone):
            phone = "98" + phone[1:]
        phone = phone.removeprefix("+")
        if not re.fullmatch(r"989[0-9]{9}", phone):
            return "شمارهٔ آزمایشی معتبر وارد کنید."
        if self.client is not None and time.monotonic() < self.expires:
            return "درخواست قبلی هنوز فعال است."
        await self.close()
        self.client = Client(StringSession(), logger=logger, timeout=12, max_retries=1)
        self.phone = phone
        await connect_verified(self.client)
        result = await self.client.send_code(phone, send_type="Internal")
        if result.status != "OK" or not result.phone_code_hash:
            await self.close()
            return "روبیکا درخواست کد را تأیید نکرد."
        self.phone_hash = result.phone_code_hash
        self.expires = time.monotonic() + 180
        return "درخواست ارسال کد تأیید شد."

    async def verify_and_lookup(self, value):
        code = value.translate(DIGITS).strip()
        if not self.client or time.monotonic() >= self.expires:
            await self.close()
            return "مهلت ورود پایان یافته است."
        if not re.fullmatch(r"[0-9]{4,8}", code):
            return "کد تأیید معتبر وارد کنید."
        client = self.client
        try:
            public_key, private_key = Crypto.create_keys()
            result = await client.sign_in(code, self.phone, self.phone_hash, public_key)
            if result.status != "OK":
                return "روبیکا ورود را تأیید نکرد."
            client.auth = Crypto.decrypt_RSA_OAEP(private_key, result.auth)
            client.key = Crypto.passphrase(client.auth)
            client.decode_auth = Crypto.decode_auth(client.auth)
            client.import_key = pkcs1_15.new(RSA.import_key(private_key.encode()))
            bot = await client.get_object_by_username("BotFather")
            if getattr(bot, "user", None) or getattr(bot, "bot", None):
                return "ورود موفق بود و جست‌وجوی BotFather یک حساب برگرداند."
            return "ورود موفق بود ولی جست‌وجوی BotFather حسابی برنگرداند."
        finally:
            await self.close()


probe = Probe()
loop = asyncio.new_event_loop()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def page(self, message=""):
        pending = probe.client is not None and time.monotonic() < probe.expires
        stage, label, button = (
            ("verify", "کد ورود روبیکا", "تأیید و بررسی BotFather")
            if pending else ("request", "شماره حساب آزمایشی", "درخواست کد")
        )
        markup = f"""<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">
<title>تست محلی اتصال روبیکا</title><h1>تست محلی اتصال روبیکا</h1>
<p>فقط از حساب آزمایشی استفاده کنید. این فرم فقط ورود و جست‌وجوی BotFather را تست می‌کند.</p>
<p role="status">{html.escape(message)}</p>
<form method="post" action="/{stage}"><input type="hidden" name="csrf" value="{CSRF}">
<label>{label}<input required name="value" type="password" inputmode="numeric" autocomplete="off"></label>
<button>{button}</button></form></html>"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(markup.encode())

    def do_GET(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}" or self.path != "/":
            self.send_error(404)
            return
        self.page()

    def do_POST(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}" or self.headers.get("Origin") != ORIGIN:
            self.send_error(403)
            return
        if self.path not in ("/request", "/verify"):
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 2048:
                raise ValueError()
            values = parse_qs(self.rfile.read(length).decode(), max_num_fields=2)
            if not secrets.compare_digest(values.get("csrf", [""])[0], CSRF):
                self.send_error(403)
                return
            action = probe.request_code if self.path == "/request" else probe.verify_and_lookup
            message = loop.run_until_complete(action(values.get("value", [""])[0]))
        except Exception:
            loop.run_until_complete(probe.close())
            message = "برقراری ارتباط یا بررسی پاسخ روبیکا ممکن نشد."
        self.page(message)


if __name__ == "__main__":
    try:
        with HTTPServer((HOST, PORT), Handler) as server:
            print(ORIGIN, flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        loop.run_until_complete(probe.close())
        loop.close()
