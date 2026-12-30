"""Check the full daily cycle in two browsers with a temporary clock and SQLite file.

The test starts its own loopback server. It cannot target a live deployment.
The simulated server date exists only inside this test process.
"""

import asyncio
import os
import secrets
import socket
import sys
import tempfile
import time
from pathlib import Path

import uvicorn
from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


async def run(folder):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = "http://127.0.0.1:" + str(sock.getsockname()[1])
        os.environ.update(
            DATABASE_URL="sqlite:///" + (folder / "fixtures.db").as_posix(),
            SECURE_COOKIE="false",
            JWT_SECRET=secrets.token_hex(48),
            PUBLIC_ORIGIN=url,
        )
        from backend import db
        from backend.main import app

        assert db.engine.url.database == (folder / "fixtures.db").as_posix()
        now = int(time.time())
        db.now = lambda: now
        server = uvicorn.Server(
            uvicorn.Config(app, log_level="error", access_log=False)
        )
        task = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            while not server.started:
                if task.done():
                    await task
                await asyncio.sleep(0.02)
            async with async_playwright() as w:
                browser = await w.chromium.launch(executable_path=os.getenv("CHROMIUM"))
                pages = []
                credentials = dict(name="daily_user", password=secrets.token_hex(16))
                for _ in range(2):
                    p = await browser.new_page()
                    pages.append(p)
                    await p.goto(url + "/openapi.json")
                    await p.evaluate(
                        """credentials=>{
                      window.call=async(route,data=credentials)=>{
                        const res=await fetch('/api/'+route,data?{method:'POST',headers:{'X-Game':'punju','Content-Type':'application/json'},body:JSON.stringify(data)}:{})
                        return {status:res.status, data:await res.json()}
                      }
                    }""",
                        credentials,
                    )
                assert (await pages[0].evaluate("call('register')"))["data"][
                    "balance"
                ] == 100000
                balance = 100000
                for i in range(8):
                    day = i % 7 + 1
                    if i:
                        now += (4 if i == 3 else 1) * 86400
                    for p in pages:
                        login = await p.evaluate("call('login')")
                        assert (
                            login["status"] == 200
                            and login["data"]["balance"] == balance
                        )
                        offer = login["data"]["daily"]
                        assert offer["day"] == day and offer["available"]
                        assert offer["badge"] == (i >= 7)
                    results = await asyncio.gather(
                        *[p.evaluate("call('daily',{})") for p in pages]
                    )
                    assert sorted(r["status"] for r in results) == [200, 409]
                    assert (
                        next(r["data"] for r in results if r["status"] == 200)["amount"]
                        == day * 10000
                    )
                    balance += day * 10000
                    for p in pages:
                        profile = (await p.evaluate("call('me',null)"))["data"]
                        assert (
                            profile["balance"] == balance
                            and len(profile["ledger"]) == i + 2
                        )
                        assert (
                            profile["daily"]["claimed"] == i + 1
                            and not profile["daily"]["available"]
                        )
                        assert profile["daily"]["badge"] == (i >= 6)
                    print(
                        "Day",
                        day,
                        "one credit, one duplicate rejected, balance",
                        balance,
                    )
                assert balance == 390000
                await browser.close()
        finally:
            server.should_exit = True
            await task
            db.engine.dispose()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp:
        asyncio.run(run(Path(temp)))
