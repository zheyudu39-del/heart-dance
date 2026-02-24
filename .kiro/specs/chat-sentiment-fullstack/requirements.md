# 需求文档：聊天情感分析全栈应用

## 简介

将现有的聊天情感分析核心引擎（TypeScript）扩展为完整的全栈 Web 应用。用户可以通过 Web 界面粘贴聊天记录，获取好感度分析结果（百分比、等级、五维度雷达图、策略建议、推荐话术），并查看历史分析记录。系统由 React 前端、Node.js REST API 后端和 SQLite 数据库组成，后端复用现有 `src/` 目录下的核心分析模块。

## 术语表

- **Analysis_Engine**: 现有的核心情感分析引擎，包含消息解析器、五维度分析器、评分计算器和策略生成器，位于 `src/` 目录下
- **Frontend**: 基于 React + TypeScript + Tailwind CSS 构建的 Web 用户界面
- **Backend**: 基于 Express.js 构建的 Node.js REST API 服务
- **Database**: 基于 SQLite 的轻量级本地数据库，用于持久化分析历史记录
- **Analysis_Report**: 分析引擎返回的完整报告对象，包含好感度百分比、等级、五维度分数、态度分析、策略和推荐话术
- **Radar_Chart**: 五维度雷达图，可视化展示回复热情度、主动程度、关心程度、暧昧亲密程度和情绪积极度
- **Analysis_Record**: 存储在数据库中的一条分析历史记录，包含原始输入、分析结果和时间戳

## 需求

### 需求 1：后端 API 服务搭建

**用户故事：** 作为开发者，我希望有一个 REST API 服务来接收聊天记录并返回分析结果，以便前端可以通过 HTTP 请求获取情感分析数据。

#### 验收标准

1. THE Backend SHALL 提供一个 RESTful API 服务，监听可配置的端口（默认 3000）
2. THE Backend SHALL 提供 `POST /api/analyze` 端点，接收 JSON 格式的聊天记录文本
3. WHEN Backend 收到有效的聊天记录文本时，THE Backend SHALL 调用 Analysis_Engine 的 `analyzeChatSentiment` 函数并返回完整的 Analysis_Report（JSON 格式）
4. WHEN Backend 收到空输入时，THE Backend SHALL 返回 HTTP 400 状态码和包含错误类型 `EmptyInputError` 及错误消息的 JSON 响应
5. WHEN Backend 收到格式不正确的聊天记录时，THE Backend SHALL 返回 HTTP 400 状态码和包含错误类型 `ParseError` 及错误消息的 JSON 响应
6. WHEN Backend 收到仅包含单方消息的聊天记录时，THE Backend SHALL 返回 HTTP 400 状态码和包含错误类型 `InsufficientDataError` 及错误消息的 JSON 响应
7. IF Backend 在处理请求时发生未预期的内部错误，THEN THE Backend SHALL 返回 HTTP 500 状态码和通用错误消息，且不泄露内部实现细节
8. THE Backend SHALL 对请求体大小设置上限（默认 100KB），超出时返回 HTTP 413 状态码

### 需求 2：分析历史记录持久化

**用户故事：** 作为用户，我希望系统保存每次分析的结果，以便我可以随时回顾过去的分析记录。

#### 验收标准

1. THE Database SHALL 使用 SQLite 存储 Analysis_Record，每条记录包含：唯一 ID、原始聊天记录文本、完整 Analysis_Report（JSON）、创建时间戳
2. WHEN Backend 成功完成一次情感分析时，THE Backend SHALL 将原始输入和分析结果作为一条 Analysis_Record 持久化到 Database
3. THE Backend SHALL 提供 `GET /api/history` 端点，返回 Analysis_Record 列表，按创建时间降序排列
4. THE Backend SHALL 对 `GET /api/history` 端点支持分页查询参数 `page`（默认 1）和 `pageSize`（默认 20，最大 100），并在响应中包含总记录数
5. THE Backend SHALL 提供 `GET /api/history/:id` 端点，根据 ID 返回单条 Analysis_Record 的完整数据
6. WHEN 请求的 Analysis_Record ID 不存在时，THE Backend SHALL 返回 HTTP 404 状态码和描述性错误消息
7. THE Backend SHALL 提供 `DELETE /api/history/:id` 端点，根据 ID 删除单条 Analysis_Record
8. WHEN 删除请求的 Analysis_Record ID 不存在时，THE Backend SHALL 返回 HTTP 404 状态码和描述性错误消息

### 需求 3：前端聊天记录输入界面

**用户故事：** 作为用户，我希望有一个简洁的 Web 界面来粘贴聊天记录并提交分析，以便我可以方便地使用情感分析功能。

#### 验收标准

1. THE Frontend SHALL 提供一个多行文本输入区域，用于粘贴聊天记录，并显示占位提示文本说明输入格式（`[用户/对方] HH:mm 内容`）
2. THE Frontend SHALL 提供一个"开始分析"按钮，用于提交聊天记录到 Backend
3. WHILE 文本输入区域为空时，THE Frontend SHALL 禁用"开始分析"按钮
4. WHILE Backend 正在处理分析请求时，THE Frontend SHALL 显示加载状态指示器并禁用"开始分析"按钮，防止重复提交
5. WHEN Backend 返回错误响应时，THE Frontend SHALL 在界面上显示对应的中文错误提示信息
6. THE Frontend SHALL 使用响应式布局，在桌面端（宽度 >= 768px）和移动端均可正常使用

### 需求 4：分析结果展示界面

**用户故事：** 作为用户，我希望以直观的方式查看分析结果，包括好感度百分比、等级、五维度雷达图、策略建议和推荐话术。

#### 验收标准

1. WHEN 分析完成后，THE Frontend SHALL 显示好感度百分比数值和对应的好感度等级中文标签
2. WHEN 分析完成后，THE Frontend SHALL 使用 Radar_Chart 可视化展示五个维度的分数（回复热情度、主动程度、关心程度、暧昧亲密程度、情绪积极度）
3. WHEN 分析完成后，THE Frontend SHALL 显示态度分析文字描述
4. WHEN 分析完成后，THE Frontend SHALL 显示策略建议，包含总结、建议做的事项列表和不建议做的事项列表
5. WHEN 分析完成后，THE Frontend SHALL 显示推荐回复话术列表
6. WHEN Analysis_Report 包含 warning 字段时，THE Frontend SHALL 以醒目样式显示警告信息
7. THE Frontend SHALL 为好感度等级使用不同的颜色主题进行视觉区分（如冷淡用冷色调，暧昧用暖色调）

### 需求 5：分析历史记录浏览界面

**用户故事：** 作为用户，我希望能够浏览和管理过去的分析记录，以便追踪关系变化趋势。

#### 验收标准

1. THE Frontend SHALL 提供历史记录列表页面，展示每条 Analysis_Record 的创建时间、好感度百分比和好感度等级
2. WHEN 用户点击历史记录列表中的某条记录时，THE Frontend SHALL 导航到该记录的详情页面，展示完整的分析结果
3. THE Frontend SHALL 在历史记录列表中支持分页浏览，每页显示 20 条记录
4. WHEN 用户点击历史记录的删除按钮时，THE Frontend SHALL 显示确认对话框，确认后调用 Backend 删除接口
5. WHEN 删除操作成功后，THE Frontend SHALL 从列表中移除该记录并更新分页信息
6. WHEN 历史记录为空时，THE Frontend SHALL 显示空状态提示信息，引导用户进行首次分析

### 需求 6：前后端集成与跨域处理

**用户故事：** 作为开发者，我希望前后端能够顺畅通信，以便在开发和部署环境中都能正常工作。

#### 验收标准

1. THE Backend SHALL 配置 CORS 中间件，允许 Frontend 的开发服务器域名（默认 `http://localhost:5173`）进行跨域请求
2. THE Backend SHALL 在 CORS 配置中允许 `Content-Type` 和 `Accept` 请求头
3. THE Frontend SHALL 通过可配置的环境变量（`VITE_API_BASE_URL`）指定 Backend 的 API 基础地址
4. THE Backend SHALL 对所有 API 响应设置 `Content-Type: application/json` 头

### 需求 7：数据库初始化与迁移

**用户故事：** 作为开发者，我希望数据库能够在应用启动时自动初始化，以便简化部署流程。

#### 验收标准

1. WHEN Backend 启动时，THE Database SHALL 自动检查并创建所需的数据表（如不存在）
2. THE Database SHALL 将数据库文件存储在可配置的路径（默认为项目根目录下的 `data/sentiment.db`）
3. IF 数据库文件所在目录不存在，THEN THE Database SHALL 自动创建该目录
