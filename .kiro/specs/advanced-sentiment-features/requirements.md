# 需求文档

## 简介

为现有的聊天情感分析全栈应用（心动助手）新增四大高级功能：好感度趋势图、多对象管理、实时聊天教练、聊天风格分析。这些功能将使用户从"单次分析"升级为"持续追踪+多维洞察"的完整关系管理体验。

## 术语表

- **System（系统）**：心动助手全栈应用，包含前端 React 客户端和后端 Express 服务
- **Trend_Chart（趋势图组件）**：前端折线图组件，使用 Chart.js 渲染好感度随时间变化的趋势
- **Contact_Manager（联系人管理器）**：负责联系人 CRUD 操作和联系人与分析记录关联的后端服务模块
- **Contact（联系人）**：用户创建的追踪对象，具有唯一名称和可选头像，所有分析记录归属于某个联系人
- **Coach_Engine（教练引擎）**：实时聊天教练的后端服务，在微信监听模式下接收对方消息后生成回复建议
- **Style_Analyzer（风格分析器）**：聊天风格分析模块，从聊天记录中提取双方的沟通风格指标
- **Analysis_Record（分析记录）**：数据库中的 analysis_records 表记录，包含聊天文本、分析报告和时间戳
- **WebSocket_Server（WebSocket 服务）**：后端 WebSocket 服务，用于剪贴板监听和微信监听的实时通信
- **DeepSeek_Service（DeepSeek 服务）**：调用 DeepSeek AI API 进行聊天情感分析的后端服务

## 需求

### 需求 1：好感度趋势图

**用户故事：** 作为用户，我想查看某个联系人的好感度随时间变化的趋势折线图，以便直观了解关系是在升温还是降温。

#### 验收标准

1. WHEN 用户打开某个联系人的详情页面，THE Trend_Chart SHALL 以折线图形式展示该联系人所有历史分析记录的好感度百分比随时间的变化趋势
2. THE Trend_Chart SHALL 在 X 轴显示分析时间（日期格式），在 Y 轴显示好感度百分比（0-100）
3. WHEN 用户将鼠标悬停在折线图的数据点上，THE Trend_Chart SHALL 显示该数据点的具体好感度百分比、好感等级和分析时间
4. WHEN 某个联系人的历史分析记录少于 2 条，THE Trend_Chart SHALL 显示提示文案"分析记录不足，至少需要 2 次分析才能生成趋势图"
5. THE Trend_Chart SHALL 使用与现有 UI 一致的毛玻璃卡片风格和紫色渐变配色
6. WHEN 新的分析结果生成后用户查看趋势图，THE Trend_Chart SHALL 包含最新的分析数据点

### 需求 2：多对象管理

**用户故事：** 作为用户，我想为不同的聊天对象分别创建联系人档案，以便独立追踪每个人的好感度历史和趋势。

#### 验收标准

1. THE System SHALL 在导航栏中新增"联系人"入口，点击后进入联系人列表页面
2. WHEN 用户点击"新建联系人"按钮，THE Contact_Manager SHALL 允许用户输入联系人名称（必填）和备注（选填）来创建新联系人
3. THE Contact_Manager SHALL 确保同一用户下联系人名称唯一，不允许创建重名联系人
4. WHEN 用户提交聊天记录进行分析时，THE System SHALL 允许用户选择将该分析记录关联到某个已有联系人
5. WHEN 用户未选择联系人直接分析，THE System SHALL 将该分析记录标记为"未分类"
6. WHEN 用户在联系人列表中点击某个联系人，THE System SHALL 展示该联系人的专属页面，包含好感度趋势图和该联系人的所有历史分析记录
7. WHEN 用户删除某个联系人，THE Contact_Manager SHALL 删除该联系人记录，并将其关联的分析记录标记为"未分类"
8. THE Contact_Manager SHALL 在联系人列表中显示每个联系人的最新好感度百分比和最近一次分析时间
9. WHEN 用户在微信监听模式下输入监听对象昵称，THE System SHALL 自动将该昵称匹配到已有联系人，若不存在则自动创建新联系人
10. THE System SHALL 提供 REST API 端点：GET /api/contacts（列表）、POST /api/contacts（创建）、GET /api/contacts/:id（详情含历史）、DELETE /api/contacts/:id（删除）

### 需求 3：实时聊天教练

**用户故事：** 作为用户，我想在微信监听模式下，每当对方发来新消息时实时收到 AI 生成的回复建议，以便知道"现在应该怎么回"。

#### 验收标准

1. WHEN 微信监听模式检测到对方发来新消息，THE Coach_Engine SHALL 在 10 秒内通过 WebSocket 向前端推送针对该消息的回复建议
2. THE Coach_Engine SHALL 结合最近的聊天上下文（最多最近 20 条消息）生成 2-3 条具体的回复建议
3. THE Coach_Engine SHALL 为每条回复建议附带简短的策略说明，解释为什么推荐这样回复
4. WHEN 前端收到回复建议，THE System SHALL 在微信监听页面以醒目的卡片形式展示建议，并提供一键复制功能
5. WHILE 微信监听模式处于活跃状态，THE Coach_Engine SHALL 对每条对方新消息独立生成回复建议
6. IF DeepSeek API 调用失败，THEN THE Coach_Engine SHALL 向前端推送错误提示"AI 教练暂时不可用，请稍后重试"
7. THE Coach_Engine SHALL 使用独立的 DeepSeek API 提示词，专注于生成自然、有策略的回复建议，而非完整的情感分析报告
8. WHEN 用户点击某条回复建议的复制按钮，THE System SHALL 将该回复文本复制到系统剪贴板

### 需求 4：聊天风格分析

**用户故事：** 作为用户，我想在分析结果中看到双方的聊天风格对比（如谁更主动、谁话多、回复速度对比等），以便获得更立体的关系画像。

#### 验收标准

1. WHEN 分析完成后展示结果，THE Style_Analyzer SHALL 在分析报告中新增"聊天风格分析"板块
2. THE Style_Analyzer SHALL 分析并展示以下风格指标：双方消息数量对比、双方平均消息长度对比、话题发起比例（谁更常先开口）、表情符号使用频率对比
3. THE Style_Analyzer SHALL 以可视化图表（柱状图或对比条形图）展示双方的风格指标对比
4. THE Style_Analyzer SHALL 基于风格指标生成一段自然语言的"关系画像"总结（50-100 字），描述双方的互动模式特征
5. THE Style_Analyzer SHALL 将风格分析结果作为 AnalysisReport 的一部分存储到数据库，以便在历史记录详情中查看
6. WHEN 聊天记录中仅包含单方消息，THE Style_Analyzer SHALL 跳过风格对比分析，仅展示可用方的风格数据并提示"缺少对方消息，无法生成完整风格对比"
7. THE Style_Analyzer SHALL 在 DeepSeek AI 分析和本地规则引擎分析中均可用
