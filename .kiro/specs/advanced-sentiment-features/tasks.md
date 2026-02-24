# 实现计划：高级情感分析功能

## 概述

基于现有 Express + sql.js + React + Chart.js 技术栈，按"数据库层 → 后端服务 → REST API → 前端页面"的顺序逐步实现四大功能。每个步骤在前一步基础上递增构建，确保无孤立代码。所有代码使用 TypeScript，测试使用 Vitest + fast-check + supertest。

## 任务

- [x] 1. 数据库层扩展与联系人 Repository
  - [x] 1.1 修改 `server/db/database.ts`，在 `initDatabase` 中新增 `contacts` 表和 `analysis_records.contact_id` 列
    - 创建 `contacts` 表（id, name, note, created_at）
    - 为 `analysis_records` 表添加 `contact_id` 列（ALTER TABLE，try-catch 处理列已存在的情况）
    - 创建 `idx_records_contact_id` 索引
    - _需求: 2.2, 2.10_

  - [x] 1.2 创建 `server/db/contact-repository.ts`，实现 ContactRepository 类
    - 遵循现有 `HistoryRepository` 模式，接收 `DatabaseConnection`
    - 实现 `create(name, note?): number`
    - 实现 `findAll(): ContactSummary[]`（含最新好感度和最近分析时间的聚合查询）
    - 实现 `findById(id): ContactDetail | undefined`（含关联的历史记录列表）
    - 实现 `deleteById(id): boolean`（删除联系人，关联记录 contact_id 置 null）
    - 实现 `findByName(name): Contact | undefined`
    - 实现 `linkRecord(recordId, contactId): void`
    - _需求: 2.2, 2.3, 2.6, 2.7, 2.8, 2.10_

  - [ ]* 1.3 编写 ContactRepository 属性测试
    - **Property 3: 联系人创建与检索往返** — 创建联系人后通过 id 检索应返回相同的名称和备注
    - **验证: 需求 2.2**

  - [ ]* 1.4 编写 ContactRepository 属性测试（续）
    - **Property 4: 联系人名称唯一性** — 相同名称创建第二个联系人应失败
    - **验证: 需求 2.3**

  - [ ]* 1.5 编写 ContactRepository 属性测试（续）
    - **Property 5: 分析记录联系人关联** — 关联记录到联系人后可在详情中查到；未指定联系人的记录 contact_id 为 null
    - **验证: 需求 2.4, 2.5**

  - [ ]* 1.6 编写 ContactRepository 属性测试（续）
    - **Property 6: 删除联系人保留分析记录** — 删除联系人后记录仍存在且 contact_id 为 null
    - **验证: 需求 2.7**

  - [ ]* 1.7 编写 ContactRepository 属性测试（续）
    - **Property 7: 联系人摘要显示最新数据** — 列表中 latestPercentage 和 latestAnalysisAt 等于最近一条记录的值
    - **验证: 需求 2.8**

- [x] 2. 检查点 - 数据库层验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 3. 联系人后端服务与 REST API
  - [x] 3.1 创建 `server/services/contact-service.ts`，实现 ContactService
    - 封装 ContactRepository 调用
    - `createContact(name, note?)` — 校验名称非空、名称唯一后创建
    - `getOrCreateByName(name)` — 按名称查找，不存在则创建（微信监听自动匹配用）
    - `getAllContacts()` / `getContactById(id)` / `deleteContact(id)`
    - _需求: 2.2, 2.3, 2.7, 2.9_

  - [ ]* 3.2 编写 ContactService 属性测试
    - **Property 8: 按名称获取或创建联系人的幂等性** — 连续两次调用 getOrCreateByName 返回相同 id，数据库中只有一条记录
    - **验证: 需求 2.9**

  - [x] 3.3 创建 `server/routes/contacts.ts`，实现联系人 REST API 路由
    - GET `/api/contacts` — 联系人列表
    - POST `/api/contacts` — 创建联系人（含 409 重名、400 空名称错误处理）
    - GET `/api/contacts/:id` — 联系人详情含历史记录
    - DELETE `/api/contacts/:id` — 删除联系人（404 不存在处理）
    - 在 `server/index.ts` 中注册路由
    - _需求: 2.1, 2.10_

  - [ ]* 3.4 编写联系人 REST API 集成测试
    - 使用 supertest 测试四个端点的正常和错误场景
    - _需求: 2.10_

- [x] 4. 分析服务扩展（联系人关联 + 风格分析）
  - [x] 4.1 创建 `src/style-analyzer.ts`，实现本地风格分析引擎
    - 接收解析后的消息列表，统计 StyleMetrics（双方消息数量、平均长度、话题发起比例、表情频率）
    - 生成 50-100 字的关系画像 portrait
    - 单方消息时设置 `singleSideOnly = true`，portrait 包含提示文案
    - _需求: 4.1, 4.2, 4.4, 4.6, 4.7_

  - [ ]* 4.2 编写 StyleAnalyzer 属性测试
    - **Property 10: 风格指标完整性与有效范围** — 所有比例值在 0-1 范围内，消息数量和长度非负，双方话题发起比例之和等于 1
    - **验证: 需求 4.1, 4.2**

  - [ ]* 4.3 编写 StyleAnalyzer 属性测试（续）
    - **Property 11: 关系画像长度约束** — portrait 字符串长度在 50-100 个字符之间
    - **验证: 需求 4.4**

  - [x] 4.4 扩展 `src/types.ts`，新增 StyleMetrics、StyleAnalysis 接口；扩展 AnalysisReport 新增可选 `styleAnalysis` 字段
    - _需求: 4.1, 4.5_

  - [x] 4.5 修改 `server/services/deepseek-service.ts`，在 DeepSeek prompt 的 JSON 输出中新增 `styleAnalysis` 字段要求
    - DeepSeek 返回的风格分析覆盖本地引擎结果
    - _需求: 4.7_

  - [x] 4.6 修改分析服务（`server/services/analyze-service.ts` 或 `server/routes/analyze.ts`），集成风格分析和联系人关联
    - `analyze(text, contactId?)` — 新增可选 contactId 参数
    - 分析流程中调用 StyleAnalyzer
    - 分析完成后若提供 contactId，自动关联记录到联系人
    - POST `/api/analyze` 请求体新增可选 `contactId` 字段
    - _需求: 2.4, 2.5, 4.1, 4.5_

  - [ ]* 4.7 编写风格分析持久化属性测试
    - **Property 12: 风格分析持久化往返** — 包含 styleAnalysis 的 AnalysisReport 存储后再检索，所有字段一致
    - **验证: 需求 4.5**

- [x] 5. 检查点 - 后端服务验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 6. 实时聊天教练后端
  - [x] 6.1 创建 `server/services/coach-engine.ts`，实现 CoachEngine
    - 维护每个监听目标的最近消息上下文（最多 20 条，内存中的 Map）
    - `addMessage(target, sender, content)` — 添加消息到上下文
    - `generateSuggestions(target)` — 调用 DeepSeek API 生成 2-3 条回复建议
    - 使用独立的 prompt，专注于回复建议而非完整分析
    - 超时 10 秒 / API 失败时返回错误
    - _需求: 3.1, 3.2, 3.3, 3.5, 3.6, 3.7_

  - [ ]* 6.2 编写 CoachEngine 属性测试
    - **Property 9: 教练建议结构完整性** — 建议数量 2-3 条，每条 reply 和 strategy 非空（mock DeepSeek API）
    - **验证: 需求 3.2, 3.3**

  - [x] 6.3 扩展 WebSocket 服务（`server/index.ts` 中的 WebSocket 处理），集成 CoachEngine
    - 处理 `wechat_message` 类型消息：调用 CoachEngine 添加消息并生成建议
    - 向前端推送 `coach_suggestion` 或 `coach_error` 消息
    - 自动匹配/创建联系人（调用 ContactService.getOrCreateByName）
    - _需求: 3.1, 3.5, 3.6, 2.9_

  - [x] 6.4 修改 `wechat-monitor.py`，在消息回调中额外发送 `wechat_message` 到 WebSocket
    - 保持现有聚合分析逻辑不变
    - 每条对方新消息发送 `{type: 'wechat_message', target, sender, content, time}`
    - _需求: 3.1, 3.5_

- [x] 7. 检查点 - 教练引擎验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 8. 前端类型定义与联系人页面
  - [x] 8.1 扩展前端类型定义（`client/src/types/` 或相关文件），新增 Contact、ContactSummary、ContactDetail、TrendDataPoint、StyleMetrics、StyleAnalysis、CoachSuggestion 接口
    - _需求: 2.2, 4.1, 3.2_

  - [x] 8.2 创建 `client/src/pages/ContactListPage.tsx`，实现联系人列表页
    - 调用 GET `/api/contacts` 获取列表
    - 显示每个联系人的名称、最新好感度百分比、最近分析时间
    - "新建联系人"按钮，弹出输入框（名称必填、备注选填），调用 POST `/api/contacts`
    - 重名错误提示
    - 毛玻璃卡片风格，与现有 UI 一致
    - _需求: 2.1, 2.2, 2.3, 2.8_

  - [x] 8.3 创建 `client/src/components/ContactSelector.tsx`，实现联系人下拉选择器
    - 嵌入 AnalyzePage，在手动分析和剪贴板模式下可选择联系人
    - 选项：已有联系人列表 + "未分类"选项
    - 选中联系人后分析请求携带 contactId
    - _需求: 2.4, 2.5_

  - [x] 8.4 修改 `client/src/pages/AnalyzePage.tsx`，集成 ContactSelector
    - 分析提交时将 contactId 传给后端
    - _需求: 2.4, 2.5_

- [x] 9. 好感度趋势图与联系人详情页
  - [x] 9.1 创建 `client/src/components/TrendChart.tsx`，实现趋势折线图组件
    - 使用 react-chartjs-2 的 Line 组件
    - Props: `data: TrendDataPoint[]`
    - X 轴日期格式，Y 轴 0-100 百分比
    - Tooltip 显示具体百分比、等级、时间
    - 数据不足 2 条时显示提示文案"分析记录不足，至少需要 2 次分析才能生成趋势图"
    - 毛玻璃卡片 + 紫色渐变线条样式
    - _需求: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [ ]* 9.2 编写趋势数据属性测试
    - **Property 1: 趋势数据时间有序性** — 数据点按 createdAt 升序排列，favorabilityPercentage 在 0-100 范围内
    - **验证: 需求 1.1**

  - [ ]* 9.3 编写趋势数据属性测试（续）
    - **Property 2: 新记录出现在趋势数据中** — 创建新记录关联联系人后，趋势数据包含该记录
    - **验证: 需求 1.6**

  - [x] 9.4 创建 `client/src/pages/ContactDetailPage.tsx`，实现联系人详情页
    - 路由 `/contacts/:id`
    - 调用 GET `/api/contacts/:id` 获取详情
    - 展示 TrendChart 组件和该联系人的历史分析记录列表
    - 删除联系人按钮，调用 DELETE `/api/contacts/:id`
    - _需求: 1.1, 2.6, 2.7_

  - [x] 9.5 修改 `client/src/App.tsx`，新增路由和导航
    - 导航栏新增"联系人"入口
    - 添加 `/contacts` 和 `/contacts/:id` 路由
    - _需求: 2.1_

- [x] 10. 聊天风格分析前端展示
  - [x] 10.1 创建 `client/src/components/StyleComparisonChart.tsx`，实现风格对比图表
    - 使用 Chart.js 水平柱状图展示双方风格指标对比
    - 单方消息时显示提示文案"缺少对方消息，无法生成完整风格对比"
    - _需求: 4.2, 4.3, 4.6_

  - [x] 10.2 修改 `client/src/components/ResultDisplay.tsx`，集成风格分析板块
    - 在态度分析之后展示 StyleComparisonChart 和关系画像 portrait
    - 通过 `report.styleAnalysis?.metrics` 安全访问，兼容旧数据
    - _需求: 4.1, 4.4_

  - [x] 10.3 修改 `client/src/pages/HistoryDetailPage.tsx`，在历史记录详情中展示风格分析
    - _需求: 4.5_

- [x] 11. 实时聊天教练前端
  - [x] 11.1 创建 `client/src/components/CoachPanel.tsx`，实现教练建议面板
    - 监听 WebSocket `coach_suggestion` 消息，以醒目卡片展示 2-3 条建议
    - 每条建议显示回复文本和策略说明
    - "复制"按钮使用 `navigator.clipboard.writeText()`
    - 收到 `coach_error` 时显示错误提示
    - _需求: 3.2, 3.3, 3.4, 3.6, 3.8_

  - [x] 11.2 修改 `client/src/components/WeChatMonitor.tsx`，集成 CoachPanel
    - 在微信监听页面中嵌入 CoachPanel 组件
    - _需求: 3.4_

- [x] 12. 最终检查点 - 全功能验证
  - 确保所有测试通过，如有问题请向用户确认。

## 备注

- 标记 `*` 的子任务为可选测试任务，可跳过以加速 MVP 开发
- 每个任务引用了具体的需求编号，确保可追溯性
- 属性测试验证设计文档中定义的 12 条正确性属性（Property 1-12）
- 检查点确保增量验证，避免问题累积
- 实现顺序：数据库层 → 后端服务/API → 前端页面，确保每步都有可用的依赖
