# Rubika login probe

Use an isolated test account. The server binds to loopback and keeps the Rubika
session in memory. It requests a login code and performs a BotFather username
lookup. This experiment neither sends messages to BotFather nor creates a bot.
It is intended for local validation and must not be exposed publicly.

```sh
python -m venv .venv
.venv/bin/python -m pip install rubpy==7.3.5
.venv/bin/python experiments/rubika-account-login/probe.py
```

Open http://127.0.0.1:8765 on the same machine. After testing, revoke the test
session in Rubika's active devices if it appears there.
