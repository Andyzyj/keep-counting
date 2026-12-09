#!/usr/bin/env python3
import argparse
import functools
import http.server
import pathlib
import socket
import sys
import subprocess

root = pathlib.Path(__file__).resolve().parents[1] / 'dist' / 'web'
parser = argparse.ArgumentParser(description='在当前局域网开放第一班试玩')
parser.add_argument('--port', type=int, default=17836)
args = parser.parse_args()
if not (root / 'counter.js').is_file():
    sys.exit('请先在项目目录运行 node scripts/build.js')

class GameFiles(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control','no-cache')
        super().end_headers()

try:
    server = http.server.ThreadingHTTPServer(('0.0.0.0', args.port), functools.partial(GameFiles, directory=str(root)))
except OSError as err:
    sys.exit(f'试玩服务启动失败，端口 {args.port}。{err}')
def lan_address():
    if sys.platform == 'darwin':
        for interface in ('en0', 'en1'):
            result = subprocess.run(['/usr/sbin/ipconfig', 'getifaddr', interface], capture_output=True, text=True)
            if result.returncode == 0 and result.stdout.strip():
                return result.stdout.strip()
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(('192.0.2.1', 9))
            return probe.getsockname()[0]
        except OSError:
            return socket.gethostbyname(socket.gethostname())

address = lan_address()
print(f'手机与电脑连接同一 Wi-Fi，手机浏览器打开 http://{address}:{args.port}/', flush=True)
server.serve_forever()
