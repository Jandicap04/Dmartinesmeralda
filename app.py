"""Servidor local para previsualizar la tienda estática."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent


class StoreHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path.rstrip("/") == "/admin":
            self.path = "/admin.html"
        elif self.path.rstrip("/") in ("", "/"):
            self.path = "/index.html"
        super().do_GET()


if __name__ == "__main__":
    address = ("127.0.0.1", 8000)
    print("Tienda disponible en http://127.0.0.1:8000")
    ThreadingHTTPServer(address, StoreHandler).serve_forever()
