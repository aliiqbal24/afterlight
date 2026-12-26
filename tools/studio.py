"""Optional loopback UI. Loads the same site with a paste box for the local model."""

from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import argparse, json, mimetypes
from intake import ROOT, check_model, extract

SITE = ROOT / "site"
assets = {
    "/" + p.relative_to(SITE).as_posix(): p
    for p in SITE.rglob("*")
    if p.is_file()
    and not p.is_symlink()
    and p.suffix in {".woff2", ".txt", ".css", ".js", ".html"}
}
assets["/"] = SITE / "index.html"


class Local(BaseHTTPRequestHandler):
    def reply(self, data, status=200, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != address or self.path not in assets:
            return self.reply(b"{}", 404)
        p = assets[self.path]
        data = p.read_bytes()
        if p.suffix == ".html":
            data = data.replace(
                b'<script src="review.js">',
                b'<script>window.localIntake=true</script><script src="review.js">',
            )
        self.reply(data, mime=mimetypes.guess_type(p)[0] or "application/octet-stream")

    def do_POST(self):
        if (
            self.path != "/intake"
            or self.headers.get("Host") != address
            or self.headers.get("Origin") != "http://" + address
            or self.headers.get("Content-Type") != "application/json"
        ):
            return self.reply(b"{}", 400)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 1 <= size <= 10000:
                raise ValueError()
            payload = json.loads(self.rfile.read(size))
            if type(payload.get("note")) is not str:
                raise ValueError()
            answer = extract(payload["note"], args.model, args.bin)
        except Exception:
            return self.reply(b"{}", 422)
        self.reply(json.dumps(answer).encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--bin", default="llama-completion")
    parser.add_argument("--port", type=int, default=8177)
    args = parser.parse_args()
    check_model(args.model)
    address = "127.0.0.1:" + str(args.port)
    with HTTPServer(("127.0.0.1", args.port), Local) as server:
        print("Open http://" + address + "/", flush=True)
        server.serve_forever()
