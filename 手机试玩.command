#!/bin/zsh
cd -- "${0:A:h}" || exit 1
lanip=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
if curl --silent --max-time 1 http://127.0.0.1:17836/ | grep -q '<title>点钞机别停 · Keep Counting</title>'; then
  echo "试玩服务正在运行。手机连接同一 Wi-Fi 后，打开 http://${lanip}:17836/"
  read -k 1 '?按任意键关闭此窗口。'
else
  echo "手机连接同一 Wi-Fi 后，打开 http://${lanip}:17836/"
  exec python3 scripts/serve.py
fi
