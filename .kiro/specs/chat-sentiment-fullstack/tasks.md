# 实现计划：聊天情感分析全栈应用

## 概述

将现有核心引擎扩展为全栈 Web 应用。按照后端基础设施 → 后端 API → 前端基础设施 → 前端页面 → 集成联调的顺序递增实现。后端在 `server/` 目录，前端在 `client/` 目录，核心引擎 `src/` 不修改。

## 任务

- [x] 1. 搭建后端项目结构与数据库层
  - [x] 1.1 初始化后端项目结构和依赖
    - 创建 `server/` 目录结构（`routes/`、`services/`、`db/`）
    - 在根 `package.json` 中添加后端依赖：`express`、`cors`、`better-sqlite3`，以及 devDependencies：`@types/express`、`@types/cors`、`@types/better-sqlite3`、`supertest`、`@types/supertest`
    - 创建 `server/tsconfig.json`，配置 paths 以便 import `src/` 核心引擎
    - _需求: 1.1, 7.1_

  - [x] 1.2 实现数据库初始化模块 (`server/db/database.ts`)
    - 实现 `initDatabase()` 函数：接受可选 `dbPath` 参数，默认 `data/sentiment.db`
    - 自动创建数据库文件所在目录（`fs.mkdirSync recursive`）
    - 创建 `analysis_records` 表（IF NOT EXISTS），包含 `id`、`chat_text`、`report_json`、`created_at` 字段
    - 创建 `created_at DESC` 索引
    - 设置 `journal_mode = WAL`
    - _需求: 7.1, 7.2, 7.3, 2.1_

  - [x] 1.3 实现历史记录仓库 (`server/db/history-repository.ts`)
    - 实现 `HistoryRepository` 类，包含 `create`、`findAll`（分页）、`findById`、`deleteById` 方法
    - `create` 方法将 `AnalysisReport` 通过 `JSON.stringify` 存储为 `report_json`
    - `findAll` 方法支持 `page` 和 `pageSize` 参数，返回记录列表和总数，按 `created_at DESC` 排序
    - `findById` 方法返回完整记录，`report_json` 解析为对象
    - `deleteById` 方法返回布尔值表示是否删除成功
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

  - [ ]* 1.4 编写数据库层单元测试
    - 使用内存 SQLite（`:memory:`）测试 `initDatabase` 和 `HistoryRepository` 的 CRUD 操作
    - 测试分页逻辑、空数据库查询、不存在 ID 的查询和删除
    - _需求: 2.1, 2.4, 2.6, 2.8_


- [x] 2. 实现后端服务层与路由
  - [x] 2.1 实现分析服务 (`server/services/analyze-service.ts`)
    - 创建 `AnalyzeService` 类，`analyze(text)` 方法调用核心引擎 `analyzeChatSentiment(text)` 并通过 `HistoryRepository.create` 持久化
    - 返回 `{ id, report }` 对象
    - _需求: 1.3, 2.2_

  - [x] 2.2 实现历史记录服务 (`server/services/history-service.ts`)
    - 创建 `HistoryService` 类，封装 `list`、`getById`、`deleteById` 方法
    - `list` 方法校验分页参数：`page >= 1`，`pageSize` 范围 `[1, 100]`，默认 `page=1, pageSize=20`
    - _需求: 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 2.3 实现分析路由 (`server/routes/analyze.ts`)
    - `POST /api/analyze`：验证 `text` 字段存在且为字符串，调用 `AnalyzeService`
    - 捕获 `EmptyInputError`、`ParseError`、`InsufficientDataError` 返回 400 + `{ error: { type, message } }`
    - 未知错误返回 500 + 通用错误消息
    - _需求: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [x] 2.4 实现历史记录路由 (`server/routes/history.ts`)
    - `GET /api/history`：解析 `page`、`pageSize` 查询参数，调用 `HistoryService.list`
    - `GET /api/history/:id`：调用 `HistoryService.getById`，不存在返回 404
    - `DELETE /api/history/:id`：调用 `HistoryService.deleteById`，不存在返回 404，成功返回 204
    - _需求: 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 2.5 实现 Express 服务入口 (`server/index.ts`)
    - 配置 `express.json({ limit: '100kb' })`、CORS 中间件（允许 `http://localhost:5173`）
    - 注册分析路由和历史记录路由
    - 注册全局错误处理中间件
    - 导出 `app` 和 `createApp` 函数（便于测试）
    - 监听可配置端口（默认 3000）
    - _需求: 1.1, 1.8, 6.1, 6.2, 6.4_

  - [ ]* 2.6 编写后端属性测试：错误输入分类正确性
    - **Property 2: 错误输入分类正确性**
    - 使用 fast-check 生成三类无效输入（空字符串/空白、格式不匹配、仅单方消息），通过 supertest 调用 `POST /api/analyze`，验证返回 400 且 `error.type` 匹配
    - **验证: 需求 1.4, 1.5, 1.6**

  - [ ]* 2.7 编写后端属性测试：分析与持久化往返一致性
    - **Property 1: 分析与持久化往返一致性**
    - 使用 fast-check 生成有效聊天记录，POST 分析后 GET by ID，验证原始输入和报告一致
    - **验证: 需求 1.3, 2.1, 2.2, 2.5**


- [x] 3. 后端检查点
  - 确保所有后端测试通过，ask the user if questions arise.

- [x] 4. 搭建前端项目结构
  - [x] 4.1 初始化前端项目
    - 使用 Vite + React + TypeScript 模板在 `client/` 目录初始化项目
    - 安装依赖：`tailwindcss`、`chart.js`、`react-chartjs-2`、`react-router-dom`
    - 安装 devDependencies：`@testing-library/react`、`@testing-library/jest-dom`、`@testing-library/user-event`、`jsdom`
    - 配置 Tailwind CSS（`tailwind.config.js`、`postcss.config.js`、全局样式引入）
    - 配置 `vite.config.ts`（API proxy 或环境变量）
    - 创建 `.env` 文件设置 `VITE_API_BASE_URL=http://localhost:3000`
    - _需求: 6.3_

  - [x] 4.2 定义前端类型 (`client/src/types/index.ts`)
    - 声明与核心引擎一致的类型：`FavorabilityLevel`、`DimensionScores`、`Strategy`、`AnalysisReport`
    - 声明前端专用类型：`AnalyzeResponse`、`HistoryListResponse`、`AnalysisRecordSummary`、`AnalysisRecordDetail`、`ApiError`
    - _需求: 4.1, 5.1_

  - [x] 4.3 实现 API Client (`client/src/api/client.ts`)
    - 实现 `analyzeChat`、`getHistory`、`getHistoryDetail`、`deleteHistory` 四个异步函数
    - 使用 `VITE_API_BASE_URL` 环境变量作为基础地址
    - 统一处理 HTTP 错误，将后端 `ErrorResponse` 转换为前端 `ApiError`
    - 网络错误返回友好的中文提示
    - _需求: 6.3, 3.5_

  - [x] 4.4 定义好感度等级颜色映射和错误提示映射
    - 实现 `LEVEL_COLORS` 映射：每个 `FavorabilityLevel` 对应 `bg`、`text`、`accent` Tailwind 类名
    - 实现 `ERROR_MESSAGES` 映射：`EmptyInputError`、`ParseError`、`InsufficientDataError`、`InternalError` 对应中文提示
    - _需求: 4.7, 3.5_


- [x] 5. 实现前端核心组件
  - [x] 5.1 实现 ChatInput 组件 (`client/src/components/ChatInput.tsx`)
    - 多行文本输入区域，显示占位提示文本说明输入格式
    - "开始分析"按钮，输入为空/纯空白时禁用
    - 加载状态时显示加载指示器并禁用按钮
    - Props：`onSubmit: (text: string) => void`、`isLoading: boolean`
    - _需求: 3.1, 3.2, 3.3, 3.4_

  - [ ]* 5.2 编写 ChatInput 组件测试
    - 测试空输入时按钮禁用、有内容时按钮启用、加载状态时按钮禁用
    - **Property 8: 空输入禁用提交按钮**
    - 使用 fast-check 生成随机空白字符串，验证按钮禁用状态
    - **验证: 需求 3.3**

  - [x] 5.3 实现 RadarChart 组件 (`client/src/components/RadarChart.tsx`)
    - 使用 Chart.js + react-chartjs-2 渲染五维度雷达图
    - Props：`scores: DimensionScores`
    - 中文标签：回复热情度、主动程度、关心程度、暧昧亲密程度、情绪积极度
    - _需求: 4.2_

  - [x] 5.4 实现 StrategyCard 组件 (`client/src/components/StrategyCard.tsx`)
    - 展示策略总结、建议做的事项列表（✅）和不建议做的事项列表（❌）
    - Props：`strategy: Strategy`
    - _需求: 4.4_

  - [x] 5.5 实现 ResultDisplay 组件 (`client/src/components/ResultDisplay.tsx`)
    - 聚合展示：好感度百分比 + 等级标签（带颜色主题）、RadarChart、态度分析文字、StrategyCard、推荐话术列表
    - 当 `report.warning` 存在时以醒目样式显示警告
    - Props：`report: AnalysisReport`
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

  - [ ]* 5.6 编写 ResultDisplay 组件属性测试
    - **Property 6: 分析结果展示完整性**
    - 使用 fast-check 生成随机 `AnalysisReport`，渲染 `ResultDisplay`，验证所有必需字段在 DOM 中存在
    - **验证: 需求 4.1, 4.3, 4.4, 4.5**

  - [ ]* 5.7 编写好感度等级颜色映射属性测试
    - **Property 7: 好感度等级颜色映射一致性**
    - 遍历所有 `FavorabilityLevel` 枚举值，验证 `LEVEL_COLORS` 返回包含 `bg`、`text`、`accent` 三个非空字符串，且不同等级颜色互不相同
    - **验证: 需求 4.7**


- [x] 6. 实现前端页面与路由
  - [x] 6.1 实现 AnalyzePage 页面 (`client/src/pages/AnalyzePage.tsx`)
    - 管理分析流程状态：idle / loading / success / error
    - 包含 `ChatInput` 和 `ResultDisplay` 组件
    - 调用 `analyzeChat` API，成功时展示结果，失败时显示中文错误提示
    - 响应式布局，桌面端和移动端均可正常使用
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.1_

  - [x] 6.2 实现 Pagination 组件 (`client/src/components/Pagination.tsx`)
    - Props：`page`、`total`、`pageSize`、`onChange`
    - 显示当前页码、总页数，提供上一页/下一页按钮
    - _需求: 5.3_

  - [x] 6.3 实现 HistoryList 组件 (`client/src/components/HistoryList.tsx`)
    - 展示历史记录列表：创建时间、好感度百分比、好感度等级
    - 每条记录提供点击查看详情和删除按钮
    - 删除时显示确认对话框
    - 空状态提示信息，引导用户进行首次分析
    - _需求: 5.1, 5.4, 5.5, 5.6_

  - [x] 6.4 实现 HistoryPage 页面 (`client/src/pages/HistoryPage.tsx`)
    - 包含 `HistoryList` 和 `Pagination` 组件
    - 管理分页状态，调用 `getHistory` API
    - 点击记录导航到详情页（复用 `ResultDisplay` 展示完整结果）
    - 删除成功后刷新列表并更新分页
    - _需求: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 6.5 实现 App 路由 (`client/src/App.tsx`)
    - 使用 react-router-dom 配置路由：`/` → AnalyzePage，`/history` → HistoryPage，`/history/:id` → 历史详情页
    - 添加导航栏，包含"分析"和"历史记录"链接
    - _需求: 5.2_

  - [ ]* 6.6 编写错误提示映射属性测试
    - **Property 9: 错误响应展示对应中文提示**
    - 遍历所有后端错误类型，验证 `ERROR_MESSAGES` 映射返回非空中文提示
    - **验证: 需求 3.5**

- [x] 7. 前端检查点
  - 确保所有前端测试通过，ask the user if questions arise.


- [ ] 8. 后端集成测试与属性测试
  - [ ]* 8.1 编写后端属性测试：历史记录时间降序排列
    - **Property 3: 历史记录时间降序排列**
    - 使用 fast-check 生成随机数量的分析记录插入数据库，调用 `GET /api/history`，验证返回列表按 `createdAt` 降序排列
    - **验证: 需求 2.3**

  - [ ]* 8.2 编写后端属性测试：分页参数正确性
    - **Property 4: 分页参数正确性**
    - 使用 fast-check 生成随机 `page` 和 `pageSize`（1-100），插入随机记录后调用 `GET /api/history`，验证 `records.length <= pageSize`、`total` 等于实际记录数
    - **验证: 需求 2.4**

  - [ ]* 8.3 编写后端属性测试：删除后不可检索
    - **Property 5: 删除后不可检索**
    - 创建记录 → `DELETE /api/history/:id` → `GET /api/history/:id` → 验证返回 404
    - **验证: 需求 2.7**

  - [ ]* 8.4 编写后端属性测试：API 响应 Content-Type 一致性
    - **Property 10: API 响应 Content-Type 一致性**
    - 使用 supertest 请求各 API 端点（成功和错误场景），验证响应头 `Content-Type` 包含 `application/json`
    - **验证: 需求 6.4**

  - [ ]* 8.5 编写后端集成测试
    - 测试端到端分析流程：输入 → 分析 → 存储 → 查询 → 删除
    - 测试 CORS 配置（验证 `Access-Control-Allow-Origin` 头）
    - 测试请求体大小限制（超过 100KB 返回 413）
    - _需求: 1.8, 6.1, 6.2_

- [x] 9. 前后端联调与最终集成
  - [x] 9.1 配置开发启动脚本
    - 在根 `package.json` 中添加脚本：`dev:server`（启动后端）、`dev:client`（启动前端）、`dev`（并行启动前后端）
    - 确保后端能正确 import `src/` 核心引擎模块
    - _需求: 1.1, 6.1, 6.3_

  - [x] 9.2 验证前后端通信
    - 确保前端 API Client 能正确调用后端所有端点
    - 验证 CORS 配置在开发环境下正常工作
    - 验证错误响应在前端正确展示中文提示
    - _需求: 6.1, 6.2, 6.3, 6.4_

- [x] 10. 最终检查点
  - 确保所有测试通过（核心引擎 107 个 + 新增后端和前端测试），ask the user if questions arise.

## 备注

- 标记 `*` 的任务为可选任务，可跳过以加速 MVP 开发
- 每个任务引用了具体的需求编号，确保可追溯性
- 检查点任务确保增量验证
- 属性测试验证系统的通用正确性属性
- 核心引擎 `src/` 目录下的代码不做任何修改
