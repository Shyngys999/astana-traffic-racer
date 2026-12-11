#!/usr/local/bin/python3
import http.server
import socket
import socketserver
import os

PORT = 8080
ROOT = os.path.dirname(os.path.abspath(__file__))

def get_lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()

os.chdir(ROOT)
Handler = http.server.SimpleHTTPRequestHandler
socketserver.TCPServer.allow_reuse_address = True

with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
    lan_ip = get_lan_ip()
    print(f"Astana Traffic Racer запущен!")
    print(f"  На этом Mac:  http://localhost:{PORT}")
    print(f"  На iPhone (в той же Wi-Fi сети): http://{lan_ip}:{PORT}")
    print("Совет для iPhone: в Safari нажмите 'Поделиться' -> 'На экран Домой'.")
    httpd.serve_forever()
