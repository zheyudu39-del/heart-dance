# 技术设计文档：聊天模拟器 + QQ 监听支持

## 概述

本设计为心动助手新增两大功能模块：

1. **聊天模拟器**：用户输入场景描述，AI 模拟对方回复，支持多轮对话练习。可选关联联系人，AI 参考历史好感度和聊天风格生成更真实的模拟回复。后端通过 REST API 提供会话管理，前端新增独立的 `/simulator` 页面。

2. **QQ 多平台监听**：新增 Python 脚本 `qq-monitor.py`，使用 `uiautomation` 库通过 Windows UI Automation 读取 QQ PC 版聊天记录。复用现有 WebSocket 中继架构（ClipboardMonitor），新增 `qq_message` / `qq_result` 消息类型。前端在 AnalyzePage 新增 QQ 监听 tab。

关键设计决策：
1. 聊天模拟器会话存储在内存中（Map），30 分钟无活动自动过期，无需持久化
2. 模拟器使用独立的 system prompt，与现有好感度分析 prompt 分离
3. QQ 监听脚本复用 `wechat-monitor.py` 的 `MessageAggregator` 模式，仅替换消息获取层
4. QQ 消息通过现有 ClipboardMonitor WebSocket 通道中继，新增 `qq_message` / `qq_result` 类型处理
5. QQMonitorComponent 与 WeChatMonitor 组件结构一致，仅图标/文案/消息类型不同

## 架构

### 系统架构图

```mermaid
graph TB
    subgraph Frontend["前端 (client/)"]
        APP[App.tsx - Router + Nav]
        SIM_PAGE[SimulatorPage 模拟器页面]
        ANALYZE[AnalyzePage 分析页面]
        QQ_COMP[QQMonitorComponent]
        WX_COMP[WeChatMonitor]
        COACH[CoachPanel]
        CONTACT_SEL[ContactSelector]
        RESULT[ResultDisplay]
    end

    subgraph Backend["后端 (server/)"]
        EXPRESS[Express.js Server]
        SIM_ROUTE[POST /api/simulator/start\nPOST /api/simulator/chat]
        SIM_SERVICE[SimulatorService]
        CB_MONITOR[ClipboardMonitor\nWebSocket 中继]
        COACH_ENGINE[CoachEngine]
        CONTACT_SVC[ContactService]
        ANALYZE_SVC[AnalyzeService]
    end

    subgraph External["外部"]
        DEEPSEEK[DeepSeek API]
        QQ_SCRIPT[qq-monitor.py\nUI Automation]
        WX_SCRIPT[wechat-monitor.py\nwxauto]
    end

    APP --> SIM_PAGE
    APP --> ANALYZE
    SIM_PAGE --> CONTACT_SEL
    ANALYZE --> QQ_COMP
    ANALYZE --> WX_COMP
    QQ_COMP --> COACH
    QQ_COMP --> RESULT
    WX_COMP --> COACH

    SIM_PAGE -->|REST API| SIM_ROUTE
    SIM_ROUTE --> SIM_SERVICE
    SIM_SERVICE --> CONTACT_SVC
    SIM_SERVICE --> DEEPSEEK

    QQ_SCRIPT -->|WebSocket| CB_MONITOR
    WX_SCRIPT -->|WebSocket| CB_MONITOR
    CB_MONITOR -->|广播| QQ_COMP
    CB_MONITOR -->|广播| WX_COMP
    CB_MONITOR --> COACH_ENGINE
    CB_MONITOR --> CONTACT_SVC
    COACH_ENGINE --> DEEPSEEK
    ANALYZE_SVC --> DEEPSEEK
```

### 聊天模拟器请求流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant SP as SimulatorPage
    participant API as Express Server
    participant SS as SimulatorService
    participant CS as ContactService
    participant AI as DeepSeek API

    U->>SP: 输入场景描述 + 选择联系人(可选)
    SP->>API: POST /api/simulator/start { scenario, contactId? }
    API->>SS: startSession(scenario, contactId?)
    alt 关联联系人
        SS->>CS: getContactById(contactId)
        CS-->>SS: ContactDetail (好感度, 五维度, 风格)
        SS->>SS: 构建含联系人数据的 system prompt
    else 未关联
        SS->>SS: 使用通用 system prompt
    end
    SS->>AI: chat.completions.create(messages)
    AI-->>SS: 模拟回复 + 策略提示
    SS-->>API: { sessionId, reply, hint }
    API-->>SP: 200 JSON
    SP->>SP: 显示模拟回复气泡 + 策略提示

    loop 持续对话
        U->>SP: 输入消息
        SP->>API: POST /api/simulator/chat { sessionId, message }
        API->>SS: chat(sessionId, message)
        SS->>AI: chat.completions.create(完整对话历史)
        AI-->>SS: 模拟回复 + 策略提示
        SS-->>API: { reply, hint }
        API-->>SP: 200 JSON
        SP->>SP: 追加消息气泡
    end
```

### QQ 监听数据流

```mermaid
sequenceDiagram
    participant QQ as QQ PC 版
    participant Script as qq-monitor.py
    participant WS as ClipboardMonitor (WebSocket)
    participant Coach as CoachEngine
    participant Browser as QQMonitorComponent

    Script->>QQ: uiautomation 读取消息
    QQ-->>Script: 聊天消息列表

    Note over Script: MessageAggregator 聚合消息

    Script->>WS: { type: "qq_message", target, sender, content, time }
    WS->>Coach: addMessage(target, sender, content)
    Coach->>Coach: generateSuggestions(target)
    Coach-->>WS: suggestions
    WS->>Browser: { type: "coach_suggestion", target, suggestions }

    Note over Script: 聚合达到阈值后

    Script->>Script: POST /api/analyze (HTTP)
    Script->>WS: { type: "qq_result", target, report }
    WS->>Browser: { type: "qq_result", target, report }
    Browser->>Browser: ResultDisplay 渲染分析结果
```


## 组件与接口

### 1. SimulatorService（新增 — 后端服务）

文件：`server/services/simulator-service.ts`

```typescript
import OpenAI from 'openai';
import { ContactService } from './contact-service.js';

/** 模拟对话中的单条消息 */
export interface SimMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 模拟会话 */
export interface SimulatorSession {
  id: string;
  scenario: string;
  contactId?: number;
  messages: SimMessage[];
  systemPrompt: string;
  lastActiveAt: number;
}

/** 模拟回复结果 */
export interface SimReply {
  reply: string;
  hint: string;
}

export class SimulatorService {
  private sessions: Map<string, SimulatorSession> = new Map();
  private client: OpenAI;
  private contactService: ContactService;
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(contactService: ContactService, apiKey?: string);

  /** 创建新会话，生成第一条模拟回复 */
  async startSession(scenario: string, contactId?: number): Promise<{ sessionId: string } & SimReply>;

  /** 在已有会话中发送消息，获取模拟回复 */
  async chat(sessionId: string, message: string): Promise<SimReply>;

  /** 构建 system prompt（含联系人数据时注入好感度/五维度/风格） */
  private buildSystemPrompt(scenario: string, contactId?: number): string;

  /** 调用 DeepSeek API */
  private callAI(session: SimulatorSession): Promise<SimReply>;

  /** 清理过期会话（30 分钟无活动） */
  private cleanupExpiredSessions(): void;

  /** 销毁服务，清理定时器 */
  destroy(): void;
}
```

核心逻辑：
- `sessions` 使用 `Map<string, SimulatorSession>` 存储，sessionId 使用 `crypto.randomUUID()`
- `startSession` 构建 system prompt → 调用 DeepSeek → 返回第一条回复
- `chat` 追加用户消息到 `session.messages` → 调用 DeepSeek → 追加 AI 回复 → 返回
- 每次 API 调用携带最近 30 条消息（`messages.slice(-30)`）
- 每 5 分钟执行一次 `cleanupExpiredSessions`，清理 `lastActiveAt` 超过 30 分钟的会话
- DeepSeek API 返回 JSON 格式 `{ reply: string, hint: string }`

### 2. 模拟器路由（新增 — REST API）

文件：`server/routes/simulator.ts`

```typescript
import { Router } from 'express';
import { SimulatorService } from '../services/simulator-service.js';

export function createSimulatorRouter(simulatorService: SimulatorService): Router;
```

端点：
- `POST /api/simulator/start` — 请求体 `{ scenario: string, contactId?: number }`，返回 `{ sessionId, reply, hint }`
- `POST /api/simulator/chat` — 请求体 `{ sessionId: string, message: string }`，返回 `{ reply, hint }`

错误响应：
- 400 `{ error: { type: "ValidationError", message: "场景描述不能为空" } }` — scenario 为空
- 404 `{ error: { type: "SessionNotFound", message: "模拟会话不存在或已过期" } }` — sessionId 无效
- 502 `{ error: { type: "AIServiceError", message: "AI 服务暂时不可用，请稍后重试" } }` — DeepSeek 调用失败

### 3. ClipboardMonitor 扩展（修改 — WebSocket 中继）

文件：`server/services/clipboard-monitor.ts`（修改现有文件）

新增处理逻辑（在 `ws.on('message')` 中）：

```typescript
// 新增：中继 QQ 分析结果
if (msg.type === 'qq_result') {
  console.log('[QQ监听] 收到分析结果，转发到前端');
  this.broadcast(msg);
}

// 新增：处理 QQ 消息，触发教练引擎
if (msg.type === 'qq_message') {
  this.handleQQMessage(msg).catch((err) => {
    console.error('[教练引擎] 处理QQ消息失败:', err);
  });
}
```

新增方法 `handleQQMessage`：与现有 `handleWeChatMessage` 逻辑完全一致（自动创建联系人 → addMessage → generateSuggestions → broadcast）。可提取公共方法 `handleExternalMessage(msg, source)` 复用。

### 4. SimulatorPage（新增 — 前端页面）

文件：`client/src/pages/SimulatorPage.tsx`

两个视图状态：
- **场景输入视图**（初始）：场景描述文本框 + 联系人下拉选择器（可选）+ 开始按钮
- **对话练习视图**（会话创建后）：气泡聊天界面 + 消息输入框 + 结束/重新开始按钮

```typescript
interface SimulatorPageState {
  view: 'input' | 'chat';
  scenario: string;
  contactId?: number;
  sessionId?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string; hint?: string }>;
  isLoading: boolean;
  error?: string;
}
```

UI 规范：
- 用户消息：靠右紫色气泡（`bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white`）
- 模拟对方消息：靠左灰色气泡（`bg-white/10 text-white`）
- 每条模拟回复下方显示策略提示（`text-xs text-gray-400`，前缀 💡）
- 加载状态："对方正在输入..." + 禁用发送按钮
- 场景描述输入框：1-500 字符验证
- 毛玻璃风格 `glass-card`，与现有页面一致

### 5. QQMonitorComponent（新增 — 前端组件）

文件：`client/src/components/QQMonitor.tsx`

结构与 `WeChatMonitor.tsx` 一致，差异点：
- 图标：🐧（替代 💬）
- 标题："QQ 实时监听"（替代"微信实时监听"）
- 监听消息类型：`qq_result`（替代 `wechat_result`）
- 使用说明：安装 `uiautomation` + 运行 `python qq-monitor.py`

```typescript
// 与 WeChatMonitor 相同的 WebSocket 连接逻辑
// 仅过滤 msg.type === 'qq_result' 的消息
// 包含 CoachPanel 组件
// 包含 ResultDisplay 组件
// 包含连接状态指示器（绿/红圆点）
```

### 6. qq-monitor.py（新增 — Python 脚本）

文件：`qq-monitor.py`（项目根目录）

```python
class QQMonitor:
    """QQ 聊天监听器 — 使用 uiautomation 读取 QQ PC 版消息"""

    def __init__(self, target_name: str, my_name: str = "我"):
        self.target_name = target_name
        self.my_name = my_name
        self.aggregator = MessageAggregator(...)  # 复用 wechat-monitor.py 的聚合策略
        self.ws = None
        self.seen_messages = set()  # 消息去重

    def _find_qq_window(self) -> uiautomation.WindowControl:
        """查找 QQ 主窗口"""

    def _read_messages(self) -> list:
        """通过 UI Automation 读取当前聊天窗口的消息列表"""

    def _analyze(self, chat_text: str):
        """POST /api/analyze 发送分析 + WebSocket 推送 qq_result"""

    def _on_message(self, sender: str, content: str):
        """消息回调：去重 → 聚合 → WebSocket 推送 qq_message"""

    def start(self):
        """启动监听循环"""
```

关键实现：
- 使用 `uiautomation.WindowControl(Name="QQ")` 查找 QQ 窗口
- 通过 UI Automation 树遍历聊天消息列表控件
- 消息去重：`f"{sender}:{content}:{int(time.time() // 5)}"` 作为 key
- MessageAggregator 参数与 wechat-monitor.py 一致（60 秒窗口，最少 4 条）
- WebSocket 消息格式：`qq_message` 和 `qq_result`（替代 `wechat_message` 和 `wechat_result`）

### 7. 导航与路由变更

**App.tsx 修改**：
- 新增 NavLink `🎭 模拟` → `/simulator`，位于"联系人"之后
- 新增 Route `<Route path="/simulator" element={<SimulatorPage />} />`

**AnalyzePage.tsx 修改**：
- `Mode` 类型新增 `'qq'`
- `modes` 数组新增 `{ key: 'qq', icon: '🐧', label: 'QQ监听' }`，位于 `wechat` 之后
- 新增条件渲染 `{mode === 'qq' && <QQMonitor />}`

### 8. API Client 扩展

文件：`client/src/api/client.ts`（修改）

```typescript
/** 创建模拟会话 */
export async function startSimulation(scenario: string, contactId?: number): Promise<{
  sessionId: string;
  reply: string;
  hint: string;
}>;

/** 发送模拟消息 */
export async function sendSimulatorMessage(sessionId: string, message: string): Promise<{
  reply: string;
  hint: string;
}>;
```


## 数据模型

### SimulatorSession（内存数据结构）

```typescript
interface SimulatorSession {
  id: string;                    // crypto.randomUUID()
  scenario: string;              // 场景描述（1-500 字符）
  contactId?: number;            // 关联联系人 ID（可选）
  messages: SimMessage[];        // 对话历史
  systemPrompt: string;          // 构建好的 system prompt
  lastActiveAt: number;          // 最后活跃时间戳 (Date.now())
}

interface SimMessage {
  role: 'user' | 'assistant';   // user = 用户输入, assistant = AI 模拟回复
  content: string;
}
```

- 存储位置：`SimulatorService.sessions` Map（内存）
- 生命周期：创建 → 活跃对话 → 30 分钟无活动自动清理
- 最大消息数：每次 API 调用携带最近 30 条（`messages.slice(-30)`）

### 模拟器 System Prompt 结构

**通用模式**（未关联联系人）：
```
你是一个聊天模拟器，模拟一个正在和用户聊天的异性。

## 场景背景
{scenario}

## 要求
- 模拟对方的回复，语气自然，符合场景
- 回复要有情感层次，不要太机械
- 每次回复同时给出一条简短的策略提示，说明对方回复背后的心理动机

## 输出格式
严格返回 JSON：{ "reply": "模拟回复", "hint": "策略提示" }
```

**联系人关联模式**（注入联系人数据）：
```
你是一个聊天模拟器，模拟一个特定的人和用户聊天。

## 场景背景
{scenario}

## 对方画像
- 好感度等级：{level}（{percentage}%）
- 回复热情度：{enthusiasm}/10
- 主动程度：{initiative}/10
- 关心程度：{caring}/10
- 暧昧亲密度：{intimacy}/10
- 情绪积极度：{positivity}/10
- 聊天风格画像：{portrait}

## 要求
- 根据以上画像模拟对方的回复风格
- 好感度低的对方回复应更冷淡简短，好感度高的应更热情主动
- 每次回复同时给出一条简短的策略提示

## 输出格式
严格返回 JSON：{ "reply": "模拟回复", "hint": "策略提示" }
```

### WebSocket 消息格式

**QQ 监听新增消息类型**：

| 类型 | 方向 | 格式 | 说明 |
|------|------|------|------|
| `qq_message` | Script → Server | `{ type: "qq_message", target: string, sender: string, content: string, time: string }` | QQ 对方新消息，触发教练引擎 |
| `qq_result` | Script → Server → Browser | `{ type: "qq_result", target: string, report: AnalysisReport }` | QQ 聊天分析结果 |

现有消息类型保持不变：`wechat_message`、`wechat_result`、`coach_suggestion`、`coach_error`、`status`、`detecting`、`result`、`error`。

### REST API 数据格式

**POST /api/simulator/start**

请求：
```json
{
  "scenario": "第一次约她吃饭后，回到家想继续聊天",
  "contactId": 3
}
```

成功响应 (200)：
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "reply": "今天吃的那个菜好好吃哦，下次还想去~",
  "hint": "对方主动提到下次，说明对这次约会体验正面，有继续发展的意愿"
}
```

**POST /api/simulator/chat**

请求：
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "message": "是啊，那家店环境也不错，下次我们试试他们的甜品"
}
```

成功响应 (200)：
```json
{
  "reply": "好呀好呀！我超爱吃甜品的，你怎么知道的哈哈",
  "hint": "对方用重复语气词和笑声表达兴奋，对你的提议非常积极"
}
```


## 正确性属性

*正确性属性是一种在系统所有有效执行中都应成立的特征或行为——本质上是关于系统应该做什么的形式化陈述。属性是人类可读规范与机器可验证正确性保证之间的桥梁。*

### Property 1: 场景描述输入验证

*For any* 字符串 s，当 s 的长度在 1 到 500 之间（含）时，场景验证应接受该输入；当 s 为空字符串、纯空白字符串或长度超过 500 时，场景验证应拒绝该输入。

**Validates: Requirements 1.2, 1.3**

### Property 2: System Prompt 包含场景描述

*For any* 非空场景描述字符串 scenario，调用 buildSystemPrompt(scenario) 生成的 system prompt 应包含该 scenario 文本。

**Validates: Requirements 1.5**

### Property 3: 联系人数据注入正确性

*For any* 场景描述和联系人数据（包含好感度等级、五维度分数、聊天风格画像），当提供 contactId 时，生成的 system prompt 应包含该联系人的好感度等级、所有五个维度分数和风格画像；当未提供 contactId 时，system prompt 不应包含任何联系人特定数据。

**Validates: Requirements 2.3, 2.4**

### Property 4: 创建会话返回完整响应

*For any* 有效的场景描述（1-500 字符），调用 startSession 应返回一个包含非空 sessionId（UUID 格式）、非空 reply 和非空 hint 的响应对象。

**Validates: Requirements 1.1, 4.1**

### Property 5: 对话消息正确追加

*For any* 已存在的 SimulatorSession 和任意用户消息字符串，调用 chat() 后，session 的 messages 数组应增加恰好 2 条记录（1 条 role='user' + 1 条 role='assistant'），且用户消息的 content 应与输入一致。

**Validates: Requirements 3.1**

### Property 6: 对话历史上限为 30 条

*For any* SimulatorSession，无论 messages 数组中有多少条消息，传递给 DeepSeek API 的消息列表长度应不超过 30 条。

**Validates: Requirements 3.2**

### Property 7: 重新开始保留场景和联系人

*For any* SimulatorSession，执行"重新开始"操作后，session 的 scenario 和 contactId 应保持不变，但 messages 数组应被清空（仅包含新生成的第一条 AI 回复）。

**Validates: Requirements 3.7**

### Property 8: 会话过期自动清理

*For any* SimulatorSession，当其 lastActiveAt 时间戳距当前时间超过 30 分钟时，执行 cleanupExpiredSessions 后该会话应从 sessions Map 中被移除；当 lastActiveAt 在 30 分钟以内时，会话应保留。

**Validates: Requirements 4.5**

### Property 9: 消息聚合阈值触发

*For any* 消息序列，当在 60 秒窗口内累积的消息数量达到或超过 4 条时，MessageAggregator 应触发 flush 回调；当消息数量不足 4 条时，不应触发。

**Validates: Requirements 6.3**

### Property 10: 消息去重

*For any* 消息（sender + content 相同），在同一个 5 秒时间窗口内重复发送时，QQMonitor 应仅处理第一条，后续重复消息应被忽略。

**Validates: Requirements 6.7**

### Property 11: QQ 分析结果广播

*For any* 类型为 qq_result 的 WebSocket 消息，ClipboardMonitor 收到后应将其广播到所有已连接的浏览器客户端，消息内容不变。

**Validates: Requirements 7.1**

### Property 12: QQ 消息教练引擎流程一致性

*For any* 类型为 qq_message 的消息（包含 target、sender、content），ClipboardMonitor 应执行与 wechat_message 相同的处理流程：自动查找或创建联系人 → 添加消息到 CoachEngine 上下文 → 当 sender 为"对方"时生成回复建议并广播 coach_suggestion。

**Validates: Requirements 7.2, 7.3, 7.4**

### Property 13: QQ 监听组件消息过滤

*For any* WebSocket 消息，QQMonitorComponent 应仅响应 type 为 qq_result 的消息来更新分析结果状态，忽略 wechat_result 和其他类型的消息。

**Validates: Requirements 8.3**

## 错误处理

### 后端错误处理

| 场景 | HTTP 状态码 | 错误类型 | 错误消息 |
|------|------------|----------|----------|
| scenario 为空或纯空白 | 400 | ValidationError | 场景描述不能为空 |
| scenario 超过 500 字符 | 400 | ValidationError | 场景描述不能超过500个字符 |
| sessionId 不存在或已过期 | 404 | SessionNotFound | 模拟会话不存在或已过期 |
| message 为空 | 400 | ValidationError | 消息内容不能为空 |
| DeepSeek API 调用失败 | 502 | AIServiceError | AI 服务暂时不可用，请稍后重试 |
| DeepSeek 返回无法解析的 JSON | 502 | AIServiceError | AI 服务暂时不可用，请稍后重试 |
| contactId 对应的联系人不存在 | 静默忽略 | — | 使用通用 prompt（不注入联系人数据） |

### 前端错误处理

- SimulatorPage：API 调用失败时在聊天界面显示错误提示卡片（红色边框），不中断会话
- QQMonitorComponent：WebSocket 断开时显示红色连接状态指示器，3 秒后自动重连
- 场景输入验证：实时显示字符计数和验证错误（红色文字）

### Python 脚本错误处理

- `uiautomation` 未安装：输出 `pip install uiautomation` 安装命令
- QQ 窗口未找到：输出"请确保 QQ PC 版已登录且窗口未最小化"
- WebSocket 连接失败：输出警告但继续运行（分析结果仅在终端显示）
- API 请求失败：输出错误信息，继续监听不中断

## 测试策略

### 属性测试（Property-Based Testing）

使用 `fast-check` 库进行属性测试，每个属性测试至少运行 100 次迭代。

每个测试必须用注释标注对应的设计属性：
```typescript
// Feature: chat-simulator-qq-support, Property 1: 场景描述输入验证
```

属性测试覆盖范围：
- **Property 1-4**：SimulatorService 的输入验证、prompt 构建、会话创建
- **Property 5-8**：SimulatorService 的对话管理、历史上限、重启、过期清理
- **Property 9-10**：MessageAggregator 聚合阈值和去重逻辑（可在 Python 中用 hypothesis 测试，或在 TypeScript 中测试等效逻辑）
- **Property 11-12**：ClipboardMonitor 的 QQ 消息广播和教练引擎流程
- **Property 13**：QQMonitorComponent 的消息过滤逻辑

### 单元测试

单元测试聚焦于具体示例和边界情况：

- **SimulatorService**：
  - 空 scenario 返回错误
  - 超长 scenario（501 字符）返回错误
  - 不存在的 sessionId 返回 404
  - DeepSeek API 超时/失败返回 502
  - 会话过期后访问返回 404

- **模拟器路由**：
  - POST /api/simulator/start 正常流程
  - POST /api/simulator/chat 正常流程
  - 各种错误状态码验证

- **ClipboardMonitor QQ 扩展**：
  - qq_result 消息正确广播
  - qq_message 触发教练引擎
  - qq_message 自动创建联系人

- **前端组件**：
  - SimulatorPage 视图状态切换
  - QQMonitor 连接状态显示
  - 场景输入验证反馈

### 测试文件组织

```
server/services/__tests__/simulator-service.test.ts    # SimulatorService 单元 + 属性测试
server/routes/__tests__/simulator.test.ts              # 路由集成测试
server/services/__tests__/clipboard-monitor-qq.test.ts # QQ 消息处理测试
client/src/components/__tests__/QQMonitor.test.tsx      # QQ 监听组件测试
client/src/pages/__tests__/SimulatorPage.test.tsx       # 模拟器页面测试
```
