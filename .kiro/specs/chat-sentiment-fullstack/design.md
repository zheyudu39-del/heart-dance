# 技术设计文档：聊天情感分析全栈应用

## 概述

本设计将现有的聊天情感分析核心引擎（`src/` 目录）扩展为完整的全栈 Web 应用。系统采用前后端分离架构：

- **后端**：Express.js + TypeScript REST API，复用现有 `analyzeChatSentiment()` 函数，新增 SQLite 持久化层
- **前端**：React + TypeScript + Tailwind CSS SPA，使用 Chart.js 渲染五维度雷达图
- **核心引擎**：保持 `src/` 目录不变，后端通过直接 import 调用

关键设计决策：
1. 核心引擎代码零修改，后端作为薄封装层调用 `analyzeChatSentiment()`
2. SQLite 使用 `better-sqlite3`（同步 API），简化数据库操作，无需连接池
3. 前端使用 Vite 构建，开发时通过 proxy 或 CORS 与后端通信
4. 分析结果以 JSON 字符串存储在 SQLite 中，避免复杂的关系映射

## 架构

### 系统架构图

```mermaid
graph TB
    subgraph Frontend["前端 (client/)"]
        UI[React SPA]
        API_CLIENT[API Client]
        CHART[Chart.js 雷达图]
    end

    subgraph Backend["后端 (server/)"]
        EXPRESS[Express.js Server]
        ROUTES[路由层]
        SERVICES[服务层]
        DB[SQLite DAL]
    end

    subgraph Core["核心引擎 (src/)"]
        ANALYZER[analyzeChatSentiment]
        PARSER[MessageParser]
        DIM[DimensionAnalyzer]
        CALC[ScoreCalculator]
        STRAT[StrategyGenerator]
    end

    UI --> API_CLIENT
    API_CLIENT -->|HTTP/JSON| EXPRESS
    EXPRESS --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> ANALYZER
    SERVICES --> DB
    ANALYZER --> PARSER
    ANALYZER --> DIM
    ANALYZER --> CALC
    ANALYZER --> STRAT
    DB -->|better-sqlite3| SQLite[(sentiment.db)]
```

### 请求流程

```mermaid
sequenceDiagram
    participant U as 用户浏览器
    participant F as React Frontend
    participant B as Express Backend
    participant E as Analysis Engine
    participant D as SQLite DB

    U->>F: 粘贴聊天记录，点击"开始分析"
    F->>B: POST /api/analyze {text}
    B->>E: analyzeChatSentiment(text)
    E-->>B: AnalysisReport
    B->>D: INSERT analysis_records
    D-->>B: record id
    B-->>F: {id, report}
    F-->>U: 渲染结果（百分比、雷达图、策略）
```

### 项目目录结构

```
project-root/
├── src/                    # 现有核心引擎（不修改）
│   ├── types.ts
│   ├── errors.ts
│   ├── message-parser.ts
│   ├── dimension-analyzer.ts
│   ├── score-calculator.ts
│   ├── strategy-generator.ts
│   ├── analyzer.ts
│   └── __tests__/
├── server/                 # 后端代码
│   ├── index.ts            # 入口，启动 Express
│   ├── routes/
│   │   ├── analyze.ts      # POST /api/analyze
│   │   └── history.ts      # GET/DELETE /api/history
│   ├── services/
│   │   ├── analyze-service.ts
│   │   └── history-service.ts
│   └── db/
│       ├── database.ts     # SQLite 连接与初始化
│       └── history-repository.ts
├── client/                 # 前端代码
│   ├── index.html
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── api/
│   │   │   └── client.ts   # API 请求封装
│   │   ├── pages/
│   │   │   ├── AnalyzePage.tsx
│   │   │   └── HistoryPage.tsx
│   │   ├── components/
│   │   │   ├── ChatInput.tsx
│   │   │   ├── ResultDisplay.tsx
│   │   │   ├── RadarChart.tsx
│   │   │   ├── StrategyCard.tsx
│   │   │   ├── HistoryList.tsx
│   │   │   └── Pagination.tsx
│   │   └── types/
│   │       └── index.ts    # 前端类型定义
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── package.json
├── data/                   # SQLite 数据库文件目录
├── package.json            # 根 package.json
└── tsconfig.json           # 根 tsconfig（核心引擎）
```

## 组件与接口

### 后端组件

#### 1. Express 服务入口 (`server/index.ts`)

负责创建 Express 应用、配置中间件（CORS、JSON body parser、请求体大小限制）、注册路由、启动监听。

```typescript
// 关键配置
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '100kb' }));
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
```

#### 2. 分析路由 (`server/routes/analyze.ts`)

```typescript
// POST /api/analyze
interface AnalyzeRequest {
  text: string;
}

interface AnalyzeResponse {
  id: number;                    // 新创建的记录 ID
  report: AnalysisReport;        // 完整分析报告
}

interface ErrorResponse {
  error: {
    type: string;                // 错误类型名称
    message: string;             // 错误描述
  };
}
```

路由逻辑：
1. 验证 `text` 字段存在且为字符串
2. 调用 `analyzeService.analyze(text)`
3. 成功返回 200 + `AnalyzeResponse`
4. 捕获已知错误（`EmptyInputError`、`ParseError`、`InsufficientDataError`）返回 400
5. 未知错误返回 500

#### 3. 历史记录路由 (`server/routes/history.ts`)

```typescript
// GET /api/history?page=1&pageSize=20
interface HistoryListResponse {
  records: AnalysisRecordSummary[];
  total: number;
  page: number;
  pageSize: number;
}

interface AnalysisRecordSummary {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;             // ISO 8601
}

// GET /api/history/:id
interface AnalysisRecordDetail {
  id: number;
  chatText: string;
  report: AnalysisReport;
  createdAt: string;
}

// DELETE /api/history/:id → 204 No Content
```

#### 4. 分析服务 (`server/services/analyze-service.ts`)

```typescript
class AnalyzeService {
  analyze(text: string): { id: number; report: AnalysisReport } {
    const report = analyzeChatSentiment(text);  // 调用核心引擎
    const id = historyRepository.create(text, report);
    return { id, report };
  }
}
```

#### 5. 历史记录服务 (`server/services/history-service.ts`)

```typescript
class HistoryService {
  list(page: number, pageSize: number): HistoryListResponse;
  getById(id: number): AnalysisRecordDetail | null;
  deleteById(id: number): boolean;
}
```

分页参数校验：`page >= 1`，`pageSize` 范围 `[1, 100]`，默认 `page=1, pageSize=20`。

#### 6. 数据库模块 (`server/db/database.ts`)

```typescript
import Database from 'better-sqlite3';

function initDatabase(dbPath?: string): Database.Database {
  const resolvedPath = dbPath || path.join(process.cwd(), 'data', 'sentiment.db');
  // 自动创建目录
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');
  // 创建表（IF NOT EXISTS）
  db.exec(`
    CREATE TABLE IF NOT EXISTS analysis_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_text TEXT NOT NULL,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  return db;
}
```

#### 7. 历史记录仓库 (`server/db/history-repository.ts`)

```typescript
class HistoryRepository {
  create(chatText: string, report: AnalysisReport): number;
  findAll(page: number, pageSize: number): { records: AnalysisRecordRow[]; total: number };
  findById(id: number): AnalysisRecordRow | undefined;
  deleteById(id: number): boolean;
}
```

### 前端组件

#### 1. API Client (`client/src/api/client.ts`)

```typescript
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

async function analyzeChat(text: string): Promise<AnalyzeResponse>;
async function getHistory(page?: number, pageSize?: number): Promise<HistoryListResponse>;
async function getHistoryDetail(id: number): Promise<AnalysisRecordDetail>;
async function deleteHistory(id: number): Promise<void>;
```

#### 2. 页面组件

- **AnalyzePage**：包含 `ChatInput` + `ResultDisplay`，管理分析流程状态（idle / loading / success / error）
- **HistoryPage**：包含 `HistoryList` + `Pagination`，管理分页状态

#### 3. 核心 UI 组件

| 组件 | 职责 | 关键 Props |
|------|------|-----------|
| `ChatInput` | 多行文本输入 + 提交按钮 | `onSubmit`, `isLoading` |
| `ResultDisplay` | 聚合展示分析结果 | `report: AnalysisReport` |
| `RadarChart` | Chart.js 雷达图 | `scores: DimensionScores` |
| `StrategyCard` | 策略建议展示 | `strategy: Strategy` |
| `HistoryList` | 历史记录列表 | `records`, `onDelete`, `onSelect` |
| `Pagination` | 分页控件 | `page`, `total`, `pageSize`, `onChange` |

#### 4. 好感度等级颜色映射

```typescript
const LEVEL_COLORS: Record<FavorabilityLevel, { bg: string; text: string; accent: string }> = {
  VERY_COLD:       { bg: 'bg-blue-50',   text: 'text-blue-700',   accent: 'border-blue-400' },
  NORMAL_FRIEND:   { bg: 'bg-gray-50',   text: 'text-gray-700',   accent: 'border-gray-400' },
  SLIGHT_INTEREST: { bg: 'bg-yellow-50', text: 'text-yellow-700', accent: 'border-yellow-400' },
  OBVIOUS_LIKE:    { bg: 'bg-orange-50', text: 'text-orange-700', accent: 'border-orange-400' },
  DEEP_AMBIGUITY:  { bg: 'bg-pink-50',   text: 'text-pink-700',   accent: 'border-pink-400' },
};
```

### 错误处理映射（后端）

```typescript
function mapErrorToResponse(error: unknown): { status: number; body: ErrorResponse } {
  if (error instanceof EmptyInputError)
    return { status: 400, body: { error: { type: 'EmptyInputError', message: error.message } } };
  if (error instanceof ParseError)
    return { status: 400, body: { error: { type: 'ParseError', message: error.message } } };
  if (error instanceof InsufficientDataError)
    return { status: 400, body: { error: { type: 'InsufficientDataError', message: error.message } } };
  return { status: 500, body: { error: { type: 'InternalError', message: '服务器内部错误' } } };
}
```

## 数据模型

### SQLite 表结构

```sql
CREATE TABLE IF NOT EXISTS analysis_records (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_text   TEXT    NOT NULL,
  report_json TEXT    NOT NULL,   -- JSON.stringify(AnalysisReport)
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_records_created_at ON analysis_records(created_at DESC);
```

设计决策：
- `report_json` 存储完整的 `AnalysisReport` JSON 字符串，避免将嵌套结构拆分为多表
- `created_at` 使用 SQLite 的 `datetime('now')` 生成 UTC 时间字符串
- 添加 `created_at DESC` 索引优化历史记录按时间降序查询

### 数据流转

```
用户输入 (string)
  → POST /api/analyze { text }
  → analyzeChatSentiment(text) → AnalysisReport
  → INSERT INTO analysis_records (chat_text, report_json)
  → Response { id, report }
```

### 前端类型定义 (`client/src/types/index.ts`)

前端复用核心引擎的类型定义（`AnalysisReport`, `DimensionScores`, `FavorabilityLevel`, `Strategy`），通过在 `client/src/types/index.ts` 中重新声明（不直接 import `src/`，保持前后端解耦）。

```typescript
// 与 src/types.ts 保持一致的类型声明
export enum FavorabilityLevel { ... }
export interface DimensionScores { ... }
export interface Strategy { ... }
export interface AnalysisReport { ... }

// 前端专用类型
export interface AnalyzeResponse {
  id: number;
  report: AnalysisReport;
}

export interface HistoryListResponse {
  records: AnalysisRecordSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AnalysisRecordSummary {
  id: number;
  favorabilityPercentage: number;
  level: FavorabilityLevel;
  createdAt: string;
}

export interface AnalysisRecordDetail {
  id: number;
  chatText: string;
  report: AnalysisReport;
  createdAt: string;
}

export interface ApiError {
  error: {
    type: string;
    message: string;
  };
}
```


## 正确性属性

*属性（Property）是指在系统所有有效执行中都应成立的特征或行为——本质上是对系统应做什么的形式化陈述。属性是人类可读规格说明与机器可验证正确性保证之间的桥梁。*

### Property 1: 分析与持久化往返一致性

*For any* 有效的聊天记录文本，调用 `POST /api/analyze` 后返回的 `AnalysisReport` 应包含所有必需字段（`favorabilityPercentage`、`level`、`dimensionScores`、`attitudeAnalysis`、`strategy`、`suggestedReplies`），且通过返回的 `id` 调用 `GET /api/history/:id` 应能获取到相同的原始输入文本和分析报告。

**Validates: Requirements 1.3, 2.1, 2.2, 2.5**

### Property 2: 错误输入分类正确性

*For any* 无效输入（空字符串/纯空白字符串、格式不匹配的文本、仅包含单方消息的聊天记录），`POST /api/analyze` 应返回 HTTP 400 状态码，且响应体中的 `error.type` 应与输入对应的错误类型一致（`EmptyInputError`、`ParseError`、`InsufficientDataError`）。

**Validates: Requirements 1.4, 1.5, 1.6**

### Property 3: 历史记录时间降序排列

*For any* 包含多条分析记录的数据库状态，`GET /api/history` 返回的记录列表中，每条记录的 `createdAt` 时间戳应大于或等于其后一条记录的 `createdAt`。

**Validates: Requirements 2.3**

### Property 4: 分页参数正确性

*For any* 正整数 `page` 和范围在 `[1, 100]` 内的 `pageSize`，`GET /api/history` 返回的 `records` 数组长度应 `<= pageSize`，`total` 应等于数据库中的实际记录总数，且 `page` 和 `pageSize` 应与请求参数一致。

**Validates: Requirements 2.4**

### Property 5: 删除后不可检索

*For any* 已存在的 Analysis_Record，调用 `DELETE /api/history/:id` 后，再次调用 `GET /api/history/:id` 应返回 HTTP 404。

**Validates: Requirements 2.7**

### Property 6: 分析结果展示完整性

*For any* `AnalysisReport` 对象，`ResultDisplay` 组件的渲染输出应包含：好感度百分比数值、好感度等级中文标签、态度分析文字、策略建议（summary + dos + donts）、以及所有推荐回复话术。

**Validates: Requirements 4.1, 4.3, 4.4, 4.5**

### Property 7: 好感度等级颜色映射一致性

*For any* `FavorabilityLevel` 枚举值，颜色映射函数应返回一个包含 `bg`、`text`、`accent` 三个非空字符串的对象，且不同等级的颜色主题应互不相同。

**Validates: Requirements 4.7**

### Property 8: 空输入禁用提交按钮

*For any* 由纯空白字符组成的输入字符串（包括空字符串），`ChatInput` 组件的"开始分析"按钮应处于禁用状态。

**Validates: Requirements 3.3**

### Property 9: 错误响应展示对应中文提示

*For any* 后端返回的错误类型（`EmptyInputError`、`ParseError`、`InsufficientDataError`），前端应显示对应的中文错误提示信息，且提示信息非空。

**Validates: Requirements 3.5**

### Property 10: API 响应 Content-Type 一致性

*For any* API 端点的响应（包括成功和错误响应），HTTP 响应头的 `Content-Type` 应为 `application/json`。

**Validates: Requirements 6.4**

## 错误处理

### 后端错误处理策略

| 错误场景 | HTTP 状态码 | 错误类型 | 处理方式 |
|---------|-----------|---------|---------|
| 输入为空/纯空白 | 400 | `EmptyInputError` | 核心引擎抛出，路由层捕获并映射 |
| 聊天记录格式不正确 | 400 | `ParseError` | 核心引擎抛出，路由层捕获并映射 |
| 仅包含单方消息 | 400 | `InsufficientDataError` | 核心引擎抛出，路由层捕获并映射 |
| 请求体超过 100KB | 413 | - | Express body-parser 自动拒绝 |
| 记录 ID 不存在 | 404 | `NotFoundError` | 服务层检查后返回 |
| 分页参数无效 | 400 | `ValidationError` | 路由层参数校验 |
| 未预期的内部错误 | 500 | `InternalError` | 全局错误中间件捕获，返回通用消息，不泄露细节 |

### 全局错误中间件

```typescript
// server/index.ts 中注册为最后一个中间件
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  const mapped = mapErrorToResponse(err);
  res.status(mapped.status).json(mapped.body);
});
```

### 前端错误处理

- API Client 统一处理 HTTP 错误，将后端 `ErrorResponse` 转换为用户友好的中文提示
- 网络错误（无法连接后端）显示"网络连接失败，请检查网络设置"
- 使用 React 状态管理错误信息，在 UI 中以红色提示条展示

### 错误类型到中文提示映射

```typescript
const ERROR_MESSAGES: Record<string, string> = {
  EmptyInputError: '请输入有效的聊天记录',
  ParseError: '聊天记录格式不正确，请使用 [用户/对方] HH:mm 内容 的格式',
  InsufficientDataError: '聊天记录需要包含双方的对话',
  InternalError: '服务器内部错误，请稍后重试',
};
```

## 测试策略

### 测试框架选择

- **单元测试 + 属性测试**：Vitest + fast-check（项目已有依赖）
- **前端组件测试**：Vitest + @testing-library/react
- **API 集成测试**：Vitest + supertest

### 属性测试配置

- 使用 `fast-check` 库（已在 `devDependencies` 中）
- 每个属性测试最少运行 100 次迭代
- 每个属性测试必须以注释标注对应的设计属性编号
- 标注格式：`// Feature: chat-sentiment-fullstack, Property {N}: {property_text}`

### 测试分层

#### 后端单元测试
- `server/db/history-repository.test.ts`：使用内存 SQLite 测试 CRUD 操作
- `server/services/analyze-service.test.ts`：测试分析服务的调用链
- `server/services/history-service.test.ts`：测试分页逻辑、参数校验

#### 后端属性测试
- **Property 1**（分析往返）：生成随机有效聊天记录 → POST → GET by ID → 验证一致性
- **Property 2**（错误分类）：生成三类无效输入 → POST → 验证错误类型匹配
- **Property 3**（时间排序）：插入随机数量记录 → GET /history → 验证降序
- **Property 4**（分页）：插入随机记录 → 随机 page/pageSize → 验证约束
- **Property 5**（删除）：创建记录 → DELETE → GET → 验证 404
- **Property 10**（Content-Type）：随机请求各端点 → 验证响应头

#### 前端单元测试
- `ChatInput.test.tsx`：测试输入状态、按钮禁用逻辑
- `ResultDisplay.test.tsx`：测试各字段渲染
- `RadarChart.test.tsx`：测试 Chart.js 数据传递
- `HistoryList.test.tsx`：测试列表渲染、删除确认

#### 前端属性测试
- **Property 6**（结果展示完整性）：生成随机 AnalysisReport → 渲染 → 验证所有字段存在
- **Property 7**（颜色映射）：遍历所有 FavorabilityLevel → 验证映射结果
- **Property 8**（空输入禁用）：生成随机空白字符串 → 验证按钮禁用
- **Property 9**（错误提示）：遍历所有错误类型 → 验证中文提示非空

#### 集成测试
- 端到端分析流程：输入 → 分析 → 存储 → 查询 → 删除
- CORS 配置验证
- 请求体大小限制验证

### 每个属性测试的标注示例

```typescript
// Feature: chat-sentiment-fullstack, Property 1: 分析与持久化往返一致性
test.prop([validChatTextArb], (text) => {
  // POST /api/analyze → GET /api/history/:id → 验证一致性
}, { numRuns: 100 });
```
