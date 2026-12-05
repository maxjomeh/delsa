import logging
import os

import aiohttp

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

