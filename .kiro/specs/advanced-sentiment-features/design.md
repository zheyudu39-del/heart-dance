# 技术设计文档：高级情感分析功能

## 概述

本设计为心动助手新增四大高级功能：好感度趋势图、多对象管理（联系人）、实时聊天教练、聊天风格分析。设计基于现有的 Express + sql.js + React + Chart.js 技术栈，遵循已有的代码模式（Repository 模式、Service 层、WebSocket 通信）进行扩展。

核心设计决策：
- 数据库层面新增 `contacts` 表，`analysis_records` 表新增 `contact_id` 外键（可空，向后兼容）
- 聊天教练复用现有 WebSocket 通道（`/ws/clipboard`），新增 `coach_suggestion` 消息类型
- 风格分析作为 `AnalysisReport` 的可选字段扩展，同时支持 DeepSeek AI 和本地规则引擎
- 趋势图使用已有的 Chart.js (react-chartjs-2) 渲染折线图

## 架构

### 整体架构图

```mermaid
graph TB
    subgraph Frontend["前端 React"]
        Nav[导航栏 - 新增联系人入口]
        ContactList[联系人列表页]
        ContactDetail[联系人详情页]
        TrendChart[趋势图组件 Chart.js]
        CoachPanel[教练建议面板]
        StyleChart[风格对比图表]
        AnalyzePage[分析页 - 联系人选择器]
    end

    subgraph Backend["后端 Express"]
        ContactRoutes["/api/contacts REST API"]
        ContactService[ContactService]
        ContactRepo[ContactRepository]
        CoachEngine[CoachEngine]
        StyleAnalyzer[StyleAnalyzer]
        AnalyzeService[AnalyzeService - 扩展]
        WS[WebSocket /ws/clipboard]
    end

    subgraph DB["sql.js SQLite"]
        ContactsTable[contacts 表]
        RecordsTable[analysis_records 表 + contact_id]
    end

    subgraph External["外部"]
        DeepSeek[DeepSeek AI API]
        WeChatPy[wechat-monitor.py]
    end

    ContactList --> ContactRoutes
    ContactDetail --> ContactRoutes
    ContactDetail --> TrendChart
    AnalyzePage --> ContactRoutes
    CoachPanel --> WS
    
    ContactRoutes --> ContactService
    ContactService --> ContactRepo
    ContactRepo --> ContactsTable
    ContactRepo --> RecordsTable
    
    CoachEngine --> DeepSeek
    CoachEngine --> WS
    StyleAnalyzer --> DeepSeek
    
    WeChatPy --> WS
    WS --> CoachEngine
    
    AnalyzeService --> StyleAnalyzer
```

### 数据流

```mermaid
sequenceDiagram
    participant Py as wechat-monitor.py
    participant WS as WebSocket Server
    participant Coach as CoachEngine
    participant AI as DeepSeek API
    participant FE as 前端

    Note over Py,FE: 实时聊天教练流程
    Py->>WS: wechat_message {sender, content, target}
    WS->>Coach: 新消息通知
    Coach->>AI: 生成回复建议 (独立prompt)
    AI-->>Coach: 2-3条回复建议
    Coach->>WS: coach_suggestion {suggestions}
    WS->>FE: 推送建议卡片
```

## 组件与接口

### 1. 联系人管理 (Contact Management)

#### 后端

**ContactRepository** (`server/db/contact-repository.ts`)
- 遵循现有 `HistoryRepository` 的模式，接收 `DatabaseConnection`
- `create(name: string, note?: string): number` — 创建联系人，返回 id
- `findAll(): ContactSummary[]` — 列表，含最新好感度和最近分析时间
- `findById(id: number): ContactDetail | undefined` — 详情含历史记录
- `deleteById(id: number): boolean` — 删除联系人，关联记录 contact_id 置 null
- `findByName(name: string): Contact | undefined` — 按名称查找（微信自动匹配用）
- `linkRecord(recordId: number, contactId: number): void` — 关联分析记录到联系人

**ContactService** (`server/services/contact-service.ts`)
- 封装业务逻辑：名称唯一性校验、删除时解除关联
- `createContact(name, note?)` — 校验名称唯一后创建
- `getOrCreateByName(name)` — 微信监听自动匹配/创建

**REST API** (`server/routes/contacts.ts`)

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/contacts` | 联系人列表（含最新好感度、最近分析时间） |
| POST | `/api/contacts` | 创建联系人 `{name, note?}` |
| GET | `/api/contacts/:id` | 联系人详情（含历史分析记录列表） |
| DELETE | `/api/contacts/:id` | 删除联系人（关联记录变为未分类） |

#### 前端

**ContactListPage** (`client/src/pages/ContactListPage.tsx`)
- 联系人列表页，显示名称、最新好感度百分比、最近分析时间
- "新建联系人"按钮，弹出输入框（名称必填、备注选填）

**ContactDetailPage** (`client/src/pages/ContactDetailPage.tsx`)
- 联系人专属页面，包含 TrendChart 和该联系人的历史分析记录列表
- 路由: `/contacts/:id`

**ContactSelector** (`client/src/components/ContactSelector.tsx`)
- 下拉选择器组件，嵌入 AnalyzePage 的手动分析和剪贴板模式
- 选项：已有联系人列表 + "未分类"选项
- 选中联系人后，分析请求携带 `contactId`

### 2. 好感度趋势图 (Trend Chart)

**TrendChart** (`client/src/components/TrendChart.tsx`)
- 使用 `react-chartjs-2` 的 `Line` 组件
- Props: `data: TrendDataPoint[]`（`{date: string, percentage: number, level: string}`）
- X 轴：日期格式，Y 轴：0-100 百分比
- Tooltip：显示具体百分比、等级、时间
- 数据不足 2 条时显示提示文案
- 样式：毛玻璃卡片 + 紫色渐变线条，与现有 UI 一致

数据来源：`GET /api/contacts/:id` 返回的历史记录中提取 `{createdAt, favorabilityPercentage, level}`

### 3. 实时聊天教练 (Coach Engine)

**CoachEngine** (`server/services/coach-engine.ts`)
- 维护每个监听目标的最近消息上下文（最多 20 条）
- 当收到对方新消息时，调用 DeepSeek API 生成回复建议
- 使用独立的 prompt，专注于回复建议而非完整分析
- 超时/失败时推送错误提示

**WebSocket 消息协议扩展**：

```typescript
// Python → Server: 单条新消息（需修改 wechat-monitor.py）
{ type: 'wechat_message', target: string, sender: '用户' | '对方', content: string, time: string }

// Server → Frontend: 教练回复建议
{ type: 'coach_suggestion', target: string, suggestions: CoachSuggestion[] }

// Server → Frontend: 教练错误
{ type: 'coach_error', message: string }
```

```typescript
interface CoachSuggestion {
  reply: string;       // 建议的回复文本
  strategy: string;    // 策略说明
}
```

**wechat-monitor.py 修改**：
- 在现有的消息回调中，除了聚合分析外，每条对方新消息额外发送 `wechat_message` 到 WebSocket
- 保持现有聚合分析逻辑不变

**CoachPanel** (`client/src/components/CoachPanel.tsx`)
- 嵌入 WeChatMonitor 组件内
- 收到 `coach_suggestion` 时以醒目卡片展示
- 每条建议带"复制"按钮，使用 `navigator.clipboard.writeText()`

### 4. 聊天风格分析 (Style Analyzer)

**StyleAnalyzer** (`server/services/style-analyzer.ts`)
- 本地规则引擎实现：从解析后的消息列表中统计风格指标
- 指标：双方消息数量、平均消息长度、话题发起比例、表情符号使用频率
- 生成自然语言"关系画像"总结（50-100 字）

**DeepSeek 集成**：
- 在现有 DeepSeek prompt 的 JSON 输出中新增 `styleAnalysis` 字段
- DeepSeek 返回的风格分析覆盖本地引擎结果（更准确）

**本地风格分析逻辑** (`src/style-analyzer.ts`)：
```typescript
interface StyleMetrics {
  userMessageCount: number;
  targetMessageCount: number;
  userAvgLength: number;
  targetAvgLength: number;
  userInitiateRatio: number;   // 用户发起话题比例 0-1
  targetInitiateRatio: number; // 对方发起话题比例 0-1
  userEmojiFrequency: number;  // 用户表情使用频率 0-1
  targetEmojiFrequency: number;// 对方表情使用频率 0-1
}

interface StyleAnalysis {
  metrics: StyleMetrics;
  portrait: string;  // 关系画像总结 50-100字
  singleSideOnly?: boolean; // 仅单方消息时为 true
}
```

**前端展示**：
- `StyleComparisonChart` (`client/src/components/StyleComparisonChart.tsx`)
- 使用 Chart.js 水平柱状图展示双方对比
- 嵌入 `ResultDisplay` 组件，在态度分析之后展示
- 单方消息时显示提示文案

### 5. 分析服务扩展

**AnalyzeService 修改**：
- `analyze(text, contactId?)` — 新增可选 contactId 参数
- 分析完成后，若提供 contactId，自动关联记录
- 分析流程中集成 StyleAnalyzer

**POST /api/analyze 修改**：
- 请求体新增可选字段 `contactId?: number`
- 响应体的 `report` 中新增可选 `styleAnalysis` 字段

## 数据模型

### 数据库表变更

#### 新增 `contacts` 表

```sql
CREATE TABLE IF NOT EXISTS contacts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE,
  note       TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
```

#### 修改 `analysis_records` 表

```sql
-- 新增 contact_id 列（可空，向后兼容）
ALTER TABLE analysis_records ADD COLUMN contact_id INTEGER REFERENCES contacts(id);

-- 索引：按联系人查询历史记录
CREATE INDEX IF NOT EXISTS idx_records_contact_id ON analysis_records(contact_id);
```

### TypeScript 类型扩展

#### 后端新增类型

```typescript
// server/db/contact-repository.ts
interface Contact {
  id: number;
  name: string;
  note: string | null;
  createdAt: string;
}

interface ContactSummary {
  id: number;
  name: string;
  note: string | null;
  latestPercentage: number | null;  // 最新好感度
  latestAnalysisAt: string | null;  // 最近分析时间
}

interface ContactDetail extends Contact {
  records: TrendDataPoint[];
}

interface TrendDataPoint {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;
}
```

#### 前端类型扩展 (`client/src/types/index.ts`)

```typescript
// 联系人相关
interface Contact {
  id: number;
  name: string;
  note: string | null;
  createdAt: string;
}

interface ContactSummary {
  id: number;
  name: string;
  note: string | null;
  latestPercentage: number | null;
  latestAnalysisAt: string | null;
}

interface ContactDetail extends Contact {
  records: TrendDataPoint[];
}

interface TrendDataPoint {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;
}

// 风格分析
interface StyleMetrics {
  userMessageCount: number;
  targetMessageCount: number;
  userAvgLength: number;
  targetAvgLength: number;
  userInitiateRatio: number;
  targetInitiateRatio: number;
  userEmojiFrequency: number;
  targetEmojiFrequency: number;
}

interface StyleAnalysis {
  metrics: StyleMetrics;
  portrait: string;
  singleSideOnly?: boolean;
}

// 扩展 AnalysisReport
interface AnalysisReport {
  // ... 现有字段
  styleAnalysis?: StyleAnalysis;  // 新增可选字段
}

// 教练建议
interface CoachSuggestion {
  reply: string;
  strategy: string;
}
```

### AnalysisReport 扩展兼容性

`styleAnalysis` 作为可选字段添加到 `AnalysisReport`，存储在 `report_json` 中。历史记录中没有此字段的旧数据，前端通过 `report.styleAnalysis?.metrics` 安全访问，无需数据迁移。


## 正确性属性 (Correctness Properties)

*属性是一种在系统所有有效执行中都应成立的特征或行为——本质上是关于系统应该做什么的形式化陈述。属性是人类可读规范与机器可验证正确性保证之间的桥梁。*

### Property 1: 趋势数据时间有序性

*For any* 联系人及其关联的分析记录集合，趋势数据提取函数返回的数据点应按 `createdAt` 时间升序排列，且每个数据点的 `favorabilityPercentage` 值在 0-100 范围内。

**Validates: Requirements 1.1**

### Property 2: 新记录出现在趋势数据中

*For any* 联系人，创建一条新的分析记录并关联到该联系人后，查询该联系人的趋势数据应包含该新记录的好感度百分比和时间。

**Validates: Requirements 1.6**

### Property 3: 联系人创建与检索往返

*For any* 有效的联系人名称和可选备注，创建联系人后通过 id 检索应返回相同的名称和备注。

**Validates: Requirements 2.2**

### Property 4: 联系人名称唯一性

*For any* 联系人名称，创建第一个联系人应成功，使用相同名称创建第二个联系人应失败（抛出错误或返回错误状态）。

**Validates: Requirements 2.3**

### Property 5: 分析记录联系人关联

*For any* 已存在的联系人和新创建的分析记录，将记录关联到该联系人后，查询该联系人的详情应包含该记录；未指定联系人的分析记录的 `contact_id` 应为 null。

**Validates: Requirements 2.4, 2.5**

### Property 6: 删除联系人保留分析记录

*For any* 联系人及其关联的分析记录，删除该联系人后，联系人应不再存在，但其关联的分析记录仍应存在且 `contact_id` 为 null。

**Validates: Requirements 2.7**

### Property 7: 联系人摘要显示最新数据

*For any* 联系人及其多条分析记录，联系人列表中该联系人的 `latestPercentage` 应等于其最近一条记录的好感度百分比，`latestAnalysisAt` 应等于最近一条记录的时间。

**Validates: Requirements 2.8**

### Property 8: 按名称获取或创建联系人的幂等性

*For any* 联系人名称，连续两次调用 `getOrCreateByName` 应返回相同的联系人 id，且数据库中该名称的联系人只有一条记录。

**Validates: Requirements 2.9**

### Property 9: 教练建议结构完整性

*For any* 聊天上下文（1-20 条消息），CoachEngine 生成的建议数量应在 2-3 条之间，且每条建议的 `reply` 和 `strategy` 字段均为非空字符串。

**Validates: Requirements 3.2, 3.3**

### Property 10: 风格指标完整性与有效范围

*For any* 包含双方消息的聊天记录，StyleAnalyzer 应返回完整的 StyleMetrics（双方消息数量、平均长度、话题发起比例、表情频率），且所有比例值在 0-1 范围内，消息数量和长度为非负数，双方话题发起比例之和等于 1。

**Validates: Requirements 4.1, 4.2**

### Property 11: 关系画像长度约束

*For any* 有效的 StyleMetrics，生成的关系画像 `portrait` 字符串长度应在 50-100 个字符之间。

**Validates: Requirements 4.4**

### Property 12: 风格分析持久化往返

*For any* 包含 `styleAnalysis` 的 AnalysisReport，存储到数据库后再检索，`styleAnalysis` 的所有字段应与原始值一致。

**Validates: Requirements 4.5**

## 错误处理

### 后端错误处理

| 场景 | 处理方式 | HTTP 状态码 |
|------|----------|------------|
| 创建重名联系人 | 返回 `{error: {type: 'DuplicateName', message: '联系人名称已存在'}}` | 409 |
| 联系人名称为空 | 返回 `{error: {type: 'ValidationError', message: '联系人名称不能为空'}}` | 400 |
| 联系人不存在 | 返回 `{error: {type: 'NotFound', message: '联系人不存在'}}` | 404 |
| 教练 DeepSeek API 失败 | WebSocket 推送 `{type: 'coach_error', message: 'AI 教练暂时不可用，请稍后重试'}` | N/A |
| 教练 API 超时 | 同上，10 秒超时 | N/A |
| 风格分析单方消息 | 返回 `styleAnalysis.singleSideOnly = true`，`portrait` 包含提示文案 | 200 |

### 数据库迁移错误处理

- `initDatabase` 中执行 `ALTER TABLE` 时，若列已存在则忽略错误（sql.js 不支持 `IF NOT EXISTS` 语法用于 ALTER）
- 使用 try-catch 包裹 ALTER 语句，捕获 "duplicate column" 错误后静默跳过

### 前端错误处理

- 联系人 API 请求失败时显示 toast 提示
- 趋势图数据加载失败时显示"加载失败，请重试"
- 教练建议 WebSocket 断连时自动重连（复用现有重连逻辑）

## 测试策略

### 属性测试 (Property-Based Testing)

使用 `fast-check` 库进行属性测试，每个属性测试至少运行 100 次迭代。

每个测试必须以注释标注对应的设计属性：
```typescript
// Feature: advanced-sentiment-features, Property 1: 趋势数据时间有序性
```

重点属性测试覆盖：
- ContactRepository 的 CRUD 操作（Property 3, 4, 5, 6, 7, 8）
- StyleAnalyzer 的指标计算（Property 10, 11）
- 风格分析持久化往返（Property 12）
- 趋势数据提取（Property 1, 2）
- CoachEngine 输出结构（Property 9 — 需 mock DeepSeek API）

### 单元测试

单元测试聚焦于具体示例和边缘情况：
- 趋势图数据不足 2 条时的提示逻辑（需求 1.4 边缘情况）
- 单方消息时风格分析的降级行为（需求 4.6 边缘情况）
- DeepSeek API 失败时教练引擎的错误推送（需求 3.6 示例）
- 联系人名称为空字符串的校验
- 删除不存在的联系人返回 false

### 测试工具

- 属性测试: `fast-check`（已有项目依赖基础，与 vitest 集成）
- 单元测试: `vitest`
- API 测试: `supertest`（测试 Express 路由）
- 数据库测试: 使用 `:memory:` 模式的 sql.js（遵循现有测试模式）
