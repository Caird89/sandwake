"""Sandwake helper: holds the Bluetooth link to a HoMedics Drift sand table for the Sandwake page in a browser
on this computer, so the browser does not have to ask which device to use each time.

It listens on this computer only, answers only the Sandwake page, and links to the table only while that page
asks for it. Close the page or press Disconnect there, and the table is free for a phone again.
"""
import asyncio, json, logging, logging.handlers, os, re, sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from bleak import BleakClient, BleakScanner
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

PORT = int(os.environ.get("SANDWAKE_PORT", 47811))
PAGES = ["https://caird89.github.io"] + [p for p in os.environ.get("SANDWAKE_PAGES", "").split(",") if p]
HOME = Path(os.environ.get("SANDWAKE_HOME") or Path(__file__).resolve().parent)
NOTES = HOME / "table.json"
TALK, HEAR = "ffe9", "ffe4"
IS_TABLE = re.compile(r"^KS\d{6,}|drift|homedics|sandscape", re.I)
HOMES = ("ffe0", "ffe5")                       # what such a table offers, for one that does not say its name
log = logging.getLogger("sandwake")


def never(data):
    """The commands that must not reach a table: firmware, a restart of its controller, the power flag."""
    return len(data) > 3 and data[0] == 0x7B and ((data[2] & 0x7F) == 0x15 or ((data[2] & 0x7F) == 0x14 and data[3] in (12, 16)))


def last_table():
    try:
        return json.loads(NOTES.read_text()).get("address")
    except (OSError, ValueError, AttributeError):
        return None


class NotHere(RuntimeError):
    def __init__(self, heard):
        super().__init__("The helper cannot find the table. If a phone is connected to it, disconnect that first.")
        self.heard = heard


class Table:
    """The link itself. One at a time."""

    def __init__(self, heard, gone):
        self.heard, self.gone, self.client, self.half = heard, gone, None, b""

    async def link(self):
        mine, near, maybe = last_table(), {}, []

        def wanted(device, adv):
            name = (adv.local_name or device.name or "").strip()      # the real one ends in a line break
            offers = [u[4:8] if u.endswith("-0000-1000-8000-00805f9b34fb") else u[:8] for u in adv.service_uuids or []]
            near[device.address] = [name or near.get(device.address, [""])[0], offers, adv.rssi]
            if any(u in HOMES for u in offers) and device.address not in [d.address for d in maybe]:
                maybe.append(device)
            return bool(IS_TABLE.search(name)) or device.address == mine

        device = await BleakScanner.find_device_by_filter(wanted, timeout=12) or (maybe[0] if maybe else None)
        if not device:
            heard = sorted(near.values(), key=lambda n: -n[2])[:15]
            log.info("no table nearby, heard %s devices: %s", len(near), heard)
            raise NotHere(heard)
        self.client = BleakClient(device, disconnected_callback=lambda _: self.gone(), timeout=15)
        await self.client.connect()
        chars = [c for s in self.client.services for c in s.characteristics]
        pick = lambda short, kinds: next((c for c in chars if c.uuid[4:8] == short), None) or next((c for c in chars if set(kinds) & set(c.properties)), None)
        self.ears, self.mouth = pick(HEAR, ("notify", "indicate")), pick(TALK, ("write", "write-without-response"))
        if not self.ears or not self.mouth:
            raise RuntimeError("That does not look like a sand table.")
        try:
            NOTES.write_text(json.dumps({"address": device.address, "name": device.name}))
        except OSError:
            pass
        return (device.name or "").strip() or "your table"

    async def listen(self):
        await self.client.start_notify(self.ears, lambda _, data: self.heard(bytes(data)))

    async def write(self, data, sure):
        # A message can come in pieces, so look at where each one begins.
        seen = self.half + data
        while len(seen) >= 4:
            if seen[0] != 0x7B:
                seen = b""
                break
            if never(seen):
                self.half = b""
                raise RuntimeError("The helper never sends that command.")
            if seen[1] < 4 or len(seen) < seen[1]:
                break
            seen = seen[seen[1]:]
        self.half = seen
        await self.client.write_gatt_char(self.mouth, data, response=sure or "write-without-response" not in self.mouth.properties)

    async def drop(self):
        client, self.client = self.client, None
        if client:
            try:
                await asyncio.wait_for(client.disconnect(), 8)
            except Exception as why:
                log.info("while letting go: %r", why)


class Desk:
    """Who is being served. One page at a time; a press of Connect in another takes over."""

    def __init__(self):
        self.page, self.done = None, None

    async def serve(self, ws):
        host = ws.request.headers.get("Host", "").rsplit(":", 1)[0]
        if host not in ("127.0.0.1", "localhost"):
            return await ws.close(4003, "not from here")
        take = parse_qs(urlsplit(ws.request.path).query).get("take") == ["1"]
        while self.page:
            if not take:
                return await ws.close(4001, "busy")
            old, done = self.page, self.done
            await old.close(4002, "taken over")
            await done.wait()
        self.page, self.done = ws, asyncio.Event()
        out = asyncio.Queue()
        table = Table(lambda data: out.put_nowait(data), lambda: out.put_nowait(json.dumps({"t": "down"})))

        async def sender():
            while True:
                await ws.send(await out.get())

        sending = asyncio.create_task(sender())
        job = asyncio.create_task(self.talk(ws, table, out))
        left = asyncio.create_task(ws.wait_closed())
        try:
            await asyncio.wait({job, left}, return_when=asyncio.FIRST_COMPLETED)      # a page that leaves ends a search too
        finally:
            for task in (job, sending, left):
                task.cancel()
            await asyncio.gather(job, sending, left, return_exceptions=True)
            await table.drop()
            self.page = None
            self.done.set()
            log.info("page left")

    async def talk(self, ws, table, out):
        say = lambda **o: out.put_nowait(json.dumps(o))
        try:
            name = await table.link()
        except Exception as why:
            log.info("no link: %r", why)
            say(t="no", why=str(why) if isinstance(why, RuntimeError) else "The helper could not reach the table.",
                near=getattr(why, "heard", None), detail=repr(why))
            await asyncio.sleep(.3)
            return await ws.close()
        log.info("linked to %s", name)
        say(t="up", name=name, talk=list(table.mouth.properties))
        try:
            async for m in ws:
                try:
                    if m == "listen":
                        await table.listen()
                    elif isinstance(m, bytes) and len(m) > 1:
                        await table.write(m[1:], m[0] == 1)
                    say(t="ok")
                except ConnectionClosed:
                    raise
                except Exception as why:
                    log.info("not sent: %r", why)
                    say(t="bad", why=str(why) or type(why).__name__)
        except ConnectionClosed:
            pass


async def main():
    desk = Desk()
    async with serve(desk.serve, "127.0.0.1", PORT, origins=PAGES, max_size=4096, compression=None):
        log.info("ready on port %s", PORT)
        await asyncio.get_running_loop().create_future()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s",
                        handlers=[logging.handlers.RotatingFileHandler(HOME / "helper.log", maxBytes=200_000, backupCount=1)])
    logging.getLogger("websockets").setLevel(logging.CRITICAL)
    try:
        asyncio.run(main())
    except OSError as why:
        log.info("already running, or the port is taken: %s", why)
        sys.exit(1)
    except KeyboardInterrupt:
        pass
