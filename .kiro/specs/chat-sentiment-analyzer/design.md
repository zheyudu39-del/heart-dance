# 设计文档：聊天情感分析工具 (Chat Sentiment Analyzer)

## 概述

聊天情感分析工具是一个用于分析两人之间聊天记录的系统，通过五个维度（回复热情度、主动程度、关心程度、暧昧亲密程度、情绪积极度）评估对方的情感倾向和好感度。系统接收结构化的聊天记录作为输入，经过多维度加权评分后，输出好感度百分比、等级判定、态度分析以及针对性的聊天策略和推荐回复话术。

该工具的核心价值在于将主观的聊天感受量化为客观的数据指标，帮助用户更好地理解对方的情感态度，并提供可操作的社交建议。系统采用模块化设计，将消息解析、维度评分、加权计算和策略生成分离为独立组件，便于扩展和维护。

## 心理学研究基础

本工具的五个分析维度及其权重设定，基于以下心理学和传播学领域的学术研究成果：

### 1. 回复时间与响应模式（支撑"回复热情度"维度，权重30%）

研究表明，回复时间的一致性比绝对速度更能预测关系兴趣。心理学家 Katherine Hertlein 指出，一旦双方建立了某种回复节奏，如果一方放慢速度，会被解读为兴趣下降。98%的人对短信回复时间有明确的心理预期。关键指标不是"回复快不快"，而是"回复节奏是否稳定、是否对等"。([来源](https://www.mosaicchats.com/blog/does-he-like-me-text-analysis))

研究还发现，在短时间窗口内持续的对话往往维持更高的互动参与度，傍晚时段发送的消息通常获得更快的回复。([来源](https://www.marketwatch.com/press-release/romanceast-study-reveals-the-impact-of-message-timing-on-response-rate-f0404265))

Content was rephrased for compliance with licensing restrictions.

### 2. 表情符号使用与情感投入（支撑"情绪积极度"和"暧昧亲密程度"维度）

发表在 PLOS ONE 上的研究发现，在约会对象之间使用表情符号与维持第一次约会后的联系显著相关，并且与过去一年中更多的浪漫和亲密互动相关联。表情符号在数字通信中充当情感信号，被接收者解读为情感投入和回应性的标志。([来源](https://www.researchgate.net/publication/335198501_Worth_a_thousand_interpersonal_words_Emoji_as_affective_signals_for_relationship-oriented_digital_communication))

2024年发表在 PLOS ONE 上的另一项研究（样本量320+人）发现，较高的情商与更频繁的表情符号使用相关，而回避型依恋风格的人在与约会/恋爱对象互动时倾向于减少表情符号使用。这意味着表情符号使用频率可以作为情感开放度和关系投入度的间接指标。([来源](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0308880))

关于表情符号的互惠使用研究（Journal of Social and Personal Relationships, 2024）发现，双方匹配的表情符号使用模式与感知到的回应性和关系满意度正相关。([来源](https://www.mosaicchats.com/blog/does-he-like-me-text-analysis))

Content was rephrased for compliance with licensing restrictions.

### 3. 提问频率与好奇心投入（支撑"主动程度"和"关心程度"维度）

研究表明，文字对话中提问的频率和深度与关系兴趣和满意度正相关。速配约会研究发现，提问和展示真诚好奇心是预测双方浪漫兴趣的最强指标之一。关键区分在于：追问式问题（follow-up questions）比表面问题更能体现关注度——它们表明对方在认真倾听并记住了之前的内容。([来源](https://www.mosaicchats.com/blog/does-he-like-me-text-analysis))

Content was rephrased for compliance with licensing restrictions.

### 4. 对话发起平衡度（支撑"主动程度"维度，权重25%）

Computers in Human Behavior（2017）上发表的研究发现，感知到的发起联系频率相似性与关系满意度之间存在最强的正相关。当双方以相近的频率发起对话时，表明双方投入程度相当。如果总是一方发起对话，这是投入不平衡的明确信号。([来源](https://www.mosaicchats.com/blog/does-he-like-me-text-analysis))

Content was rephrased for compliance with licensing restrictions.

### 5. 消息长度与内容质量（支撑"回复热情度"维度）

Computers in Human Behavior（2015）上的研究表明，发送积极、用心的短信能提升关系满意度。消息质量的关键不在于是否写长篇大论，而在于消息是否体现了思考、努力和对对方分享内容的真诚参与。匹配对方的消息长度和风格与关系满意度和感知兼容性正相关。([来源](https://www.mosaicchats.com/blog/does-he-like-me-text-analysis))

Content was rephrased for compliance with licensing restrictions.

### 6. 兴趣丧失的行为信号（支撑反向指标设计）

综合研究识别出7个关键的兴趣丧失信号：回复变短、回复时间变长、表情符号和感叹号减少、不再主动发起对话、单字回复、回避未来计划、对分享的媒体内容参与度下降。这些信号为我们的"负面/敷衍词检测"和"回复趋势分析"提供了学术依据。([来源](https://www.mosaicchats.com/blog/signs-losing-interest-texting))

Content was rephrased for compliance with licensing restrictions.

### 7. 未来导向语言（支撑"暧昧亲密程度"维度）

多项研究表明，真正感兴趣的人在消息中会使用面向未来的语言，如提出计划、表达对对方想法和经历的好奇。这种"未来导向语言"（如"下次"、"一起"、"我们"）是关系深化意愿的可靠指标。([来源](https://www.personalityspark.com/what-does-it-mean-if-a-guy-randomly-texts-you/))

Content was rephrased for compliance with licensing restrictions.

### 权重设定依据

基于上述研究，我们的权重分配逻辑如下：
- **回复热情度 30%**：回复模式（时间、长度、质量）是研究中最一致、最可量化的兴趣预测指标
- **主动程度 25%**：对话发起平衡度被研究证实与关系满意度有最强相关性
- **关心程度 20%**：追问行为和记忆细节是好奇心投入的核心体现
- **暧昧亲密程度 15%**：亲密语言和未来导向表达是关系深化的信号，但受文化和个人风格影响较大
- **情绪积极度 10%**：表情符号和积极词汇是辅助指标，受个人习惯影响最大

## 架构

系统采用管道式架构，聊天记录依次经过解析、分析、评分和策略生成四个阶段。

```mermaid
graph TD
    A[聊天记录输入] --> B[消息解析器<br/>MessageParser]
    B --> C[维度分析引擎<br/>DimensionAnalyzer]
    C --> D[评分计算器<br/>ScoreCalculator]
    D --> E[策略生成器<br/>StrategyGenerator]
    E --> F[分析报告输出]

    C --> C1[回复热情度分析]
    C --> C2[主动程度分析]
    C --> C3[关心程度分析]
    C --> C4[暧昧亲密程度分析]
    C --> C5[情绪积极度分析]
```

## 时序图

### 主流程时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as MessageParser
    participant A as DimensionAnalyzer
    participant S as ScoreCalculator
    participant G as StrategyGenerator

    U->>P: 提交聊天记录(rawMessages)
    P->>P: 解析并标记消息归属
    P->>A: 结构化消息列表(messages)
    A->>A: 逐维度分析消息特征
    A-->>S: 五维度原始分数(dimensionScores)
    S->>S: 加权计算总分
    S-->>G: 好感度百分比 + 等级(favorability)
    G->>G: 匹配策略和话术
    G-->>U: 完整分析报告(AnalysisReport)
```

### 维度分析时序图

```mermaid
sequenceDiagram
    participant A as DimensionAnalyzer
    participant D1 as 热情度分析
    participant D2 as 主动程度分析
    participant D3 as 关心程度分析
    participant D4 as 暧昧亲密分析
    participant D5 as 情绪积极度分析

    A->>D1: 分析回复速度、长度、语气词
    A->>D2: 分析发起话题频率、提问率
    A->>D3: 分析关心类词汇、追问行为
    A->>D4: 分析亲密称呼、暧昧表达
    A->>D5: 分析正面情绪词、表情符号
    D1-->>A: 热情度分数(0-10)
    D2-->>A: 主动程度分数(0-10)
    D3-->>A: 关心程度分数(0-10)
    D4-->>A: 暧昧亲密分数(0-10)
    D5-->>A: 情绪积极度分数(0-10)
```

## 组件与接口

### 组件1：消息解析器 (MessageParser)

**职责**：将原始聊天记录解析为结构化消息列表，区分用户和对方的消息。

```pascal
INTERFACE MessageParser
  PROCEDURE parse(rawInput: String): MessageList
  PROCEDURE identifySender(message: RawMessage): SenderType
  PROCEDURE extractTimestamp(message: RawMessage): Timestamp
END INTERFACE
```

**职责清单**：
- 解析原始聊天文本为结构化消息对象
- 识别每条消息的发送者（用户/对方）
- 提取时间戳信息用于回复间隔计算
- 处理表情符号、图片占位符等特殊内容

### 组件2：维度分析引擎 (DimensionAnalyzer)

**职责**：对结构化消息进行五个维度的独立分析，输出各维度原始分数。

```pascal
INTERFACE DimensionAnalyzer
  PROCEDURE analyze(messages: MessageList): DimensionScores
  PROCEDURE analyzeEnthusiasm(messages: MessageList): Score
  PROCEDURE analyzeInitiative(messages: MessageList): Score
  PROCEDURE analyzeCaring(messages: MessageList): Score
  PROCEDURE analyzeIntimacy(messages: MessageList): Score
  PROCEDURE analyzePositivity(messages: MessageList): Score
END INTERFACE
```

**职责清单**：
- 分析对方消息的回复热情度（回复速度、消息长度、语气词使用）
- 分析对方的主动程度（主动发起话题频率、提问比例）
- 分析对方的关心程度（关心类词汇频率、追问行为）
- 分析暧昧亲密程度（亲密称呼、暧昧表达、专属昵称）
- 分析情绪积极度（正面情绪词、表情符号、感叹号使用）

### 组件3：评分计算器 (ScoreCalculator)

**职责**：根据五维度分数和权重计算加权总分，转换为好感度百分比和等级。

```pascal
INTERFACE ScoreCalculator
  PROCEDURE calculateWeightedScore(scores: DimensionScores): Percentage
  PROCEDURE determineFavorabilityLevel(percentage: Percentage): FavorabilityLevel
END INTERFACE
```

### 组件4：策略生成器 (StrategyGenerator)

**职责**：根据好感度等级和维度分析结果，生成聊天策略和推荐话术。

```pascal
INTERFACE StrategyGenerator
  PROCEDURE generateStrategy(level: FavorabilityLevel, scores: DimensionScores): Strategy
  PROCEDURE generateSuggestedReplies(level: FavorabilityLevel, context: MessageList): ReplyList
END INTERFACE
```

## 数据模型

### 消息 (Message)

```pascal
STRUCTURE Message
  id: Integer
  sender: SenderType          -- USER 或 TARGET（对方）
  content: String             -- 消息文本内容
  timestamp: Timestamp        -- 发送时间
  hasEmoji: Boolean           -- 是否包含表情符号
  hasQuestionMark: Boolean    -- 是否包含问号
  wordCount: Integer          -- 字数
END STRUCTURE

ENUMERATION SenderType
  USER      -- 用户自己
  TARGET    -- 分析对象（对方）
END ENUMERATION
```

**验证规则**：
- content 不能为空字符串
- sender 必须为 USER 或 TARGET
- timestamp 必须为有效时间

### 维度分数 (DimensionScores)

```pascal
STRUCTURE DimensionScores
  enthusiasm: Score       -- 回复热情度 (0-10)，权重 30%
  initiative: Score       -- 主动程度 (0-10)，权重 25%
  caring: Score           -- 关心程度 (0-10)，权重 20%
  intimacy: Score         -- 暧昧亲密程度 (0-10)，权重 15%
  positivity: Score       -- 情绪积极度 (0-10)，权重 10%
END STRUCTURE

-- Score 为 0 到 10 之间的浮点数
```

**验证规则**：
- 每个维度分数必须在 [0, 10] 范围内
- 所有维度必须有值（不可为空）

### 好感度等级 (FavorabilityLevel)

```pascal
ENUMERATION FavorabilityLevel
  VERY_COLD         -- 非常冷淡 (0% - 20%)
  NORMAL_FRIEND     -- 普通朋友 (21% - 40%)
  SLIGHT_INTEREST   -- 有点好感 (41% - 60%)
  OBVIOUS_LIKE      -- 明显喜欢 (61% - 80%)
  DEEP_AMBIGUITY    -- 深度暧昧 (81% - 100%)
END ENUMERATION
```

### 分析报告 (AnalysisReport)

```pascal
STRUCTURE AnalysisReport
  favorabilityPercentage: Percentage    -- 好感度百分比 (0-100)
  level: FavorabilityLevel              -- 好感度等级
  dimensionScores: DimensionScores      -- 各维度详细分数
  attitudeAnalysis: String              -- 态度分析文字描述
  strategy: Strategy                    -- 聊天策略
  suggestedReplies: ReplyList           -- 推荐回复话术列表
END STRUCTURE

STRUCTURE Strategy
  summary: String                       -- 策略概要
  dos: StringList                       -- 建议做的事
  donts: StringList                     -- 建议避免的事
END STRUCTURE
```


## 算法伪代码

### 主处理算法

```pascal
ALGORITHM analyzeChatSentiment(rawInput)
INPUT: rawInput 为原始聊天记录字符串
OUTPUT: report 为 AnalysisReport 类型

BEGIN
  -- 前置条件：rawInput 非空且包含至少两条消息
  ASSERT rawInput IS NOT EMPTY

  -- 第1步：解析消息
  messages ← MessageParser.parse(rawInput)
  ASSERT LENGTH(messages) >= 2

  -- 分离用户消息和对方消息
  userMessages ← FILTER messages WHERE sender = USER
  targetMessages ← FILTER messages WHERE sender = TARGET

  ASSERT LENGTH(targetMessages) >= 1

  -- 第2步：五维度分析
  scores ← DimensionAnalyzer.analyze(messages)

  -- 第3步：加权计算好感度
  percentage ← ScoreCalculator.calculateWeightedScore(scores)
  level ← ScoreCalculator.determineFavorabilityLevel(percentage)

  -- 第4步：生成策略和话术
  strategy ← StrategyGenerator.generateStrategy(level, scores)
  replies ← StrategyGenerator.generateSuggestedReplies(level, messages)

  -- 第5步：生成态度分析描述
  attitudeAnalysis ← generateAttitudeText(scores, level)

  -- 组装报告
  report ← AnalysisReport(percentage, level, scores, attitudeAnalysis, strategy, replies)

  ASSERT report.favorabilityPercentage >= 0 AND report.favorabilityPercentage <= 100

  RETURN report
END
```

**前置条件**：
- rawInput 非空字符串
- 聊天记录包含至少一条对方消息

**后置条件**：
- 返回完整的 AnalysisReport
- favorabilityPercentage 在 [0, 100] 范围内
- level 与 percentage 对应关系正确

### 回复热情度分析算法 (权重 30%)

```pascal
ALGORITHM analyzeEnthusiasm(messages)
INPUT: messages 为 MessageList
OUTPUT: score 为 Score (0-10)

BEGIN
  targetMessages ← FILTER messages WHERE sender = TARGET
  IF LENGTH(targetMessages) = 0 THEN
    RETURN 0
  END IF

  -- 指标1：平均回复字数（满分3分）
  totalWords ← 0
  FOR EACH msg IN targetMessages DO
    totalWords ← totalWords + msg.wordCount
  END FOR
  avgWords ← totalWords / LENGTH(targetMessages)
  wordScore ← MIN(avgWords / 20, 1.0) * 3.0

  -- 指标2：回复速度与一致性（满分3分，基于消息对的时间间隔）
  -- 心理学研究表明：回复时间的一致性比绝对速度更能预测关系兴趣
  -- 参考：98%的人对回复时间有明确心理预期，节奏变化会被解读为兴趣变化
  replyPairs ← findReplyPairs(messages)
  IF LENGTH(replyPairs) > 0 THEN
    totalInterval ← 0
    intervals ← []
    FOR EACH pair IN replyPairs DO
      interval ← pair.reply.timestamp - pair.original.timestamp
      totalInterval ← totalInterval + interval
      APPEND interval TO intervals
    END FOR
    avgInterval ← totalInterval / LENGTH(replyPairs)

    -- 子指标2a：平均回复速度（满分1.5分）
    -- 5分钟内满分，超过2小时为0分
    rawSpeedScore ← MAX(0, (1.0 - avgInterval / 7200)) * 1.5

    -- 子指标2b：回复时间一致性（满分1.5分）
    -- 标准差越小说明回复节奏越稳定，一致性越高
    variance ← VARIANCE(intervals)
    stdDev ← SQRT(variance)
    coeffOfVariation ← IF avgInterval > 0 THEN stdDev / avgInterval ELSE 0
    -- 变异系数 < 0.3 为高一致性，> 1.0 为低一致性
    consistencyScore ← MAX(0, (1.0 - coeffOfVariation / 1.0)) * 1.5

    speedScore ← rawSpeedScore + consistencyScore
  ELSE
    speedScore ← 1.5
  END IF

  -- 指标3：语气词和表情使用频率（满分2分）
  emojiCount ← COUNT targetMessages WHERE hasEmoji = TRUE
  emojiRatio ← emojiCount / LENGTH(targetMessages)
  toneScore ← MIN(emojiRatio / 0.5, 1.0) * 2.0

  -- 指标4：感叹号使用频率（满分2分）
  exclamationCount ← 0
  FOR EACH msg IN targetMessages DO
    exclamationCount ← exclamationCount + countChar(msg.content, '!')
  END FOR
  exclamationRatio ← exclamationCount / LENGTH(targetMessages)
  exclamationScore ← MIN(exclamationRatio / 0.3, 1.0) * 2.0

  score ← wordScore + speedScore + toneScore + exclamationScore
  ASSERT score >= 0 AND score <= 10

  RETURN score
END
```

**前置条件**：
- messages 为有效的消息列表
- 消息按时间戳排序

**后置条件**：
- 返回值在 [0, 10] 范围内
- 各子指标分数之和等于总分

**循环不变量**：
- totalWords 始终为已遍历消息字数之和
- emojiCount 始终为已遍历消息中含表情消息的数量

### 主动程度分析算法 (权重 25%)

```pascal
ALGORITHM analyzeInitiative(messages)
INPUT: messages 为 MessageList
OUTPUT: score 为 Score (0-10)

BEGIN
  targetMessages ← FILTER messages WHERE sender = TARGET

  IF LENGTH(targetMessages) = 0 THEN
    RETURN 0
  END IF

  -- 指标1：主动发起对话的比例（满分3分）
  -- 心理学研究表明：感知到的发起联系频率相似性与关系满意度有最强正相关
  conversations ← splitIntoConversations(messages, THRESHOLD_30_MIN)
  initiatedByTarget ← 0
  FOR EACH conv IN conversations DO
    IF conv.firstMessage.sender = TARGET THEN
      initiatedByTarget ← initiatedByTarget + 1
    END IF
  END FOR
  initiateRatio ← initiatedByTarget / LENGTH(conversations)
  initiateScore ← initiateRatio * 3.0

  -- 指标2：发起对话的平衡度/互惠性（满分1分）
  -- 研究发现双方发起频率越接近，关系满意度越高
  initiatedByUser ← LENGTH(conversations) - initiatedByTarget
  IF LENGTH(conversations) > 0 THEN
    balanceRatio ← MIN(initiatedByTarget, initiatedByUser) / MAX(initiatedByTarget, initiatedByUser, 1)
    -- balanceRatio 接近1.0表示高度平衡
    balanceScore ← balanceRatio * 1.0
  ELSE
    balanceScore ← 0
  END IF

  -- 指标2：提问比例（满分3分）
  questionCount ← COUNT targetMessages WHERE hasQuestionMark = TRUE
  questionRatio ← questionCount / LENGTH(targetMessages)
  questionScore ← MIN(questionRatio / 0.4, 1.0) * 3.0

  -- 指标3：连续发送多条消息的频率（满分3分）
  consecutiveCount ← countConsecutiveMessages(messages, TARGET)
  consecutiveRatio ← consecutiveCount / LENGTH(targetMessages)
  consecutiveScore ← MIN(consecutiveRatio / 0.3, 1.0) * 3.0

  score ← initiateScore + balanceScore + questionScore + consecutiveScore
  ASSERT score >= 0 AND score <= 10

  RETURN score
END
```

**前置条件**：
- messages 按时间戳排序
- THRESHOLD_30_MIN = 1800 秒

**后置条件**：
- 返回值在 [0, 10] 范围内

### 关心程度分析算法 (权重 20%)

```pascal
ALGORITHM analyzeCaring(messages)
INPUT: messages 为 MessageList
OUTPUT: score 为 Score (0-10)

BEGIN
  targetMessages ← FILTER messages WHERE sender = TARGET

  IF LENGTH(targetMessages) = 0 THEN
    RETURN 0
  END IF

  -- 关心类关键词库
  caringKeywords ← ["吃了吗", "注意身体", "早点休息", "天气", "小心",
                     "别熬夜", "多喝水", "照顾好自己", "怎么了", "还好吗",
                     "没事吧", "好点了吗", "累不累", "辛苦了", "加油"]

  -- 指标1：关心类词汇出现频率（满分4分）
  caringCount ← 0
  FOR EACH msg IN targetMessages DO
    FOR EACH keyword IN caringKeywords DO
      IF msg.content CONTAINS keyword THEN
        caringCount ← caringCount + 1
        EXIT INNER LOOP
      END IF
    END FOR
  END FOR
  caringRatio ← caringCount / LENGTH(targetMessages)
  keywordScore ← MIN(caringRatio / 0.2, 1.0) * 4.0

  -- 指标2：追问行为（对用户状态的跟进）（满分3分）
  followUpCount ← countFollowUpQuestions(messages, TARGET)
  followUpRatio ← followUpCount / LENGTH(targetMessages)
  followUpScore ← MIN(followUpRatio / 0.15, 1.0) * 3.0

  -- 指标3：记忆之前话题并提及（满分3分）
  callbackCount ← countTopicCallbacks(messages, TARGET)
  callbackScore ← MIN(callbackCount / 3.0, 1.0) * 3.0

  score ← keywordScore + followUpScore + callbackScore
  ASSERT score >= 0 AND score <= 10

  RETURN score
END
```

**前置条件**：
- messages 按时间戳排序
- caringKeywords 关键词库已初始化

**后置条件**：
- 返回值在 [0, 10] 范围内

### 暧昧亲密程度分析算法 (权重 15%)

```pascal
ALGORITHM analyzeIntimacy(messages)
INPUT: messages 为 MessageList
OUTPUT: score 为 Score (0-10)

BEGIN
  targetMessages ← FILTER messages WHERE sender = TARGET

  IF LENGTH(targetMessages) = 0 THEN
    RETURN 0
  END IF

  -- 亲密称呼词库
  intimateTerms ← ["亲", "宝", "亲爱的", "小可爱", "笨蛋",
                    "傻瓜", "想你", "想见你", "抱抱", "么么"]

  -- 指标1：亲密称呼使用频率（满分4分）
  intimateCount ← 0
  FOR EACH msg IN targetMessages DO
    FOR EACH term IN intimateTerms DO
      IF msg.content CONTAINS term THEN
        intimateCount ← intimateCount + 1
        EXIT INNER LOOP
      END IF
    END FOR
  END FOR
  intimateRatio ← intimateCount / LENGTH(targetMessages)
  termScore ← MIN(intimateRatio / 0.15, 1.0) * 4.0

  -- 指标2：专属昵称使用（满分3分）
  hasNickname ← detectExclusiveNickname(targetMessages)
  nicknameScore ← IF hasNickname THEN 3.0 ELSE 0.0

  -- 指标3：暧昧话题和未来规划提及（满分3分）
  -- 心理学研究表明：面向未来的语言是关系深化意愿的可靠指标
  -- 真正感兴趣的人会在消息中提出计划、表达对共同未来的期待
  futureKeywords ← ["以后", "下次", "一起", "我们", "将来"]
  futureCount ← 0
  FOR EACH msg IN targetMessages DO
    FOR EACH keyword IN futureKeywords DO
      IF msg.content CONTAINS keyword THEN
        futureCount ← futureCount + 1
        EXIT INNER LOOP
      END IF
    END FOR
  END FOR
  futureRatio ← futureCount / LENGTH(targetMessages)
  futureScore ← MIN(futureRatio / 0.1, 1.0) * 3.0

  score ← termScore + nicknameScore + futureScore
  ASSERT score >= 0 AND score <= 10

  RETURN score
END
```

**前置条件**：
- messages 按时间戳排序

**后置条件**：
- 返回值在 [0, 10] 范围内

### 情绪积极度分析算法 (权重 10%)

```pascal
ALGORITHM analyzePositivity(messages)
INPUT: messages 为 MessageList
OUTPUT: score 为 Score (0-10)

BEGIN
  targetMessages ← FILTER messages WHERE sender = TARGET

  IF LENGTH(targetMessages) = 0 THEN
    RETURN 0
  END IF

  positiveKeywords ← ["哈哈", "开心", "喜欢", "好的", "没问题",
                       "太好了", "棒", "赞", "可以", "好呀", "嗯嗯"]
  negativeKeywords ← ["算了", "随便", "无所谓", "哦", "嗯", "好吧", "再说"]

  -- 指标1：正面情绪词频率（满分4分）
  positiveCount ← 0
  FOR EACH msg IN targetMessages DO
    FOR EACH keyword IN positiveKeywords DO
      IF msg.content CONTAINS keyword THEN
        positiveCount ← positiveCount + 1
        EXIT INNER LOOP
      END IF
    END FOR
  END FOR
  positiveRatio ← positiveCount / LENGTH(targetMessages)
  positiveScore ← MIN(positiveRatio / 0.4, 1.0) * 4.0

  -- 指标2：负面/敷衍词频率（扣分项，满分3分）
  -- 心理学研究识别的7个兴趣丧失信号中，单字回复和敷衍词是核心指标
  -- 如"嗯"、"哦"、"随便"、"再说"等词汇频繁出现表明参与度下降
  negativeCount ← 0
  FOR EACH msg IN targetMessages DO
    FOR EACH keyword IN negativeKeywords DO
      IF msg.content CONTAINS keyword THEN
        negativeCount ← negativeCount + 1
        EXIT INNER LOOP
      END IF
    END FOR
  END FOR
  negativeRatio ← negativeCount / LENGTH(targetMessages)
  negativeScore ← (1.0 - MIN(negativeRatio / 0.3, 1.0)) * 3.0

  -- 指标3：表情符号积极度（满分3分）
  positiveEmojiCount ← countPositiveEmojis(targetMessages)
  emojiRatio ← positiveEmojiCount / LENGTH(targetMessages)
  emojiScore ← MIN(emojiRatio / 0.3, 1.0) * 3.0

  score ← positiveScore + negativeScore + emojiScore
  ASSERT score >= 0 AND score <= 10

  RETURN score
END
```

**前置条件**：
- messages 按时间戳排序
- 关键词库已初始化

**后置条件**：
- 返回值在 [0, 10] 范围内
- negativeScore 为反向指标（负面词越多分数越低）


### 加权评分计算算法

```pascal
ALGORITHM calculateWeightedScore(scores)
INPUT: scores 为 DimensionScores
OUTPUT: percentage 为 Percentage (0-100)

BEGIN
  ASSERT scores.enthusiasm >= 0 AND scores.enthusiasm <= 10
  ASSERT scores.initiative >= 0 AND scores.initiative <= 10
  ASSERT scores.caring >= 0 AND scores.caring <= 10
  ASSERT scores.intimacy >= 0 AND scores.intimacy <= 10
  ASSERT scores.positivity >= 0 AND scores.positivity <= 10

  -- 权重定义
  WEIGHTS ← {
    enthusiasm: 0.30,
    initiative: 0.25,
    caring: 0.20,
    intimacy: 0.15,
    positivity: 0.10
  }

  -- 加权求和
  weightedSum ← scores.enthusiasm * WEIGHTS.enthusiasm
               + scores.initiative * WEIGHTS.initiative
               + scores.caring * WEIGHTS.caring
               + scores.intimacy * WEIGHTS.intimacy
               + scores.positivity * WEIGHTS.positivity

  -- 转换为百分比 (0-10 映射到 0-100)
  percentage ← weightedSum * 10

  ASSERT percentage >= 0 AND percentage <= 100

  RETURN percentage
END
```

**前置条件**：
- 所有维度分数在 [0, 10] 范围内
- 权重之和等于 1.0 (0.30 + 0.25 + 0.20 + 0.15 + 0.10 = 1.00)

**后置条件**：
- 返回值在 [0, 100] 范围内
- 结果等于各维度分数与对应权重乘积之和再乘以10

**循环不变量**：无循环

### 好感度等级判定算法

```pascal
ALGORITHM determineFavorabilityLevel(percentage)
INPUT: percentage 为 Percentage (0-100)
OUTPUT: level 为 FavorabilityLevel

BEGIN
  ASSERT percentage >= 0 AND percentage <= 100

  IF percentage <= 20 THEN
    RETURN VERY_COLD
  ELSE IF percentage <= 40 THEN
    RETURN NORMAL_FRIEND
  ELSE IF percentage <= 60 THEN
    RETURN SLIGHT_INTEREST
  ELSE IF percentage <= 80 THEN
    RETURN OBVIOUS_LIKE
  ELSE
    RETURN DEEP_AMBIGUITY
  END IF
END
```

**前置条件**：
- percentage 在 [0, 100] 范围内

**后置条件**：
- 返回值为五个等级之一
- 等级与百分比区间严格对应

### 策略生成算法

```pascal
ALGORITHM generateStrategy(level, scores)
INPUT: level 为 FavorabilityLevel, scores 为 DimensionScores
OUTPUT: strategy 为 Strategy

BEGIN
  CASE level OF
    VERY_COLD:
      strategy.summary ← "对方态度冷淡，建议降低聊天频率，寻找共同话题突破口"
      strategy.dos ← ["寻找共同兴趣话题", "发送有趣的内容引起注意", "保持轻松不施压"]
      strategy.donts ← ["频繁发消息", "追问对方为什么不回复", "表达过多情感"]

    NORMAL_FRIEND:
      strategy.summary ← "处于普通朋友阶段，可以适当增加互动深度"
      strategy.dos ← ["分享日常生活", "适当关心对方", "找机会线下见面"]
      strategy.donts ← ["过于热情", "突然表白", "过度解读对方行为"]

    SLIGHT_INTEREST:
      strategy.summary ← "对方有一定好感，可以适度升温关系"
      strategy.dos ← ["增加聊天频率", "分享更私人的话题", "适当展示关心"]
      strategy.donts ← ["操之过急", "忽冷忽热", "过于被动等待"]

    OBVIOUS_LIKE:
      strategy.summary ← "对方明显有好感，可以更直接地表达心意"
      strategy.dos ← ["大胆约见面", "表达自己的感受", "制造专属回忆"]
      strategy.donts ← ["犹豫不决", "故意冷落", "和其他人暧昧"]

    DEEP_AMBIGUITY:
      strategy.summary ← "关系已经很亲密，建议明确关系方向"
      strategy.dos ← ["坦诚沟通感情", "规划未来", "正式确认关系"]
      strategy.donts ← ["继续暧昧不明确", "回避关系话题", "让对方感到不安"]
  END CASE

  -- 根据薄弱维度补充针对性建议
  weakestDimension ← findLowestScore(scores)
  appendDimensionAdvice(strategy, weakestDimension)

  RETURN strategy
END
```

**前置条件**：
- level 为有效的 FavorabilityLevel
- scores 各维度在 [0, 10] 范围内

**后置条件**：
- strategy 包含非空的 summary、dos 和 donts
- 策略内容与等级匹配

## 关键函数规格说明

### 函数1：parse()

```pascal
PROCEDURE parse(rawInput: String): MessageList
```

**前置条件**：
- rawInput 非空字符串
- rawInput 包含可识别的消息分隔格式

**后置条件**：
- 返回按时间戳升序排列的 MessageList
- 每条消息的 sender 已正确标记
- 消息数量 >= 1

### 函数2：analyze()

```pascal
PROCEDURE analyze(messages: MessageList): DimensionScores
```

**前置条件**：
- messages 非空且按时间戳排序
- messages 中至少包含一条 TARGET 消息

**后置条件**：
- 返回的 DimensionScores 中每个维度分数在 [0, 10] 范围内
- 五个维度均已计算

### 函数3：calculateWeightedScore()

```pascal
PROCEDURE calculateWeightedScore(scores: DimensionScores): Percentage
```

**前置条件**：
- scores 中每个维度分数在 [0, 10] 范围内

**后置条件**：
- 返回值在 [0, 100] 范围内
- 返回值 = (enthusiasm×0.30 + initiative×0.25 + caring×0.20 + intimacy×0.15 + positivity×0.10) × 10

### 函数4：generateStrategy()

```pascal
PROCEDURE generateStrategy(level: FavorabilityLevel, scores: DimensionScores): Strategy
```

**前置条件**：
- level 为有效的 FavorabilityLevel 枚举值
- scores 各维度在 [0, 10] 范围内

**后置条件**：
- 返回的 Strategy 包含非空的 summary、dos 和 donts
- 策略内容与好感度等级对应

## 示例用法

```pascal
-- 示例1：基本使用流程
SEQUENCE
  rawInput ← "
    [用户] 14:00 你在干嘛呀
    [对方] 14:02 在看电影呢～你呢？😊
    [用户] 14:03 我在加班...
    [对方] 14:03 辛苦啦！别太累了，注意身体哦
    [对方] 14:04 加完班要好好休息！
    [用户] 14:10 嗯嗯 谢谢关心
    [对方] 14:10 嗯嗯，下次一起看电影呀
  "

  report ← analyzeChatSentiment(rawInput)

  -- 预期输出：
  -- report.favorabilityPercentage ≈ 72%
  -- report.level = OBVIOUS_LIKE
  -- report.dimensionScores.enthusiasm ≈ 8.0 (回复快、字数多、有表情)
  -- report.dimensionScores.initiative ≈ 7.0 (主动追加消息、提问)
  -- report.dimensionScores.caring ≈ 8.5 (关心身体、叮嘱休息)
  -- report.dimensionScores.intimacy ≈ 6.0 (提议一起看电影)
  -- report.dimensionScores.positivity ≈ 7.5 (积极表情、感叹号)
END SEQUENCE

-- 示例2：冷淡对话
SEQUENCE
  rawInput ← "
    [用户] 10:00 早上好
    [对方] 12:30 嗯
    [用户] 12:35 中午吃什么
    [对方] 15:00 随便
    [用户] 15:05 晚上一起吃饭？
    [对方] 18:00 再说吧
  "

  report ← analyzeChatSentiment(rawInput)

  -- 预期输出：
  -- report.favorabilityPercentage ≈ 12%
  -- report.level = VERY_COLD
  -- report.strategy.summary 包含 "降低聊天频率"
END SEQUENCE

-- 示例3：错误处理
SEQUENCE
  rawInput ← ""
  TRY
    report ← analyzeChatSentiment(rawInput)
  CATCH EmptyInputError
    DISPLAY "请输入有效的聊天记录"
  END TRY
END SEQUENCE
```

## 正确性属性

*属性是指在系统所有有效执行中都应成立的特征或行为——本质上是关于系统应该做什么的形式化陈述。属性是人类可读规格说明与机器可验证正确性保证之间的桥梁。*

### Property 1: 维度分数范围不变量

*对于任意*有效的消息列表，维度分析引擎输出的五个维度分数（回复热情度、主动程度、关心程度、暧昧亲密程度、情绪积极度）均在 [0, 10] 范围内。

**Validates: Requirements 2.6, 3.5, 4.4, 5.4, 6.4, 11.4**

### Property 2: 加权公式正确性

*对于任意*五个维度分数（各在 [0, 10] 范围内），评分计算器的输出应严格等于 (enthusiasm×0.30 + initiative×0.25 + caring×0.20 + intimacy×0.15 + positivity×0.10) × 10。

**Validates: Requirements 7.3**

### Property 3: 好感度百分比范围不变量

*对于任意*有效的五维度分数输入，评分计算器输出的好感度百分比在 [0, 100] 范围内。

**Validates: Requirements 7.4, 11.5**

### Property 4: 等级判定正确性

*对于任意* [0, 100] 范围内的好感度百分比，评分计算器判定的等级应与百分比区间严格对应：0-20 为 VERY_COLD，21-40 为 NORMAL_FRIEND，41-60 为 SLIGHT_INTEREST，61-80 为 OBVIOUS_LIKE，81-100 为 DEEP_AMBIGUITY，且每个百分比恰好属于一个等级。

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 10.2**

### Property 5: 等级单调性

*对于任意*两个好感度百分比 A 和 B，若 A > B，则 A 对应的等级不低于 B 对应的等级。

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

### Property 6: 策略完整性

*对于任意*有效的好感度等级和维度分数组合，策略生成器输出的策略应包含非空的 summary、非空的 dos 列表和非空的 donts 列表，且推荐回复话术列表至少包含一条。

**Validates: Requirements 9.1, 9.8, 10.4**

### Property 7: 分析幂等性

*对于任意*有效的聊天记录输入，对同一输入多次调用分析流程应返回相同的好感度百分比、等级和各维度分数。

**Validates: Requirements 12.1**

### Property 8: 消息解析属性完整性

*对于任意*有效格式的聊天记录，解析后的每条消息应包含非空的 content、有效的 sender（USER 或 TARGET）、有效的 timestamp，以及正确计算的 wordCount、hasEmoji 和 hasQuestionMark 属性。

**Validates: Requirements 1.2, 1.3, 11.1, 11.2, 11.3**

### Property 9: 解析后消息时间戳有序性

*对于任意*有效格式的聊天记录，消息解析器输出的消息列表按时间戳升序排列。

**Validates: Requirements 1.1**

### Property 10: 非法输入错误处理

*对于任意*不符合预期消息格式的字符串输入，消息解析器应抛出 ParseError 而非返回错误结果。

**Validates: Requirements 1.5**

### Property 11: 薄弱维度针对性建议

*对于任意*有效的好感度等级和维度分数组合，策略生成器生成的策略应包含针对得分最低维度的改进建议。

**Validates: Requirements 9.7**

## 错误处理

### 错误场景1：空输入

**条件**：rawInput 为空字符串或 null
**响应**：抛出 EmptyInputError，提示用户输入有效聊天记录
**恢复**：用户重新输入

### 错误场景2：无法识别消息格式

**条件**：rawInput 不符合预期的消息格式
**响应**：抛出 ParseError，提示支持的格式说明
**恢复**：用户按照格式要求重新输入

### 错误场景3：仅包含单方消息

**条件**：聊天记录中只有用户或只有对方的消息
**响应**：抛出 InsufficientDataError，提示需要双方对话
**恢复**：用户补充完整对话记录

### 错误场景4：消息数量过少

**条件**：对方消息少于 3 条
**响应**：返回结果但附带警告，提示样本量不足可能影响准确性
**恢复**：建议用户提供更多聊天记录

## 测试策略

### 单元测试方法

- 对每个维度分析函数独立测试，验证分数在 [0, 10] 范围内
- 测试边界情况：全部满分输入、全部零分输入、单条消息输入
- 测试加权计算公式的数学正确性
- 测试等级判定的边界值（20、40、60、80）

### 基于属性的测试方法

**属性测试库**：fast-check（或同类库）

- 属性1：随机生成维度分数，验证加权结果始终在 [0, 100]
- 属性2：随机生成百分比，验证等级判定覆盖所有区间且无遗漏
- 属性3：随机生成消息列表，验证各维度分数始终在 [0, 10]
- 属性4：固定输入多次运行，验证结果幂等性

### 集成测试方法

- 端到端测试：从原始聊天记录输入到完整报告输出
- 使用预设的典型对话场景验证各等级的判定准确性
- 验证策略生成与等级的对应关系

## 性能考虑

- 消息解析采用单次遍历，时间复杂度 O(n)，n 为消息数量
- 关键词匹配可使用 Trie 树或 Aho-Corasick 算法优化，避免逐词遍历
- 对于超长聊天记录（>10000条），可采用采样分析策略，取最近 N 条消息

## 安全考虑

- 聊天记录仅在本地处理，不上传至外部服务器
- 分析完成后不持久化存储原始聊天内容
- 关键词库不包含敏感或歧视性内容

## 依赖

- 文本分词工具（用于中文分词和关键词匹配）
- 时间处理库（用于时间戳解析和间隔计算）
- 表情符号识别库（用于 emoji 检测和分类）
