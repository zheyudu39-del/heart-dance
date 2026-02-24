# -*- coding: utf-8 -*-
"""
微信自动监听器 - 基于截图 + 本地OCR + DeepSeek AI
自动截取微信聊天窗口，使用 RapidOCR 本地识别文字，DeepSeek 解析聊天内容

使用方法:
1. 打开 PC 版微信，进入要监听的聊天窗口
2. 确保心动助手后端已启动
3. 运行: python wechat-auto-monitor.py
"""

import sys
import os
import io
import time
import json
import hashlib
import threading
import requests
import websocket
from datetime import datetime
from PIL import ImageGrab, Image
import win32gui
import win32con

# 修复编码
if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# ============ 配置 ============
API_URL = "http://localhost:3000/api/analyze"
WS_URL = "ws://localhost:3000/ws/clipboard"
SCREENSHOT_INTERVAL = 6       # 截图间隔（秒）
DEEPSEEK_API_KEY = ""
DEEPSEEK_BASE_URL = "https://api.deepseek.com/v1"
# ==============================


def load_env():
    """从 .env 文件加载配置"""
    global DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
    if os.path.exists(env_path):
        with open(env_path, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, val = line.split('=', 1)
                    key = key.strip()
                    val = val.strip().strip('"').strip("'")
                    if key == 'DEEPSEEK_API_KEY':
                        DEEPSEEK_API_KEY = val
    # 环境变量优先
    DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY", DEEPSEEK_API_KEY)



def find_wechat_window():
    """查找微信聊天窗口"""
    results = []

    def enum_callback(hwnd, _):
        if not win32gui.IsWindowVisible(hwnd):
            return
        title = win32gui.GetWindowText(hwnd)
        cls = win32gui.GetClassName(hwnd)
        # 新版微信4.x (Weixin.exe) 使用 Qt 框架
        if cls == "Qt51514QWindowToolSaveBits" and title:
            results.append((hwnd, title, 'qt'))
        # 旧版微信3.x
        elif cls == "WeChatMainWndForPC" and title:
            results.append((hwnd, title, 'old'))
        # 聊天窗口（独立窗口）
        elif "ChatWnd" in cls and title:
            results.append((hwnd, title, 'chat'))

    win32gui.EnumWindows(enum_callback, None)

    # 优先返回聊天窗口
    for hwnd, title, wtype in results:
        if wtype == 'chat':
            return hwnd, title
    for hwnd, title, wtype in results:
        if wtype in ('qt', 'old'):
            return hwnd, title
    return None, None


def capture_chat_area(hwnd):
    """截取微信聊天区域（去掉侧边栏，只截聊天消息部分）"""
    try:
        rect = win32gui.GetWindowRect(hwnd)
        x1, y1, x2, y2 = rect
        width = x2 - x1
        height = y2 - y1

        if width < 200 or height < 200:
            return None, "窗口太小"

        # 微信聊天窗口布局：左侧是联系人列表（约300px），右侧是聊天区域
        # 聊天区域内：上方是标题栏，下方是输入框
        # 我们只截取聊天消息区域（大约右侧60%，中间70%高度）
        chat_x1 = x1 + int(width * 0.28)  # 跳过左侧联系人列表
        chat_y1 = y1 + int(height * 0.08)  # 跳过顶部标题栏
        chat_x2 = x2 - 10                  # 右边留一点边距
        chat_y2 = y2 - int(height * 0.18)  # 跳过底部输入框

        img = ImageGrab.grab(bbox=(chat_x1, chat_y1, chat_x2, chat_y2))
        return img, None
    except Exception as e:
        return None, str(e)


def image_hash(img):
    """计算图片哈希，用于检测变化"""
    small = img.resize((64, 64)).convert('L')
    pixels = list(small.getdata())
    avg = sum(pixels) / len(pixels)
    bits = ''.join('1' if p > avg else '0' for p in pixels)
    return hashlib.md5(bits.encode()).hexdigest()



def ocr_extract_text(img):
    """使用 RapidOCR 本地识别图片中的文字"""
    try:
        from rapidocr_onnxruntime import RapidOCR
        ocr = RapidOCR()
        result, _ = ocr(img)
        if not result:
            return []
        # result 格式: [[box, text, confidence], ...]
        # box 是四个角的坐标，我们需要按 y 坐标排序（从上到下）
        lines = []
        for item in result:
            box = item[0]   # [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
            text = item[1]
            conf = item[2]
            # 取 box 的中心 y 坐标
            center_y = (box[0][1] + box[2][1]) / 2
            center_x = (box[0][0] + box[2][0]) / 2
            lines.append({
                'text': text,
                'x': center_x,
                'y': center_y,
                'confidence': conf
            })
        # 按 y 坐标排序
        lines.sort(key=lambda l: l['y'])
        return lines
    except Exception as e:
        print(f"  [OCR错误] {e}")
        return []


def parse_chat_with_ai(ocr_lines, target_name="", img_width=0):
    """使用 DeepSeek AI 将 OCR 文字解析为结构化聊天记录"""
    if not DEEPSEEK_API_KEY:
        return None, "DEEPSEEK_API_KEY 未配置"

    if not ocr_lines:
        return None, "没有识别到文字"

    # 构建 OCR 文本，包含位置信息帮助 AI 判断左右
    mid_x = img_width / 2 if img_width > 0 else 500
    text_with_pos = []
    for line in ocr_lines:
        side = "左" if line['x'] < mid_x else "右"
        text_with_pos.append(f"[{side}侧 y={int(line['y'])}] {line['text']}")

    ocr_text = "\n".join(text_with_pos)

    prompt = f"""你是一个微信聊天记录解析器。下面是从微信聊天截图中 OCR 识别出的文字，每行标注了位置（左侧/右侧）和 y 坐标。

请将这些文字解析为聊天消息列表。规则：
- 左侧的消息是"对方"发的（聊天对象）
- 右侧的消息是"用户"发的（我自己）
- 相邻的同侧文字如果 y 坐标接近，可能属于同一条消息，请合并
- 忽略时间戳、系统提示等非聊天内容
- 按从上到下的顺序排列

OCR 识别结果：
{ocr_text}

请只返回 JSON，格式如下：
{{"messages": [{{"sender": "对方", "content": "消息内容"}}, {{"sender": "用户", "content": "消息内容"}}]}}

如果没有有效的聊天消息，返回 {{"messages": []}}"""

    try:
        resp = requests.post(
            f"{DEEPSEEK_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
                "Content-Type": "application/json"
            },
            json={
                "model": "deepseek-chat",
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 2000,
                "temperature": 0.1,
                "response_format": {"type": "json_object"}
            },
            timeout=30
        )

        if resp.status_code != 200:
            return None, f"DeepSeek API 错误: {resp.status_code} {resp.text[:200]}"

        data = resp.json()
        content = data["choices"][0]["message"]["content"].strip()

        # 清理可能的 markdown 标记
        if content.startswith("```"):
            content = content.split("\n", 1)[1] if "\n" in content else content[3:]
        if content.endswith("```"):
            content = content[:-3]
        content = content.strip()
        if content.startswith("json"):
            content = content[4:].strip()

        result = json.loads(content)
        return result, None

    except json.JSONDecodeError as e:
        return None, f"JSON 解析失败: {e}"
    except Exception as e:
        return None, f"请求失败: {e}"



class AutoMonitor:
    """微信自动监听器"""

    def __init__(self, target_name=""):
        self.target_name = target_name
        self.ws = None
        self.last_hash = None
        self.last_messages_keys = set()
        self.running = False
        self.total_analyzed = 0
        self.consecutive_same = 0  # 连续无变化计数

    def _connect_ws(self):
        """连接 WebSocket"""
        try:
            self.ws = websocket.WebSocket()
            self.ws.connect(WS_URL)
            print("  ✅ WebSocket 已连接到前端")
        except Exception as e:
            print(f"  ⚠️ WebSocket 连接失败: {e}")
            self.ws = None

    def _analyze(self, chat_text):
        """发送聊天记录到后端分析"""
        try:
            resp = requests.post(API_URL, json={"text": chat_text}, timeout=60)
            if resp.status_code == 200:
                data = resp.json()
                report = data.get("report", {})
                pct = report.get("favorabilityPercentage", 0)
                level = report.get("level", "UNKNOWN")

                level_map = {
                    "VERY_COLD": "❄️ 非常冷淡",
                    "NORMAL_FRIEND": "🤝 普通朋友",
                    "SLIGHT_INTEREST": "💛 有点好感",
                    "OBVIOUS_LIKE": "💕 明显喜欢",
                    "DEEP_AMBIGUITY": "🔥 深度暧昧",
                }
                level_text = level_map.get(level, level)

                print(f"\n  {'🎯'*10}")
                print(f"  好感度: {pct}% {level_text}")
                print(f"  {'🎯'*10}\n")

                self.total_analyzed += 1

                # 推送到前端
                if self.ws:
                    try:
                        self.ws.send(json.dumps({
                            "type": "wechat_result",
                            "target": self.target_name,
                            "report": report
                        }))
                    except:
                        pass
            else:
                print(f"  [错误] 分析失败: {resp.status_code}")
        except Exception as e:
            print(f"  [错误] 分析异常: {e}")

    def _find_new_messages(self, messages):
        """找出新增的消息"""
        current_keys = set()
        new_msgs = []
        for m in messages:
            key = f"{m.get('sender','')}:{m.get('content','')}"
            current_keys.add(key)
            if key not in self.last_messages_keys:
                new_msgs.append(m)
        self.last_messages_keys = current_keys
        return new_msgs

    def start(self):
        """启动监听"""
        print(f"\n{'='*50}")
        print(f"  心dance - 微信自动监听模式")
        print(f"  📸 截图 + 🔍 本地OCR + 🤖 DeepSeek AI解析")
        print(f"  截图间隔: {SCREENSHOT_INTERVAL}秒")
        print(f"{'='*50}\n")

        # 检查 API Key
        if not DEEPSEEK_API_KEY:
            print("  ❌ DEEPSEEK_API_KEY 未配置")
            print("  请在 .env 文件中添加: DEEPSEEK_API_KEY=your_key")
            return

        # 初始化 OCR
        print("  ⏳ 正在加载 OCR 引擎...")
        try:
            from rapidocr_onnxruntime import RapidOCR
            self._ocr = RapidOCR()
            print("  ✅ RapidOCR 引擎已加载")
        except ImportError:
            print("  ❌ RapidOCR 未安装，请运行: pip install rapidocr-onnxruntime")
            return

        # 查找微信窗口
        hwnd, title = find_wechat_window()
        if not hwnd:
            print("  ❌ 未找到微信窗口，请先打开微信")
            return

        print(f"  ✅ 找到微信窗口: {title}")

        if self.target_name:
            print(f"  🎯 监听对象: {self.target_name}")

        # 连接 WebSocket
        self._connect_ws()

        print(f"\n  👂 开始自动监听... (按 Ctrl+C 停止)\n")
        print(f"  💡 请确保微信聊天窗口保持打开状态\n")

        self.running = True

        while self.running:
            try:
                # 查找窗口
                hwnd, title = find_wechat_window()
                if not hwnd:
                    print("  ⚠️ 微信窗口未找到，等待...")
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                # 截取聊天区域
                img, err = capture_chat_area(hwnd)
                if err:
                    print(f"  ⚠️ 截图失败: {err}")
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                # 检查图片是否有变化
                current_hash = image_hash(img)
                if current_hash == self.last_hash:
                    self.consecutive_same += 1
                    # 连续无变化时逐渐增加间隔
                    wait = min(SCREENSHOT_INTERVAL * (1 + self.consecutive_same // 5), 30)
                    time.sleep(wait)
                    continue

                self.last_hash = current_hash
                self.consecutive_same = 0
                print(f"  📸 [{datetime.now().strftime('%H:%M:%S')}] 检测到画面变化，正在识别...")

                # OCR 识别
                ocr_lines = ocr_extract_text(img)
                if not ocr_lines:
                    print(f"  ⚠️ OCR 未识别到文字")
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                print(f"  🔍 OCR 识别到 {len(ocr_lines)} 段文字")

                # AI 解析为聊天记录
                img_width = img.size[0]
                result, err = parse_chat_with_ai(ocr_lines, self.target_name, img_width)
                if err:
                    print(f"  ⚠️ AI 解析失败: {err}")
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                messages = result.get("messages", [])
                if not messages:
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                # 找出新消息
                new_msgs = self._find_new_messages(messages)

                if not new_msgs:
                    time.sleep(SCREENSHOT_INTERVAL)
                    continue

                print(f"  💬 发现 {len(new_msgs)} 条新消息:")
                for m in new_msgs:
                    sender = m.get("sender", "?")
                    content = m.get("content", "")
                    print(f"    [{sender}] {content[:60]}")

                    # 推送对方消息到 WebSocket（触发教练建议）
                    if sender == "对方" and self.ws:
                        try:
                            self.ws.send(json.dumps({
                                "type": "wechat_message",
                                "target": self.target_name,
                                "sender": sender,
                                "content": content,
                                "time": datetime.now().strftime("%H:%M")
                            }))
                        except:
                            pass

                # 用全部可见消息分析
                chat_text = "\n".join(
                    f"[{m.get('sender','?')}] {m.get('content','')}"
                    for m in messages
                )

                print(f"  📊 发送 {len(messages)} 条消息进行分析...")
                self._analyze(chat_text)

            except KeyboardInterrupt:
                break
            except Exception as e:
                print(f"  [错误] {e}")

            time.sleep(SCREENSHOT_INTERVAL)

        print(f"\n  👋 监听已停止，共分析 {self.total_analyzed} 次")



def main():
    print("\n  💕 心动助手 - 微信自动监听模式")
    print("  " + "="*40)
    print("  📸 截图 + 🔍 本地OCR + 🤖 DeepSeek AI")
    print("  无需手动操作，全自动识别聊天内容")
    print()

    load_env()

    # 支持 stdin 和交互式
    target = ""
    if sys.stdin.isatty():
        target = input("  请输入监听对象昵称（直接回车自动检测）: ").strip()
    else:
        try:
            target = sys.stdin.readline().strip()
        except:
            pass

    monitor = AutoMonitor(target_name=target)

    try:
        monitor.start()
    except KeyboardInterrupt:
        print("\n\n  👋 监听已停止")


if __name__ == "__main__":
    main()
