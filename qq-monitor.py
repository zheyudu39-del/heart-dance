# -*- coding: utf-8 -*-
"""
QQ 聊天监听器 - 自动监听 QQ 聊天记录并发送到心动助手分析
使用 uiautomation 通过 Windows UI Automation 读取 QQ PC 版消息

使用方法:
1. 确保 QQ PC 版已登录并保持前台或可访问状态
2. 确保心动助手后端已启动 (npm run dev:server)
3. 安装依赖: pip install uiautomation websocket-client requests
4. 运行: python qq-monitor.py
5. 按提示输入要监听的联系人昵称
"""

import sys
import os
import io
import time
import json
import threading
import requests
import websocket
from datetime import datetime

# 修复 Windows 下 subprocess 中 Python 输出编码问题（gbk 无法编码 emoji）
if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# ============ 配置 ============
API_URL = "http://localhost:3000/api/analyze"
WS_URL = "ws://localhost:3000/ws/clipboard"
MESSAGE_WINDOW = 5         # 消息聚合窗口（秒）
MIN_MESSAGES = 1           # 最少收集多少条消息才触发分析（1=每条都分析）
MAX_MESSAGES = 1000        # 最多收集多少条消息
RECENT_FULL = 200          # 最近多少条完整发送给AI
POLL_INTERVAL = 2          # 轮询间隔（秒）
# ==============================


class MessageAggregator:
    """消息聚合器：收集一段时间内的消息，合并后发送分析"""

    def __init__(self, window_seconds=30, min_messages=4, max_messages=50):
        self.window = window_seconds
        self.min_messages = min_messages
        self.max_messages = max_messages
        self.messages = []
        self.lock = threading.Lock()
        self.timer = None
        self.on_ready = None  # callback

    def add(self, sender, content):
        with self.lock:
            self.messages.append({
                "sender": sender,
                "content": content,
                "time": datetime.now().strftime("%H:%M")
            })
            if len(self.messages) >= self.max_messages:
                self._flush()
                return
            if self.timer:
                self.timer.cancel()
            self.timer = threading.Timer(self.window, self._flush)
            self.timer.start()

    def _flush(self):
        with self.lock:
            if len(self.messages) < self.min_messages:
                print(f"  [聚合] 消息不足 {self.min_messages} 条，跳过分析")
                self.messages.clear()
                return
            msgs = self.messages.copy()
            self.messages.clear()

        total = len(msgs)

        if total <= RECENT_FULL:
            chat_text = "\n".join(
                f"[{m['sender']}] {m['time']} {m['content']}" for m in msgs
            )
        else:
            older = msgs[:-RECENT_FULL]
            recent = msgs[-RECENT_FULL:]

            user_count = sum(1 for m in older if m['sender'] == '用户')
            target_count = sum(1 for m in older if m['sender'] == '对方')
            user_avg_len = 0
            target_avg_len = 0
            if user_count > 0:
                user_avg_len = sum(len(m['content']) for m in older if m['sender'] == '用户') // user_count
            if target_count > 0:
                target_avg_len = sum(len(m['content']) for m in older if m['sender'] == '对方') // target_count

            initiator_count = {"用户": 0, "对方": 0}
            last_sender = None
            for m in older:
                if last_sender != m['sender']:
                    initiator_count[m['sender']] = initiator_count.get(m['sender'], 0) + 1
                last_sender = m['sender']

            summary = (
                f"[历史消息统计 - 共{len(older)}条]\n"
                f"用户发送: {user_count}条 (平均{user_avg_len}字/条)\n"
                f"对方发送: {target_count}条 (平均{target_avg_len}字/条)\n"
                f"话题发起: 用户{initiator_count.get('用户', 0)}次, 对方{initiator_count.get('对方', 0)}次\n"
                f"\n[以下是最近{len(recent)}条完整聊天记录]\n"
            )

            recent_text = "\n".join(
                f"[{m['sender']}] {m['time']} {m['content']}" for m in recent
            )
            chat_text = summary + recent_text

        print(f"\n{'='*50}")
        print(f"  [分析] 聚合了 {total} 条消息，发送分析...")
        print(f"{'='*50}")

        if self.on_ready:
            self.on_ready(chat_text)


class QQMonitor:
    """QQ 聊天监听器 — 使用 uiautomation 读取 QQ PC 版消息"""

    def __init__(self, target_name, my_name="我"):
        self.target_name = target_name
        self.my_name = my_name
        self.aggregator = MessageAggregator(
            window_seconds=MESSAGE_WINDOW,
            min_messages=MIN_MESSAGES,
            max_messages=MAX_MESSAGES
        )
        self.aggregator.on_ready = self._analyze
        self.ws = None
        self.seen_messages = set()

    def _analyze(self, chat_text):
        """发送聊天记录到后端分析"""
        try:
            resp = requests.post(API_URL, json={"text": chat_text}, timeout=60)
            if resp.status_code == 200:
                data = resp.json()
                report = data.get("report", {})
                pct = report.get("favorabilityPercentage", 0)
                level = report.get("level", "UNKNOWN")
                analysis = report.get("attitudeAnalysis", "")

                level_map = {
                    "VERY_COLD": "❄️ 非常冷淡",
                    "NORMAL_FRIEND": "🤝 普通朋友",
                    "SLIGHT_INTEREST": "💛 有点好感",
                    "OBVIOUS_LIKE": "💕 明显喜欢",
                    "DEEP_AMBIGUITY": "🔥 深度暧昧",
                }
                level_text = level_map.get(level, level)

                print(f"\n{'🎯'*20}")
                print(f"  好感度: {pct}% {level_text}")
                print(f"  分析: {analysis[:200]}...")
                print(f"{'🎯'*20}\n")

                # 通过 WebSocket 推送到前端
                if self.ws:
                    try:
                        self.ws.send(json.dumps({
                            "type": "qq_result",
                            "target": self.target_name,
                            "report": report
                        }))
                    except Exception:
                        pass
            else:
                print(f"  [错误] 分析请求失败: {resp.status_code} {resp.text[:200]}")
        except Exception as e:
            print(f"  [错误] 分析请求异常: {e}")

    def _on_new_message(self, sender, content):
        """处理新消息：去重 → 聚合 → WebSocket 推送"""
        if not content or not content.strip():
            return

        # 消息去重
        msg_key = f"{sender}:{content}:{int(time.time() // 5)}"
        if msg_key in self.seen_messages:
            return
        self.seen_messages.add(msg_key)
        if len(self.seen_messages) > 1000:
            self.seen_messages.clear()

        # 判断是用户还是对方
        role = "用户" if sender == self.my_name or sender == "我" else "对方"
        print(f"  [{role}] {content[:50]}")
        self.aggregator.add(role, content)

        # 每条消息发送 qq_message 到 WebSocket，触发实时教练建议
        if self.ws:
            try:
                self.ws.send(json.dumps({
                    "type": "qq_message",
                    "target": self.target_name,
                    "sender": role,
                    "content": content,
                    "time": datetime.now().strftime("%H:%M")
                }))
            except Exception:
                pass

    def _find_qq_window(self, uiautomation):
        """查找 QQ 主窗口"""
        # 尝试多种窗口名称匹配
        for name in ["QQ", "NTQQ", self.target_name]:
            try:
                win = uiautomation.WindowControl(Name=name, searchDepth=1)
                if win.Exists(maxSearchSeconds=2):
                    return win
            except Exception:
                continue
        return None

    def _read_messages(self, qq_window, uiautomation):
        """通过 UI Automation 读取当前聊天窗口的消息列表"""
        messages = []
        try:
            # 尝试查找消息列表控件
            msg_list = qq_window.ListControl(searchDepth=10)
            if not msg_list.Exists(maxSearchSeconds=2):
                return messages

            items = msg_list.GetChildren()
            for item in items:
                try:
                    text = item.Name or ""
                    if not text.strip():
                        continue
                    # QQ 消息格式通常是 "昵称 时间\n内容" 或直接是内容
                    lines = text.strip().split('\n')
                    if len(lines) >= 2:
                        sender_line = lines[0].strip()
                        content = '\n'.join(lines[1:]).strip()
                        # 判断发送者
                        if self.target_name in sender_line:
                            sender = self.target_name
                        elif self.my_name in sender_line or "我" in sender_line:
                            sender = self.my_name
                        else:
                            sender = sender_line
                        messages.append({"sender": sender, "content": content})
                    elif len(lines) == 1:
                        messages.append({"sender": "unknown", "content": lines[0].strip()})
                except Exception:
                    continue
        except Exception as e:
            print(f"  [警告] 读取消息异常: {e}")
        return messages

    def start(self):
        """启动监听"""
        print(f"\n{'='*50}")
        print(f"  心dance - QQ 聊天监听模式")
        print(f"  监听对象: {self.target_name}")
        print(f"  消息聚合窗口: {MESSAGE_WINDOW}秒")
        print(f"  最少消息数: {MIN_MESSAGES}条")
        print(f"{'='*50}\n")

        # 连接 WebSocket
        try:
            self.ws = websocket.WebSocket()
            self.ws.connect(WS_URL)
            print("  ✅ WebSocket 已连接到前端")
        except Exception as e:
            print(f"  ⚠️ WebSocket 连接失败（前端可能未启动）: {e}")
            self.ws = None

        # 启动 uiautomation 监听
        try:
            import uiautomation
            print("  ✅ uiautomation 已加载")

            qq_window = self._find_qq_window(uiautomation)
            if not qq_window:
                print("  ❌ 未找到 QQ 窗口")
                print("  请确保:")
                print("    1. QQ PC 版已登录")
                print("    2. QQ 窗口未最小化到托盘")
                print(f"    3. 已打开与 [{self.target_name}] 的聊天窗口")
                return

            print(f"  ✅ 已找到 QQ 窗口")

            # 获取当前已有消息（标记为已读，不分析）
            existing = self._read_messages(qq_window, uiautomation)
            if existing:
                for msg in existing:
                    key = f"{msg['sender']}:{msg['content']}:{int(time.time() // 5)}"
                    self.seen_messages.add(key)
                print(f"  📋 跳过已有的 {len(existing)} 条历史消息")

            print(f"\n  👂 开始监听... (按 Ctrl+C 停止)\n")

            # 轮询新消息
            while True:
                try:
                    messages = self._read_messages(qq_window, uiautomation)
                    for msg in messages:
                        self._on_new_message(msg['sender'], msg['content'])
                except Exception as e:
                    print(f"  [警告] 获取消息异常: {e}")
                time.sleep(POLL_INTERVAL)

        except ImportError:
            print("  ❌ uiautomation 未安装")
            print("  请运行: pip install uiautomation")
        except Exception as e:
            print(f"  ❌ QQ 监听启动失败: {e}")
            print("  请确保:")
            print("    1. QQ PC 版已登录")
            print("    2. QQ 窗口未最小化到托盘")
            print(f"    3. 已打开与 [{self.target_name}] 的聊天窗口")


def main():
    print("\n  💕 心动助手 - QQ 自动监听模式")
    print("  " + "="*40)

    # 支持从 stdin pipe 读取参数（后端 spawn 模式）和交互式输入
    if sys.stdin.isatty():
        # 交互式终端
        target = input("\n  请输入要监听的 QQ 联系人昵称: ").strip()
        if not target:
            print("  ❌ 昵称不能为空")
            return
        my_name = input("  请输入你的 QQ 昵称 (直接回车默认'我'): ").strip() or "我"
    else:
        # 从 stdin pipe 读取（后端 spawn 模式）
        try:
            target = sys.stdin.readline().strip()
            my_name = sys.stdin.readline().strip() or "我"
        except Exception:
            target = ""
            my_name = "我"
        if not target:
            print("  ❌ 昵称不能为空（stdin 未提供）")
            return

    print(f"  监听目标: {target}")
    print(f"  我的昵称: {my_name}")

    monitor = QQMonitor(target_name=target, my_name=my_name)

    try:
        monitor.start()
    except KeyboardInterrupt:
        print("\n\n  👋 监听已停止")


if __name__ == "__main__":
    main()
