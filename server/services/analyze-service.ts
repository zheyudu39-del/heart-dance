import { analyzeChatSentiment } from '../../src/analyzer.js';
import type { AnalysisReport } from '../../src/types.js';
import { HistoryRepository } from '../db/history-repository.js';
import { ContactRepository } from '../db/contact-repository.js';
import { DeepSeekService } from './deepseek-service.js';
import { MessageParser } from '../../src/message-parser.js';
import { StyleAnalyzer } from '../../src/style-analyzer.js';
import { type AIModelId, getAvailableProviders, getDefaultModelId } from './ai-provider.js';

export class AnalyzeService {
  private historyRepository: HistoryRepository;
  private contactRepository: ContactRepository | null;
  private aiServices: Map<AIModelId, DeepSeekService> = new Map();

  constructor(historyRepository: HistoryRepository, contactRepository?: ContactRepository) {
    this.historyRepository = historyRepository;
    this.contactRepository = contactRepository ?? null;

    const providers = getAvailableProviders();
    for (const [id, config] of providers) {
      try {
        this.aiServices.set(id, new DeepSeekService(config.apiKey, config.baseURL, config.model));
      } catch {
        console.warn(`${config.name} 初始化失败`);
      }
    }

    if (this.aiServices.size === 0) {
      console.warn('无 AI 服务可用，将使用本地规则引擎');
    }
  }

  async analyze(text: string, contactId?: number, model?: AIModelId): Promise<{ id: number; report: AnalysisReport }> {
    let report: AnalysisReport;

    const selectedModel = model || getDefaultModelId();
    const primaryService = selectedModel ? this.aiServices.get(selectedModel) : undefined;

    // 尝试用户选择的模型
    if (primaryService) {
      try {
        report = await primaryService.analyze(text);
      } catch (err) {
        console.error(`${selectedModel} 分析失败，尝试备用模型:`, err);
        report = await this.fallbackAnalyze(text, selectedModel);
      }
    } else {
      report = await this.fallbackAnalyze(text);
    }

    const id = this.historyRepository.create(text, report);

    if (contactId != null && this.contactRepository) {
      this.contactRepository.linkRecord(id, contactId);
    }

    return { id, report };
  }

  /** 备用分析：尝试其他 AI 模型，最终回退到本地引擎 */
  private async fallbackAnalyze(text: string, excludeModel?: AIModelId): Promise<AnalysisReport> {
    // 尝试其他可用的 AI 服务
    for (const [id, service] of this.aiServices) {
      if (id === excludeModel) continue;
      try {
        return await service.analyze(text);
      } catch (err) {
        console.error(`${id} 备用分析也失败:`, err);
      }
    }

    // 所有 AI 都失败，使用本地引擎
    const report = analyzeChatSentiment(text);
    this.attachStyleAnalysis(report, text);
    return report;
  }

  private attachStyleAnalysis(report: AnalysisReport, text: string): void {
    try {
      const parser = new MessageParser();
      const messages = parser.parse(text);
      const styleAnalyzer = new StyleAnalyzer();
      report.styleAnalysis = styleAnalyzer.analyze(messages);
    } catch {
      // skip
    }
  }
}
