# 💕 心dance — 聊天情感分析助手

实时分析聊天记录中的好感度，提供 AI 回复建议，帮你在社交中更懂对方的心。

## ✨ 功能特色

- **好感度分析** — 粘贴聊天记录，AI 从 5 个维度（回复速度、消息长度、主动性、情感词、话题深度）分析好感度百分比
- **微信自动监听** — 通过 wxauto 自动读取微信聊天记录，实时分析好感度变化
- **AI 聊天教练** — 对方发消息时，实时生成 2-3 条回复建议，附带策略说明
- **聊天模拟器** — 模拟不同性格的聊天对象，练习聊天技巧
- **联系人管理** — 记录每个联系人的好感度趋势和聊天风格
- **历史记录** — 保存所有分析结果，查看好感度变化趋势
- **QQ 监听** — 支持 QQ 聊天记录的自动监听和分析

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React + TypeScript + Tailwind CSS + Chart.js |
| 后端 | Express.js + TypeScript |
| 数据库 | sql.js (SQLite) |
| AI | DeepSeek / 通义千问 API |
| 微信集成 | wxauto (Python) |
| 构建工具 | Vite |
| 测试 | Vitest + fast-check |

## 📦 安装

### 前置要求

- Node.js >= 18
- Python >= 3.8（微信监听功能需要）
- 微信 PC 版 3.9.x（自动监听功能需要）

### 安装依赖

```bash
# 安装后端依赖
npm install

# 安装前端依赖
cd client
npm install
cd ..
```

### 配置环境变量

在项目根目录创建 `.env` 文件：

```env
DEEPSEEK_API_KEY=你的DeepSeek API Key
QWEN_API_KEY=你的通义千问API Key（可选）
```

### 安装 Python 依赖（微信监听功能）

```bash
pip install wxauto requests websocket-client
```

## 🚀 启动

```bash
# 启动后端服务（端口 3000）
npx tsx server/index.ts

# 新终端，启动前端（端口 5173）
cd client
npx vite
```

打开浏览器访问 http://localhost:5173

## 📖 使用方式

### 手动分析
1. 在「分析」页面粘贴聊天记录
2. 点击分析，查看好感度评分和建议

### 微信自动监听
1. 登录微信 PC 版 3.9.x
2. 在「微信监听」区域输入联系人昵称
3. 选择「自动监听」模式，点击开始
4. 对方发消息时自动分析好感度 + AI 教练建议

### 聊天模拟
1. 进入「模拟」页面
2. 选择模拟对象的性格类型
3. 练习聊天，AI 会模拟对方回复

## 🏗 项目结构

```
├── src/                  # 核心分析引擎
│   ├── analyzer.ts       # 主分析器
│   ├── message-parser.ts # 消息解析
│   ├── dimension-analyzer.ts # 五维度分析
│   ├── score-calculator.ts   # 评分计算
│   └── strategy-generator.ts # 策略生成
├── server/               # Express 后端
│   ├── routes/           # API 路由
│   ├── services/         # 业务逻辑
│   └── db/               # 数据库层
├── client/               # React 前端
│   └── src/
│       ├── pages/        # 页面组件
│       └── components/   # UI 组件
├── wechat-monitor.py     # 微信自动监听脚本
└── qq-monitor.py         # QQ 监听脚本
```

## 🧪 测试

```bash
npx vitest run
```

## 📄 License

MIT
