# Servidor do frontend para desenvolvimento: mesma pasta frontend/ na porta 5500, sem cache.
import functools
import http.server

class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

http.server.test(HandlerClass=functools.partial(SemCache, directory="frontend"), port=5500)
