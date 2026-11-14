"""Dual-stack (IPv4 + IPv6) runner for interview-service on Windows and Linux."""

import socket
import uvicorn
from app.main import app

def main():
    sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    try:
        sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
    except Exception:
        pass
    sock.bind(("::", 8202))
    sock.listen(128)

    config = uvicorn.Config(app, log_level="info")
    server = uvicorn.Server(config)
    server.run(sockets=[sock])

if __name__ == "__main__":
    main()
