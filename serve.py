"""Servidor local para probar el visor de la cámara VRP.

Uso:  python serve.py [puerto]      (por defecto 8080)

Sirve esta carpeta en http://localhost:PUERTO con los tipos MIME correctos
(en Windows, Python a veces entrega los .js como texto plano y el navegador
no los carga) y sin caché, para ver los cambios al recargar.
"""
import http.server
import os
import sys

PUERTO = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
RAIZ = os.path.dirname(os.path.abspath(__file__))


class Manejador(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".glb": "model/gltf-binary",
        ".gltf": "model/gltf+json",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=RAIZ, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    # Solo escucha en este equipo; ngrok se conecta por localhost.
    with http.server.ThreadingHTTPServer(("127.0.0.1", PUERTO), Manejador) as srv:
        print(f"Visor disponible en http://localhost:{PUERTO}")
        print(f"Para el celular (otra terminal):  ngrok http {PUERTO}")
        print("Ctrl+C para detener.")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
