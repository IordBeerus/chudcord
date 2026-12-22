"""One-shot: download every /assets/* file referenced by the Discord snapshot
into public/assets so the client bundle is served locally (instant) instead of
live-proxied through Next -> discord.com on every page load."""
import concurrent.futures
import re
import os
import sys
import urllib.request

SNAPSHOT = "/home/z/my-project/mini-services/discord-server/assets/snapshot/index.html"
OUTDIR = "/home/z/my-project/public/assets"

html = open(SNAPSHOT).read()
names = sorted(set(re.findall(r"/assets/([A-Za-z0-9._\-]+)", html)))
print("assets referenced:", len(names), flush=True)


def get(name: str):
    dest = os.path.join(OUTDIR, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return (name, "cached")
    url = "https://discord.com/assets/" + name
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
        with open(dest, "wb") as f:
            f.write(data)
        return (name, "ok")
    except Exception as e:  # noqa: BLE001
        return (name, "FAIL %s" % e)


ok = fail = 0
with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
    for i, (name, status) in enumerate(ex.map(get, names)):
        if status.startswith("FAIL"):
            fail += 1
            print("FAIL", name, status, flush=True)
        else:
            ok += 1
        if (i + 1) % 50 == 0:
            print("progress %d/%d" % (i + 1, len(names)), flush=True)
print("DONE ok=%d fail=%d" % (ok, fail), flush=True)
sys.exit(1 if fail else 0)
