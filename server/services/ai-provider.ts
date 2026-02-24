import OpenAI from 'openai';

/** 支持的 AI 模型标识 */
export type AIModelId = 'deepseek' | 'qwen';

/** AI 提供商配置 */
export interface AIProviderConfig {
  name: string;
  apiKey: string;
  baseURL: string;
  model: string;
}

/** 获取所有可用的 AI 提供商配置 */
export function getAvailableProviders(): Map<AIModelId, AIProviderConfig> {
  const providers = new Map<AIModelId, AIProviderConfig>();

  if (process.env.DEEPSEEK_API_KEY) {
    providers.set('deepseek', {
      name: 'DeepSeek',
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com',
      model: 'deepseek-chat',
    });
  }

  if (process.env.QWEN_API_KEY) {
    providers.set('qwen', {
      name: '通义千问',
      apiKey: process.env.QWEN_API_KEY,
      baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-plus',
    });
  }

  return providers;
}

/** 创建 OpenAI 客户端 */
export function createAIClient(config: AIProviderConfig): OpenAI {
  return new OpenAI({ apiKey: config.apiKey, baseURL: config.baseURL });
}

/** 获取默认模型 ID（优先 DeepSeek） */
export function getDefaultModelId(): AIModelId | null {
  const providers = getAvailableProviders();
  if (providers.has('deepseek')) return 'deepseek';
  if (providers.has('qwen')) return 'qwen';
  return null;
}
