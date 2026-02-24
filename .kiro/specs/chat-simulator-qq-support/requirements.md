# 需求文档

## 简介

为现有的聊天情感分析全栈应用（心动助手）新增两大功能模块：

1. **聊天模拟器** — 用户输入一个场景描述（如"第一次约她吃饭后"），AI 模拟对方可能的回复，帮助用户提前练习聊天。可选关联某个联系人，AI 参考该联系人的历史好感度和聊天风格生成更真实的模拟回复。用户可在模拟对话中持续练习。
2. **QQ 多平台支持** — 在现有微信 wxauto 监听基础上，新增 QQ 的自动监听功能。使用 Windows UI Automation 技术监听 QQ 聊天记录，分析好感度，结果通过 WebSocket 推送到前端。前端新增 QQ 监听模式 tab。

## 术语表

- **Simulator（模拟器）**：聊天模拟器后端服务，负责调用 DeepSeek AI 生成模拟对话回复
- **SimulatorPage（模拟器页面）**：聊天模拟器前端页面，提供场景输入、联系人关联、模拟对话界面
- **SimulatorSession（模拟会话）**：一次完整的模拟对话上下文，包含场景描述、关联联系人、对话历史
- **QQMonitorScript（QQ 监听脚本）**：Python 脚本，使用 UI Automation 技术读取 QQ 聊天记录并推送到后端
- **QQMonitorComponent（QQ 监听组件）**：前端 QQ 监听模式的 React 组件
- **ClipboardMonitor（剪贴板监听器）**：现有后端 WebSocket 服务，负责剪贴板轮询、微信消息中继和教练引擎集成
- **CoachEngine（教练引擎）**：现有 AI 教练服务，根据聊天上下文生成回复建议
- **ContactService（联系人服务）**：现有联系人管理服务，提供联系人 CRUD 和按名称查找/创建功能
- **DeepSeekService（DeepSeek 服务）**：现有 AI 分析服务，调用 DeepSeek API 进行好感度分析
- **AnalyzePage（分析页面）**：现有前端分析页面，包含微信监听、剪贴板、手动粘贴三种模式

## 需求

### 需求 1：聊天模拟器 — 场景输入与会话创建

**用户故事：** 作为用户，我想输入一个聊天场景描述来创建模拟对话，以便提前练习如何回复对方。

#### 验收标准

1. WHEN 用户在 SimulatorPage 输入场景描述并提交, THE Simulator SHALL 创建一个新的 SimulatorSession 并生成对方的第一条模拟回复
2. THE SimulatorPage SHALL 提供一个文本输入框用于输入场景描述，场景描述长度限制为 1 到 500 个字符
3. IF 场景描述为空或超过 500 个字符, THEN THE SimulatorPage SHALL 显示相应的输入验证错误提示，阻止提交
4. WHEN SimulatorSession 创建成功, THE SimulatorPage SHALL 以聊天气泡形式展示模拟对方的回复
5. THE Simulator SHALL 在生成模拟回复时使用 DeepSeek API，system prompt 中包含场景描述作为对话背景

### 需求 2：聊天模拟器 — 联系人关联

**用户故事：** 作为用户，我想在创建模拟对话时选择关联一个已有联系人，以便 AI 参考该联系人的历史好感度和聊天风格生成更真实的模拟回复。

#### 验收标准

1. THE SimulatorPage SHALL 提供一个可选的联系人下拉选择器，列出所有已有联系人
2. WHEN 用户选择关联联系人后提交场景, THE Simulator SHALL 从 ContactService 获取该联系人的最新好感度和历史分析数据
3. WHEN 关联了联系人, THE Simulator SHALL 在 DeepSeek API 的 system prompt 中注入该联系人的好感度等级、五维度分数和聊天风格画像，使模拟回复风格贴近真实对方
4. WHEN 未关联联系人, THE Simulator SHALL 使用通用的模拟对话 prompt 生成回复，不注入任何联系人特定数据
5. THE SimulatorPage SHALL 在关联联系人时显示该联系人的当前好感度等级标签

### 需求 3：聊天模拟器 — 持续对话练习

**用户故事：** 作为用户，我想在模拟对话中持续发送消息并获得 AI 模拟回复，以便进行多轮对话练习。

#### 验收标准

1. WHEN 用户在 SimulatorSession 中发送一条消息, THE Simulator SHALL 将该消息追加到对话历史，并调用 DeepSeek API 生成对方的下一条模拟回复
2. THE Simulator SHALL 在每次 API 调用中携带完整的对话历史（最多最近 30 条消息）作为上下文
3. WHILE SimulatorSession 处于活跃状态, THE SimulatorPage SHALL 保持聊天界面可输入状态，允许用户持续发送消息
4. WHEN Simulator 正在生成回复, THE SimulatorPage SHALL 显示"对方正在输入..."的加载指示器，并禁用发送按钮
5. THE SimulatorPage SHALL 在每条模拟回复下方显示一条简短的策略提示，说明对方回复背后的心理动机
6. WHEN 用户点击"结束模拟"按钮, THE SimulatorPage SHALL 结束当前 SimulatorSession 并返回场景输入界面
7. WHEN 用户点击"重新开始"按钮, THE SimulatorPage SHALL 清空当前对话历史并保留场景描述和联系人关联，重新生成第一条模拟回复


### 需求 4：聊天模拟器 — 后端 API

**用户故事：** 作为前端开发者，我想通过 REST API 与聊天模拟器后端交互，以便前端页面能创建会话和发送消息。

#### 验收标准

1. THE Simulator SHALL 提供 POST /api/simulator/start 端点，接受 JSON 请求体 { scenario: string, contactId?: number }，返回 { sessionId: string, reply: string, hint: string }
2. THE Simulator SHALL 提供 POST /api/simulator/chat 端点，接受 JSON 请求体 { sessionId: string, message: string }，返回 { reply: string, hint: string }
3. IF 请求中的 sessionId 不存在或已过期, THEN THE Simulator SHALL 返回 HTTP 404 状态码和错误信息 { error: { type: "SessionNotFound", message: "模拟会话不存在或已过期" } }
4. IF 请求中的 scenario 为空, THEN THE Simulator SHALL 返回 HTTP 400 状态码和错误信息 { error: { type: "ValidationError", message: "场景描述不能为空" } }
5. THE Simulator SHALL 在内存中维护 SimulatorSession 数据，每个会话在 30 分钟无活动后自动过期清理
6. IF DeepSeek API 调用失败, THEN THE Simulator SHALL 返回 HTTP 502 状态码和错误信息 { error: { type: "AIServiceError", message: "AI 服务暂时不可用，请稍后重试" } }

### 需求 5：聊天模拟器 — 前端页面与导航

**用户故事：** 作为用户，我想通过导航栏访问聊天模拟器页面，以便方便地使用模拟对话功能。

#### 验收标准

1. THE SimulatorPage SHALL 作为新路由 /simulator 注册到 React Router 中
2. THE App SHALL 在导航栏中新增"🎭 模拟"导航链接，位于"联系人"之后
3. THE SimulatorPage SHALL 采用与现有页面一致的毛玻璃 UI 风格（glass-card 样式）和渐变色主题
4. THE SimulatorPage SHALL 包含两个视图状态：场景输入视图（初始状态）和对话练习视图（会话创建后）
5. WHEN SimulatorPage 处于对话练习视图, THE SimulatorPage SHALL 以气泡聊天界面展示对话，用户消息靠右显示紫色气泡，模拟对方消息靠左显示灰色气泡

### 需求 6：QQ 监听脚本

**用户故事：** 作为用户，我想使用 Python 脚本自动监听 QQ 聊天记录，以便像微信监听一样实时分析 QQ 对话的好感度。

#### 验收标准

1. THE QQMonitorScript SHALL 使用 Python uiautomation 库通过 Windows UI Automation 技术读取 QQ PC 版的聊天消息
2. WHEN QQMonitorScript 启动时, THE QQMonitorScript SHALL 提示用户输入要监听的 QQ 联系人昵称和用户自己的 QQ 昵称
3. THE QQMonitorScript SHALL 使用与 wechat-monitor.py 相同的消息聚合策略（MessageAggregator），在 60 秒窗口内收集至少 4 条消息后触发分析
4. WHEN 聚合的消息达到分析条件, THE QQMonitorScript SHALL 将格式化的聊天文本通过 POST /api/analyze 发送到后端进行好感度分析
5. THE QQMonitorScript SHALL 通过 WebSocket 连接到 ws://localhost:3000/ws/clipboard，将分析结果以 { type: "qq_result", target: string, report: object } 格式推送到前端
6. WHEN QQ 对方发送新消息, THE QQMonitorScript SHALL 通过 WebSocket 发送 { type: "qq_message", target: string, sender: string, content: string, time: string } 消息，触发教练引擎生成回复建议
7. THE QQMonitorScript SHALL 实现消息去重机制，避免重复处理相同消息
8. IF QQ 窗口不可访问或 uiautomation 连接失败, THEN THE QQMonitorScript SHALL 输出明确的错误提示，说明可能的原因和解决方法

### 需求 7：QQ 监听 — 后端 WebSocket 支持

**用户故事：** 作为后端开发者，我想让现有 WebSocket 服务支持 QQ 监听消息的中继和教练引擎集成，以便 QQ 监听结果能推送到前端。

#### 验收标准

1. WHEN ClipboardMonitor 收到 type 为 "qq_result" 的 WebSocket 消息, THE ClipboardMonitor SHALL 将该消息广播到所有已连接的浏览器客户端
2. WHEN ClipboardMonitor 收到 type 为 "qq_message" 的 WebSocket 消息, THE ClipboardMonitor SHALL 调用 CoachEngine 添加消息上下文，并在对方发送消息时触发生成回复建议
3. WHEN ClipboardMonitor 处理 "qq_message" 消息, THE ContactService SHALL 自动按联系人名称查找或创建联系人记录
4. THE ClipboardMonitor SHALL 对 QQ 消息使用与微信消息相同的教练引擎流程（addMessage → generateSuggestions → broadcast coach_suggestion）

### 需求 8：QQ 监听 — 前端组件

**用户故事：** 作为用户，我想在前端看到 QQ 监听模式的 tab，以便查看 QQ 聊天的实时分析结果和教练建议。

#### 验收标准

1. THE AnalyzePage SHALL 在模式切换栏中新增"🐧 QQ监听"选项，位于"微信监听"之后
2. WHEN 用户选择 QQ 监听模式, THE AnalyzePage SHALL 渲染 QQMonitorComponent
3. THE QQMonitorComponent SHALL 通过 WebSocket 连接到 ws://localhost:3000/ws/clipboard，监听 type 为 "qq_result" 的消息
4. WHEN 收到 qq_result 消息, THE QQMonitorComponent SHALL 显示监听对象名称和完整的好感度分析结果（使用现有 ResultDisplay 组件）
5. THE QQMonitorComponent SHALL 包含 CoachPanel 组件，显示 AI 教练的实时回复建议
6. THE QQMonitorComponent SHALL 显示 WebSocket 连接状态指示器（绿色圆点表示已连接，红色圆点表示未连接）
7. THE QQMonitorComponent SHALL 显示 QQ 监听的使用步骤说明，包括安装 uiautomation 库、运行 qq-monitor.py 脚本的命令
8. THE QQMonitorComponent SHALL 采用与 WeChatMonitor 组件一致的 UI 布局和毛玻璃风格，仅图标和标题文案不同
