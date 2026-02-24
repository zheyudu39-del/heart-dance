# -*- coding: utf-8 -*-
"""
微信聊天监听器 - 自动监听微信聊天记录并发送到心动助手分析
使用 wxauto 通过 Windows UI Automation 读取微信消息

使用方法:
1. 确保 PC 版微信已登录并保持前台或可访问状态
2. 确保心动助手后端已启动 (npm run dev:server)
3. 运行: python wechat-monitor.py
4. 按提示输入要监听的联系人昵称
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
MESSAGE_WINDOW = 5         # 消息聚合窗口（秒），收到消息后等待这么久再分析（合并连续消息）
MIN_MESSAGES = 1           # 最少收集多少条消息才触发分析（1=每条都分析）
MAX_MESSAGES = 1000        # 最多收集多少条消息
RECENT_FULL = 200          # 最近多少条完整发送给AI
SUMMARY_OLDER = True       # 超出RECENT_FULL的部分做统计摘要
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
            # 达到上限立即触发
            if len(self.messages) >= self.max_messages:
                self._flush()
                return
            # 重置定时器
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
            # 消息不多，全部发送
            chat_text = "\n".join(
                f"[{m['sender']}] {m['time']} {m['content']}" for m in msgs
            )
        else:
            # 消息很多，前面的做统计摘要，最近的完整发送
            older = msgs[:-RECENT_FULL]
            recent = msgs[-RECENT_FULL:]

            # 统计摘要
            user_count = sum(1 for m in older if m['sender'] == '用户')
            target_count = sum(1 for m in older if m['sender'] == '对方')
            user_avg_len = 0
            target_avg_len = 0
            if user_count > 0:
                user_avg_len = sum(len(m['content']) for m in older if m['sender'] == '用户') // user_count
            if target_count > 0:
                target_avg_len = sum(len(m['content']) for m in older if m['sender'] == '对方') // target_count

            # 谁先发起对话的统计
            initiator_count = {"用户": 0, "对方": 0}
            last_sender = None
            gap_threshold = 10  # 分钟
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
        if total > RECENT_FULL:
            print(f"  [分析] 前 {total - RECENT_FULL} 条做统计摘要，最近 {RECENT_FULL} 条完整发送")
        print(f"{'='*50}")

        if self.on_ready:
            self.on_ready(chat_text)


class WeChatMonitor:
    """微信聊天监听器"""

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
        # 记录上次看到的最后几条消息的指纹，用于增量检测
        self.last_fingerprints = []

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

                # 同时通过 WebSocket 推送到前端
                if self.ws:
                    try:
                        self.ws.send(json.dumps({
                            "type": "wechat_result",
                            "target": self.target_name,
                            "report": report
                        }))
                    except Exception:
                        pass
            else:
                print(f"  [错误] 分析请求失败: {resp.status_code} {resp.text[:200]}")
        except Exception as e:
            print(f"  [错误] 分析请求异常: {e}")

    def _get_fingerprint(self, msg):
        """提取消息指纹 (sender, content)"""
        try:
            sender = getattr(msg, 'sender', None) or ''
            content = getattr(msg, 'content', None) or ''
        except (AttributeError, TypeError):
            sender = ''
            content = str(msg)
        return (sender, content)

    def _find_new_messages(self, msgs):
        """对比指纹列表，找出新增的消息"""
        current_fps = [self._get_fingerprint(m) for m in msgs]

        if not self.last_fingerprints:
            # 首次调用，全部标记为已读
            self.last_fingerprints = current_fps
            return []

        # 找到 last_fingerprints 的最后一条在 current 中的位置
        # 从后往前搜索，找到匹配点
        last_fp = self.last_fingerprints[-1] if self.last_fingerprints else None

        if last_fp:
            # 从后往前找最后一个匹配位置
            match_idx = -1
            for i in range(len(current_fps) - 1, -1, -1):
                if current_fps[i] == last_fp:
                    match_idx = i
                    break

            if match_idx >= 0 and match_idx < len(msgs) - 1:
                # 有新消息
                new_msgs = msgs[match_idx + 1:]
                self.last_fingerprints = current_fps
                return new_msgs

        # 如果完全没匹配（可能窗口刷新了），检查长度变化
        if len(current_fps) > len(self.last_fingerprints):
            new_msgs = msgs[len(self.last_fingerprints):]
            self.last_fingerprints = current_fps
            return new_msgs

        # 没有新消息
        self.last_fingerprints = current_fps
        return []

    def _on_message(self, msg):
        """处理单条新消息"""
        try:
            sender = getattr(msg, 'sender', None) or ''
            content = getattr(msg, 'content', None) or ''
            msg_type = getattr(msg, 'type', '')
        except (AttributeError, TypeError):
            sender = ''
            content = str(msg)
            msg_type = ''

        if not content or not content.strip():
            return

        # 跳过系统消息（时间戳等）
        if sender == 'system':
            return

        # 判断是用户还是对方
        role = "用户" if sender == "self" or sender == self.my_name or sender == "我" else "对方"
        print(f"  [{role}] {content[:50]}")
        self.aggregator.add(role, content)

        # 每条对方新消息额外发送 wechat_message 到 WebSocket，触发实时教练建议
        if role == "对方" and self.ws:
            try:
                self.ws.send(json.dumps({
                    "type": "wechat_message",
                    "target": self.target_name,
                    "sender": role,
                    "content": content,
                    "time": datetime.now().strftime("%H:%M")
                }))
            except Exception:
                pass

    def start(self):
        """启动监听"""
        print(f"\n{'='*50}")
        print(f"  心dance - 微信聊天监听模式 (wxauto)")
        print(f"  监听对象: {self.target_name}")
        print(f"  消息聚合窗口: {MESSAGE_WINDOW}秒")
        print(f"  最少消息数: {MIN_MESSAGES}条")
        print(f"{'='*50}\n")

        # 连接 WebSocket（可选，用于推送到前端）
        try:
            self.ws = websocket.WebSocket()
            self.ws.connect(WS_URL)
            print("  ✅ WebSocket 已连接到前端")
        except Exception as e:
            print(f"  ⚠️ WebSocket 连接失败（前端可能未启动）: {e}")
            self.ws = None

        # 启动 wxauto 监听
        try:
            from wxauto import WeChat
            wx = WeChat()
            print(f"  ✅ 已连接到微信 (昵称: {wx.nickname})")

            wx.ChatWith(self.target_name)
            print(f"  ✅ 已切换到 [{self.target_name}] 的聊天窗口")

            # 等待消息加载
            time.sleep(2)

            # 获取当前已有消息（不分析，记录指纹）
            try:
                existing = wx.GetAllMessage()
                if existing:
                    self.last_fingerprints = [self._get_fingerprint(m) for m in existing]
                    print(f"  📋 跳过已有的 {len(existing)} 条历史消息")
                else:
                    self.last_fingerprints = []
                    print(f"  📋 当前没有历史消息")
            except Exception as e:
                self.last_fingerprints = []
                print(f"  ⚠️ 获取历史消息失败: {e}")

            print(f"\n  👂 开始监听... (按 Ctrl+C 停止)\n")

            # 使用 AddListenChat + GetNewMessage 方式监听（更高效）
            try:
                wx.AddListenChat(self.target_name)
                print(f"  ✅ 已注册监听: {self.target_name}")
                use_listen = True
            except Exception:
                use_listen = False
                print(f"  ⚠️ AddListenChat 不可用，使用轮询模式")

            while True:
                try:
                    if use_listen:
                        # 使用监听模式获取新消息
                        new_msgs = wx.GetNextNewMessage()
                        if new_msgs:
                            for chat_name, msg_list in new_msgs.items():
                                for msg in msg_list:
                                    self._on_message(msg)
                    else:
                        # 回退到轮询模式 — 用指纹对比检测新消息
                        msgs = wx.GetAllMessage()
                        if msgs:
                            new_msgs = self._find_new_messages(msgs)
                            for msg in new_msgs:
                                self._on_message(msg)
                except Exception as e:
                    print(f"  [警告] 获取消息异常: {e}")
                time.sleep(2)

        except ImportError:
            print("  ❌ wxauto 未安装，请运行: pip install wxauto")
        except Exception as e:
            print(f"  ❌ 微信连接失败: {e}")
            print("  请确保:")
            print("    1. PC 版微信 3.9.x 已登录")
            print("    2. 微信窗口未最小化到托盘")
            print(f"    3. 联系人 [{self.target_name}] 存在")


def main():
    print("\n  💕 心动助手 - 微信自动监听模式")
    print("  " + "="*40)

    # 支持从 stdin pipe 读取参数（后端 spawn 模式）和交互式输入
    if sys.stdin.isatty():
        # 交互式终端
        target = input("\n  请输入要监听的联系人昵称: ").strip()
        if not target:
            print("  ❌ 昵称不能为空")
            return
        my_name = input("  请输入你的微信昵称 (直接回车默认'我'): ").strip() or "我"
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

    monitor = WeChatMonitor(target_name=target, my_name=my_name)

    try:
        monitor.start()
    except KeyboardInterrupt:
        print("\n\n  👋 监听已停止")


if __name__ == "__main__":
    main()
