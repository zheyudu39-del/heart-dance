# 实现计划：聊天情感分析工具 (Chat Sentiment Analyzer)

## 概述

基于 TypeScript 实现聊天情感分析工具，采用管道式架构依次实现消息解析、五维度分析、加权评分和策略生成四个核心模块，最终组装为完整的分析流程。使用 Vitest 作为测试框架，fast-check 作为属性测试库。

## 任务

- [x] 1. 项目初始化与核心类型定义
  - [x] 1.1 初始化 TypeScript 项目，安装依赖（vitest、fast-check、dayjs）
    - 创建 `tsconfig.json`、`package.json`
    - 安装 vitest、fast-check、dayjs 等依赖
    - 创建 `src/` 目录结构
  - [x] 1.2 定义核心类型与接口
    - 在 `src/types.ts` 中定义 `Message`、`SenderType`、`DimensionScores`、`FavorabilityLevel`、`AnalysisReport`、`Strategy` 等类型
    - 定义自定义错误类型：`EmptyInputError`、`ParseError`、`InsufficientDataError`
    - _需求: 1.1, 1.2, 1.3, 7.1, 8.1-8.5, 10.1, 11.1-11.3_

- [x] 2. 实现消息解析器 (MessageParser)
  - [x] 2.1 实现 `MessageParser.parse()` 方法
    - 在 `src/message-parser.ts` 中实现消息解析逻辑
    - 解析 `[用户/对方] HH:mm 内容` 格式的聊天记录
    - 提取 sender、timestamp、content、wordCount、hasEmoji、hasQuestionMark 属性
    - 输出按时间戳升序排列的消息列表
    - _需求: 1.1, 1.2, 1.3, 11.1, 11.2, 11.3_
  - [x] 2.2 实现消息解析器的错误处理
    - 空输入抛出 `EmptyInputError`
    - 格式不匹配抛出 `ParseError`
    - 仅单方消息抛出 `InsufficientDataError`
    - _需求: 1.4, 1.5, 1.6_
  - [ ]* 2.3 编写属性测试：消息解析属性完整性
    - **Property 8: 消息解析属性完整性**
    - **验证: 需求 1.2, 1.3, 11.1, 11.2, 11.3**
  - [ ]* 2.4 编写属性测试：解析后消息时间戳有序性
    - **Property 9: 解析后消息时间戳有序性**
    - **验证: 需求 1.1**
  - [ ]* 2.5 编写属性测试：非法输入错误处理
    - **Property 10: 非法输入错误处理**
    - **验证: 需求 1.5**

- [x] 3. 检查点 - 消息解析器验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 4. 实现维度分析引擎 (DimensionAnalyzer)
  - [x] 4.1 实现回复热情度分析 `analyzeEnthusiasm()`
    - 在 `src/dimension-analyzer.ts` 中实现
    - 实现字数分数（满分3）、回复速度分数（满分1.5）、一致性分数（满分1.5）、语气分数（满分2）、感叹号分数（满分2）
    - 实现 `findReplyPairs()` 辅助函数用于计算回复时间间隔
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x] 4.2 实现主动程度分析 `analyzeInitiative()`
    - 实现 `splitIntoConversations()` 辅助函数（30分钟阈值）
    - 实现发起比例分数（满分3）、平衡度分数（满分1）、提问分数（满分3）、连续消息分数（满分3）
    - 实现 `countConsecutiveMessages()` 辅助函数
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - [x] 4.3 实现关心程度分析 `analyzeCaring()`
    - 实现关心类关键词匹配（满分4）
    - 实现追问行为检测 `countFollowUpQuestions()`（满分3）
    - 实现话题回溯检测 `countTopicCallbacks()`（满分3）
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 4.4 实现暧昧亲密程度分析 `analyzeIntimacy()`
    - 实现亲密称呼词匹配（满分4）
    - 实现专属昵称检测 `detectExclusiveNickname()`（满分3）
    - 实现未来导向关键词匹配（满分3）
    - _需求: 5.1, 5.2, 5.3, 5.4, 5.5_
  - [x] 4.5 实现情绪积极度分析 `analyzePositivity()`
    - 实现正面情绪词匹配（满分4）
    - 实现负面敷衍词反向评分（满分3）
    - 实现积极表情符号检测 `countPositiveEmojis()`（满分3）
    - _需求: 6.1, 6.2, 6.3, 6.4, 6.5_
  - [x] 4.6 实现 `DimensionAnalyzer.analyze()` 主方法
    - 聚合五个维度分析结果，返回 `DimensionScores`
    - _需求: 2.6, 3.5, 4.4, 5.4, 6.4, 11.4_
  - [ ]* 4.7 编写属性测试：维度分数范围不变量
    - **Property 1: 维度分数范围不变量**
    - **验证: 需求 2.6, 3.5, 4.4, 5.4, 6.4, 11.4**

- [x] 5. 检查点 - 维度分析引擎验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 6. 实现评分计算器 (ScoreCalculator)
  - [x] 6.1 实现 `calculateWeightedScore()` 和 `determineFavorabilityLevel()`
    - 在 `src/score-calculator.ts` 中实现
    - 加权公式：(enthusiasm×0.30 + initiative×0.25 + caring×0.20 + intimacy×0.15 + positivity×0.10) × 10
    - 等级判定：0-20 VERY_COLD, 21-40 NORMAL_FRIEND, 41-60 SLIGHT_INTEREST, 61-80 OBVIOUS_LIKE, 81-100 DEEP_AMBIGUITY
    - _需求: 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_
  - [ ]* 6.2 编写属性测试：加权公式正确性
    - **Property 2: 加权公式正确性**
    - **验证: 需求 7.3**
  - [ ]* 6.3 编写属性测试：好感度百分比范围不变量
    - **Property 3: 好感度百分比范围不变量**
    - **验证: 需求 7.4, 11.5**
  - [ ]* 6.4 编写属性测试：等级判定正确性
    - **Property 4: 等级判定正确性**
    - **验证: 需求 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 10.2**
  - [ ]* 6.5 编写属性测试：等级单调性
    - **Property 5: 等级单调性**
    - **验证: 需求 8.1, 8.2, 8.3, 8.4, 8.5**

- [x] 7. 实现策略生成器 (StrategyGenerator)
  - [x] 7.1 实现 `generateStrategy()` 和 `generateSuggestedReplies()`
    - 在 `src/strategy-generator.ts` 中实现
    - 根据五个等级生成对应策略（summary、dos、donts）
    - 根据最低维度分数补充针对性建议
    - 生成至少一条推荐回复话术
    - _需求: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_
  - [ ]* 7.2 编写属性测试：策略完整性
    - **Property 6: 策略完整性**
    - **验证: 需求 9.1, 9.8, 10.4**
  - [ ]* 7.3 编写属性测试：薄弱维度针对性建议
    - **Property 11: 薄弱维度针对性建议**
    - **验证: 需求 9.7**

- [x] 8. 检查点 - 评分与策略模块验证
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 9. 组装主分析流程与报告输出
  - [x] 9.1 实现主分析函数 `analyzeChatSentiment()`
    - 在 `src/analyzer.ts` 中实现完整管道流程
    - 串联 MessageParser → DimensionAnalyzer → ScoreCalculator → StrategyGenerator
    - 生成态度分析文字描述
    - 组装完整的 `AnalysisReport`
    - 对方消息少于 3 条时附带样本量不足警告
    - _需求: 10.1, 10.2, 10.3, 10.4, 11.6, 12.2, 13.1, 13.2_
  - [ ]* 9.2 编写属性测试：分析幂等性
    - **Property 7: 分析幂等性**
    - **验证: 需求 12.1**
  - [ ]* 9.3 编写集成测试
    - 测试典型热情对话场景（预期 OBVIOUS_LIKE 或 DEEP_AMBIGUITY）
    - 测试冷淡对话场景（预期 VERY_COLD）
    - 测试边界情况（最少消息数、单条对方消息）
    - _需求: 10.1, 10.2, 11.6_

- [x] 10. 最终检查点 - 全部测试通过
  - 确保所有测试通过，如有问题请向用户确认。

## 备注

- 标记 `*` 的任务为可选任务，可跳过以加快 MVP 进度
- 每个任务引用了具体的需求编号以确保可追溯性
- 检查点任务确保增量验证
- 属性测试验证系统的通用正确性属性
- 单元测试验证具体示例和边界情况
 