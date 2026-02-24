# 实现计划：聊天模拟器 + QQ 多平台监听支持

## 概述

基于现有 Express + sql.js + React + Vitest 技术栈，分两条主线实现：(1) 聊天模拟器后端服务 + REST API + 前端页面；(2) QQ 监听 Python 脚本 + WebSocket 扩展 + 前端组件。按"后端服务 → API 路由 → 前端集成 → QQ 监听"的顺序逐步构建，确保每步都有可用依赖。所有代码使用 TypeScript（Python 脚本除外），测试使用 Vitest + fast-check。

## 任务

- [-] 1. 实现 SimulatorService 核心服务
  - [x] 1.1 创建 `server/services/simulator-service.ts`，实现 SimulatorService 类
    - 定义 SimMessage、SimulatorSession、SimReply 接口
    - 实现 `sessions: Map<string, SimulatorSession>` 内存存储
    - 实现 `startSession(scenario, contactId?)` — 验证 scenario（1-500 字符）→ 构建 system prompt → 调用 DeepSeek → 返回 { sessionId, reply, hint }
    - 实现 `chat(sessionId, message)` — 验证 sessionId 存在 → 追加用户消息 → 调用 DeepSeek（携带最近 30 条消息）→ 追加 AI 回复 → 返回 { reply, hint }
    - 实现 `buildSystemPrompt(scenario, contactId?)` — 无联系人时使用通用 prompt；有联系人时从 ContactService 获取数据注入好感度等级、五维度分数、风格画像
    - 实现 `callAI(session)` — 调用 DeepSeek API，解析 JSON 响应 { reply, hint }，失败时抛出错误
    - 实现 `cleanupExpiredSessions()` — 清理 lastActiveAt 超过 30 分钟的会话，每 5 分钟执行一次
    - 实现 `destroy()` — 清理定时器
    - sessionId 使用 `crypto.randomUUID()` 生成
    - contactId 对应联系人不存在时静默使用通用 prompt
    - _需求: 1.1, 1.5, 2.2, 2.3, 2.4, 3.1, 3.2, 4.1, 4.4, 4.5, 4.6_

  - [ ]* 1.2 编写 SimulatorService 属性测试 — 场景描述输入验证
    - **Property 1: 场景描述输入验证**
    - 对任意字符串 s，长度 1-500 时验证通过；空字符串、纯空白、超过 500 字符时验证拒绝
    - **验证: 需求 1.2, 1.3**

  - [ ]* 1.3 编写 SimulatorService 属性测试 — System Prompt 包含场景描述
    - **Property 2: System Prompt 包含场景描述**
    - 对任意非空场景描述，buildSystemPrompt 生成的 prompt 应包含该文本
    - **验证: 需求 1.5**

  - [ ]* 1.4 编写 SimulatorService 属性测试 — 联系人数据注入正确性
    - **Property 3: 联系人数据注入正确性**
    - 提供 contactId 时 prompt 包含好感度等级、五维度分数、风格画像；未提供时不包含联系人数据
    - **验证: 需求 2.3, 2.4**

  - [ ]* 1.5 编写 SimulatorService 属性测试 — 创建会话返回完整响应
    - **Property 4: 创建会话返回完整响应**
    - 对任意有效场景描述，startSession 返回非空 sessionId（UUID 格式）、非空 reply、非空 hint
    - **验证: 需求 1.1, 4.1**

  - [ ]* 1.6 编写 SimulatorService 属性测试 — 对话消息正确追加
    - **Property 5: 对话消息正确追加**
    - 调用 chat() 后 messages 数组增加恰好 2 条（user + assistant），用户消息 content 与输入一致
    - **验证: 需求 3.1**

  - [ ]* 1.7 编写 SimulatorService 属性测试 — 对话历史上限
    - **Property 6: 对话历史上限为 30 条**
    - 无论 messages 数组多长，传递给 DeepSeek API 的消息列表不超过 30 条
    - **验证: 需求 3.2**

  - [ ]* 1.8 编写 SimulatorService 属性测试 — 重新开始保留场景和联系人
    - **Property 7: 重新开始保留场景和联系人**
    - 重新开始后 scenario 和 contactId 不变，messages 被清空（仅含新 AI 回复）
    - **验证: 需求 3.7**

  - [ ]* 1.9 编写 SimulatorService 属性测试 — 会话过期自动清理
    - **Property 8: 会话过期自动清理**
    - lastActiveAt 超过 30 分钟的会话被清理；30 分钟内的保留
    - **验证: 需求 4.5**

- [x] 2. 实现模拟器 REST API 路由
  - [x] 2.1 创建 `server/routes/simulator.ts`，实现 createSimulatorRouter
    - POST `/api/simulator/start` — 接受 { scenario, contactId? }，调用 simulatorService.startSession，返回 { sessionId, reply, hint }
    - POST `/api/simulator/chat` — 接受 { sessionId, message }，调用 simulatorService.chat，返回 { reply, hint }
    - 错误处理：scenario 为空返回 400 ValidationError；sessionId 不存在返回 404 SessionNotFound；DeepSeek 失败返回 502 AIServiceError；message 为空返回 400 ValidationError
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.6_

  - [x] 2.2 修改 `server/index.ts`，注册模拟器服务和路由
    - 导入 SimulatorService 和 createSimulatorRouter
    - 在 createApp 中实例化 SimulatorService（传入 contactService）
    - 注册路由 `app.use('/api/simulator', createSimulatorRouter(simulatorService))`
    - _需求: 4.1, 4.2_

- [x] 3. 检查点 - 模拟器后端验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 4. 实现模拟器前端页面
  - [x] 4.1 扩展 `client/src/api/client.ts`，新增模拟器 API 函数
    - `startSimulation(scenario, contactId?)` — POST /api/simulator/start
    - `sendSimulatorMessage(sessionId, message)` — POST /api/simulator/chat
    - _需求: 4.1, 4.2_

  - [x] 4.2 创建 `client/src/pages/SimulatorPage.tsx`，实现聊天模拟器页面
    - 两个视图状态：场景输入视图（初始）和对话练习视图（会话创建后）
    - 场景输入视图：场景描述文本框（1-500 字符验证 + 实时字符计数）+ 联系人下拉选择器（可选，复用 ContactSelector）+ 开始模拟按钮
    - 对话练习视图：气泡聊天界面（用户消息靠右紫色气泡，模拟对方消息靠左灰色气泡）+ 消息输入框 + 发送按钮
    - 每条模拟回复下方显示策略提示（💡 前缀，text-xs text-gray-400）
    - 加载状态："对方正在输入..." + 禁用发送按钮
    - "结束模拟"按钮 — 结束会话返回场景输入视图
    - "重新开始"按钮 — 清空对话保留场景和联系人，重新生成第一条回复
    - 关联联系人时显示好感度等级标签
    - API 调用失败时显示错误提示卡片（红色边框）
    - 毛玻璃 glass-card 风格，渐变色主题，与现有页面一致
    - _需求: 1.1, 1.2, 1.3, 1.4, 2.1, 2.5, 3.3, 3.4, 3.5, 3.6, 3.7, 5.3, 5.4, 5.5_

  - [x] 4.3 修改 `client/src/App.tsx`，新增模拟器路由和导航
    - 导入 SimulatorPage
    - 导航栏新增"🎭 模拟"链接，位于"👥 联系人"之后
    - 新增 Route `<Route path="/simulator" element={<SimulatorPage />} />`
    - _需求: 5.1, 5.2_

- [x] 5. 检查点 - 模拟器全栈验证
  - 确保所有测试通过，如有问题请向用户确认。

- [-] 6. 扩展 ClipboardMonitor 支持 QQ 消息
  - [x] 6.1 修改 `server/services/clipboard-monitor.ts`，新增 QQ 消息处理
    - 在 `ws.on('message')` 中新增 `qq_result` 类型处理：直接广播到所有浏览器客户端
    - 在 `ws.on('message')` 中新增 `qq_message` 类型处理：调用 handleQQMessage
    - 实现 `handleQQMessage(msg)` — 与 handleWeChatMessage 逻辑一致：自动查找/创建联系人 → addMessage → 对方消息时 generateSuggestions → broadcast coach_suggestion
    - 可提取公共方法 `handleExternalMessage(msg, source)` 复用微信和 QQ 的处理逻辑
    - _需求: 7.1, 7.2, 7.3, 7.4_

  - [ ]* 6.2 编写 ClipboardMonitor QQ 消息处理属性测试 — QQ 分析结果广播
    - **Property 11: QQ 分析结果广播**
    - 对任意 qq_result 消息，ClipboardMonitor 收到后广播到所有已连接客户端，消息内容不变
    - **验证: 需求 7.1**

  - [ ]* 6.3 编写 ClipboardMonitor QQ 消息处理属性测试 — 教练引擎流程一致性
    - **Property 12: QQ 消息教练引擎流程一致性**
    - 对任意 qq_message 消息，执行与 wechat_message 相同的流程：查找/创建联系人 → addMessage → 对方消息时 generateSuggestions → broadcast coach_suggestion
    - **验证: 需求 7.2, 7.3, 7.4**

- [-] 7. 实现 QQ 监听前端组件
  - [x] 7.1 创建 `client/src/components/QQMonitor.tsx`，实现 QQ 监听组件
    - 结构与 WeChatMonitor.tsx 一致
    - 图标 🐧，标题"QQ 实时监听"
    - WebSocket 连接到 ws://localhost:3000/ws/clipboard
    - 仅监听 type 为 `qq_result` 的消息更新分析结果（忽略 wechat_result 等）
    - 包含 ResultDisplay 组件展示好感度分析结果
    - 包含 CoachPanel 组件展示 AI 教练建议
    - 连接状态指示器（绿色圆点已连接，红色圆点未连接）
    - 使用说明：安装 `pip install uiautomation` + 运行 `python qq-monitor.py` + 输入联系人昵称
    - 毛玻璃 glass-card 风格，与 WeChatMonitor 一致
    - _需求: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

  - [ ]* 7.2 编写 QQMonitor 组件属性测试 — 消息过滤
    - **Property 13: QQ 监听组件消息过滤**
    - 对任意 WebSocket 消息，QQMonitorComponent 仅响应 type 为 qq_result 的消息更新状态，忽略其他类型
    - **验证: 需求 8.3**

  - [x] 7.3 修改 `client/src/pages/AnalyzePage.tsx`，新增 QQ 监听 tab
    - Mode 类型新增 `'qq'`
    - modes 数组新增 `{ key: 'qq', icon: '🐧', label: 'QQ监听' }`，位于 `wechat` 之后
    - 新增条件渲染 `{mode === 'qq' && <QQMonitor />}`
    - 导入 QQMonitor 组件
    - _需求: 8.1, 8.2_

- [x] 8. 检查点 - QQ 监听前后端验证
  - 确保所有测试通过，如有问题请向用户确认。

- [-] 9. 创建 QQ 监听 Python 脚本
  - [x] 9.1 创建 `qq-monitor.py`，实现 QQ 聊天监听脚本
    - 实现 QQMonitor 类
    - 使用 `uiautomation` 库通过 Windows UI Automation 读取 QQ PC 版聊天消息
    - 启动时提示用户输入要监听的 QQ 联系人昵称和用户自己的 QQ 昵称
    - 复用 wechat-monitor.py 的 MessageAggregator 模式（60 秒窗口，最少 4 条消息触发分析）
    - 消息去重机制：`f"{sender}:{content}:{int(time.time() // 5)}"` 作为 key，使用 seen_messages set
    - 聚合达到阈值后通过 POST /api/analyze 发送分析
    - 通过 WebSocket 发送 `{ type: "qq_message", target, sender, content, time }` 触发教练引擎
    - 通过 WebSocket 发送 `{ type: "qq_result", target, report }` 推送分析结果到前端
    - 错误处理：uiautomation 未安装提示安装命令；QQ 窗口不可访问提示原因和解决方法；WebSocket 连接失败继续运行；API 请求失败继续监听
    - _需求: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_

  - [ ]* 9.2 编写消息聚合阈值属性测试
    - **Property 9: 消息聚合阈值触发**
    - 60 秒窗口内累积 ≥4 条消息时触发 flush；不足 4 条时不触发
    - **验证: 需求 6.3**

  - [ ]* 9.3 编写消息去重属性测试
    - **Property 10: 消息去重**
    - 同一 5 秒窗口内相同 sender + content 的消息仅处理第一条
    - **验证: 需求 6.7**

- [x] 10. 最终检查点 - 全功能验证
  - 确保所有测试通过，如有问题请向用户确认。

## 备注

- 标记 `*` 的子任务为可选测试任务，可跳过以加速 MVP 开发
- 每个任务引用了具体的需求编号，确保可追溯性
- 属性测试验证设计文档中定义的 13 条正确性属性（Property 1-13）
- 检查点确保增量验证，避免问题累积
- 实现顺序：模拟器后端 → 模拟器 API → 模拟器前端 → QQ 后端扩展 → QQ 前端组件 → QQ Python 脚本
- 聊天模拟器会话存储在内存中，无需数据库迁移
- QQ 监听复用现有 WebSocket 架构，仅新增消息类型处理