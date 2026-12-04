"""Local-only Upstash HTTP fixture with real Redis command/Lua semantics via fakeredis."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import fakeredis
store = fakeredis.FakeRedis(decode_responses=True)
class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            payload = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            def run(command):
                try:
                    value = store.execute_command(*command)
                    if str(command[0]).upper() == 'SET' and value is True: value = 'OK'
                    if isinstance(value, set): value = sorted(value)
                    if str(command[0]).upper() == 'HGETALL': value = [part for pair in value.items() for part in pair]
                    return {'result': value}
                except Exception as error: return {'error': str(error)}
            result = [run(c) for c in payload] if self.path == '/pipeline' else run(payload)
            data = json.dumps(result).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(data)
        except Exception:
            self.send_response(500); self.end_headers()
    def log_message(self, *_args): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
print(server.server_address[1], flush=True)
server.serve_forever()
