import type {
  AnalysisRecordDetail,
  AnalysisRecordSummary,
} from '../db/history-repository.js';
import { HistoryRepository } from '../db/history-repository.js';

export interface HistoryListResponse {
  records: AnalysisRecordSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export class HistoryService {
  private repository: HistoryRepository;

  constructor(repository: HistoryRepository) {
    this.repository = repository;
  }

  /**
   * List analysis records with pagination.
   * Invalid parameters are silently corrected to defaults.
   *   - page: default 1, minimum 1
   *   - pageSize: default 20, range [1, 100]
   */
  list(page?: number, pageSize?: number): HistoryListResponse {
    let p = page ?? 1;
    let ps = pageSize ?? 20;

    if (!Number.isFinite(p) || p < 1) {
      p = 1;
    } else {
      p = Math.floor(p);
    }

    if (!Number.isFinite(ps) || ps < 1) {
      ps = 20;
    } else {
      ps = Math.floor(ps);
      if (ps > 100) ps = 100;
    }

    const { records, total } = this.repository.findAll(p, ps);
    return { records, total, page: p, pageSize: ps };
  }

  /**
   * Get a single analysis record by id.
   * Returns null if not found.
   */
  getById(id: number): AnalysisRecordDetail | null {
    return this.repository.findById(id) ?? null;
  }

  /**
   * Delete a single analysis record by id.
   * Returns true if deleted, false if not found.
   */
  deleteById(id: number): boolean {
    return this.repository.deleteById(id);
  }
}
