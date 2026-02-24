import type {
  AnalyzeResponse,
  HistoryListResponse,
  AnalysisRecordDetail,
  ApiError,
  ContactSummary,
  Contact,
  ContactDetail,
} from '../types';

/**
 * API 基础地址
 * - 开发环境：空字符串，请求走 Vite proxy（/api → http://localhost:3000）
 * - 生产环境：通过 VITE_API_BASE_URL 环境变量指定
 */
const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

/**
 * 统一处理 HTTP 响应错误
 * - HTTP 错误：解析响应体为 ApiError 并抛出
 * - 网络错误：抛出包含中文提示的错误
 */
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let apiError: ApiError;
    try {
      apiError = await response.json();
    } catch {
      apiError = {
        error: { type: 'InternalError', message: '服务器返回了无法解析的错误' },
      };
    }
    throw apiError;
  }
  return response.json();
}

/**
 * 统一 fetch 封装，处理网络错误
 */
async function request<T>(url: string, options?: RequestInit): Promise<T> {
  try {
    const response = await fetch(url, options);
    return handleResponse<T>(response);
  } catch (error) {
    // 已经是 ApiError 格式的直接抛出
    if (
      error &&
      typeof error === 'object' &&
      'error' in error &&
      typeof (error as ApiError).error?.type === 'string'
    ) {
      throw error;
    }
    // 网络错误，返回友好的中文提示
    throw {
      error: { type: 'NetworkError', message: '网络连接失败，请检查网络设置' },
    } as ApiError;
  }
}

/** 提交聊天记录进行情感分析 */
export async function analyzeChat(text: string, contactId?: number, model?: string): Promise<AnalyzeResponse> {
  return request<AnalyzeResponse>(`${API_BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, contactId, model }),
  });
}

/** 获取可用 AI 模型列表 */
export async function getModels(): Promise<{ models: { id: string; name: string; isDefault: boolean }[]; defaultModel: string | null }> {
  return request<{ models: { id: string; name: string; isDefault: boolean }[]; defaultModel: string | null }>(
    `${API_BASE}/api/analyze/models`,
  );
}


/** 获取历史记录列表（分页） */
export async function getHistory(
  page?: number,
  pageSize?: number,
): Promise<HistoryListResponse> {
  const params = new URLSearchParams();
  if (page !== undefined) params.set('page', String(page));
  if (pageSize !== undefined) params.set('pageSize', String(pageSize));
  const query = params.toString();
  return request<HistoryListResponse>(
    `${API_BASE}/api/history${query ? `?${query}` : ''}`,
  );
}

/** 获取单条历史记录详情 */
export async function getHistoryDetail(
  id: number,
): Promise<AnalysisRecordDetail> {
  return request<AnalysisRecordDetail>(`${API_BASE}/api/history/${id}`);
}

/** 删除单条历史记录 */
export async function deleteHistory(id: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/history/${id}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    let apiError: ApiError;
    try {
      apiError = await response.json();
    } catch {
      apiError = {
        error: { type: 'InternalError', message: '服务器返回了无法解析的错误' },
      };
    }
    throw apiError;
  }
  // DELETE 成功返回 204 No Content，无需解析 body
}


// ── 联系人 API ──

/** 获取联系人列表 */
export async function getContacts(): Promise<ContactSummary[]> {
  return request<ContactSummary[]>(`${API_BASE}/api/contacts`);
}

/** 创建联系人 */
export async function createContact(
  name: string,
  note?: string,
): Promise<Contact> {
  return request<Contact>(`${API_BASE}/api/contacts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, note }),
  });
}

/** 获取联系人详情（含历史记录） */
export async function getContactDetail(id: number): Promise<ContactDetail> {
  return request<ContactDetail>(`${API_BASE}/api/contacts/${id}`);
}

/** 删除联系人 */
export async function deleteContact(id: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/contacts/${id}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    let apiError: ApiError;
    try {
      apiError = await response.json();
    } catch {
      apiError = {
        error: { type: 'InternalError', message: '服务器返回了无法解析的错误' },
      };
    }
    throw apiError;
  }
}


// ── 模拟器 API ──

/** 创建模拟会话 */
export async function startSimulation(
  scenario: string,
  contactId?: number,
): Promise<{ sessionId: string; reply: string; hint: string }> {
  return request<{ sessionId: string; reply: string; hint: string }>(
    `${API_BASE}/api/simulator/start`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenario, contactId }),
    },
  );
}

/** 发送模拟消息 */
export async function sendSimulatorMessage(
  sessionId: string,
  message: string,
): Promise<{ reply: string; hint: string }> {
  return request<{ reply: string; hint: string }>(
    `${API_BASE}/api/simulator/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, message }),
    },
  );
}


// ── 监听器控制 API ──

/** 启动微信/QQ监听 */
export async function startMonitor(
  target: string,
  type: 'wechat' | 'qq' = 'wechat',
  myName?: string,
  mode?: 'wxauto' | 'screenshot' | 'clipboard',
): Promise<{ status: string; target: string; type: string; mode?: string; message?: string }> {
  return request<{ status: string; target: string; type: string; mode?: string; message?: string }>(
    `${API_BASE}/api/monitor/start`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target, type, myName, mode }),
    },
  );
}

/** 停止监听 */
export async function stopMonitor(
  target?: string,
  type: 'wechat' | 'qq' = 'wechat',
): Promise<{ status: string }> {
  return request<{ status: string }>(
    `${API_BASE}/api/monitor/stop`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target, type }),
    },
  );
}

/** 获取监听状态 */
export async function getMonitorStatus(): Promise<{ monitors: { target: string; type: string; mode?: string; startedAt: string }[] }> {
  return request<{ monitors: { target: string; type: string; mode?: string; startedAt: string }[] }>(
    `${API_BASE}/api/monitor/status`,
  );
}
