"""Refresh a game's route file from the game: run this, open the page it names with ?manual, and paste the line it
prints into the browser console. The page exports the route and posts it here once; this writes the file (one key
per line, so a diff shows what changed) and stops.

    python -X utf8 server/export_route.py              # the climb: server/route.json, from peak/scores/routedata.js
    python -X utf8 server/export_route.py downhill     # server/downhill.json, from peak/downhill/routedata.js
    python -X utf8 server/export_route.py downhill ice # a level of it (games.py's LEVELS): server/downhill-ice.json,
                                                       # from downhill.html?level=ice&manual
    python -X utf8 server/export_route.py emoji        # server/emoji.json, from peak/emoji/routedata.js (its board's
                                                       # fields too: the page takes a few seconds)
    python -X utf8 server/export_route.py flip         # server/flip.json, from peak/flip/routedata.js
"""
import json
import re
import secrets
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "route.json"
LOCAL = re.compile(r"^http://(127\.0\.0\.1|localhost):[0-9]{2,5}$")    # the page, on any dev server here
# game: (the file, the keys it must have, the page, the export in the page's console)
GAMES = {
    "peak": (OUT, {"v", "rig", "beamSpeed", "solids", "beams", "checkpoints", "summit", "rail", "gusts", "fingerprint",
                   "movers"},
             "peak.html", "(await import('./peak/scores/routedata.js')).exportRoute(peak)"),
    "downhill": (HERE / "downhill.json", {"v", "game", "g", "feel", "chair", "piste", "features", "river", "floes",
                                          "line", "lip", "hard", "pins", "bonus", "fingerprint"},
                 "downhill.html", "(await import('./peak/downhill/routedata.js')).exportRoute(downhill)"),
    "emoji": (HERE / "emoji.json", {"v", "game", "field", "deal", "board", "mnot", "touch", "warp", "prize", "finale",
                                    "crack", "quake", "teeter", "fields", "fingerprint"},
              "emoji.html", "(await import('./peak/emoji/routedata.js')).exportRoute(emoji)"),
    "flip": (HERE / "flip.json", {"v", "game", "deck", "rules", "tables", "fingerprint"},
             "flip.html", "(await import('./peak/flip/routedata.js')).exportRoute(flip)"),
}


def write(route, path=OUT):
    lines = [f"  {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in route.items()]
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")


def main(game="peak", port=5289, level=""):
    out, needed, page, export = GAMES[game]
    if level:                                       # another level: its own file, the page asked for it
        out, page = HERE / f"{game}-{level}.json", f"{page}?level={level}&"
    else:
        page += "?"
    ticket = secrets.token_urlsafe(12)
    done = {}

    class Handler(BaseHTTPRequestHandler):
        def cors(self):
            origin = self.headers.get("Origin", "")
            if LOCAL.match(origin):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def do_OPTIONS(self):
            self.send_response(204)
            self.cors()
            self.end_headers()

        def do_POST(self):
            size = int(self.headers.get("Content-Length") or 0)
            ok = self.path == f"/route?ticket={ticket}" and 0 < size < 2_000_000
            route = json.loads(self.rfile.read(size)) if ok else None
            ok = ok and isinstance(route, dict) and needed <= route.keys()
            if ok:
                write(route, out)
                done["fingerprint"] = route["fingerprint"]
            self.send_response(200 if ok else 400)
            self.cors()
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", port), Handler)
    print(f"Paste this into the console of http://127.0.0.1:5280/{page}manual :\n")
    print(f"fetch('http://127.0.0.1:{port}/route?ticket={ticket}', {{ method: 'POST', body: JSON.stringify("
          f"await {export}) }})"
          f".then(r => console.log(r.status))\n")
    while "fingerprint" not in done:
        server.handle_request()
    print(f"Wrote {out} (fingerprint {done['fingerprint'][:12]}).")


if __name__ == "__main__":
    args = sys.argv[1:]
    name = args.pop(0) if args and args[0] in GAMES else "peak"
    level = args.pop(0) if args and not args[0].isdigit() else ""
    main(name, int(args[0]) if args else 5289, level)
