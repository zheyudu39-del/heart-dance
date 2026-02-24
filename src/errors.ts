// 自定义错误类型

/** 空输入错误 - 当用户提交空字符串或 null 时抛出 */
export class EmptyInputError extends Error {
  constructor(message = '请输入有效的聊天记录') {
    super(message);
    this.name = 'EmptyInputError';
  }
}

/** 解析错误 - 当输入文本不符合预期消息格式时抛出 */
export class ParseError extends Error {
  constructor(message = '无法解析聊天记录，请使用支持的格式：[用户/对方] HH:mm 内容') {
    super(message);
    this.name = 'ParseError';
  }
}

/** 数据不足错误 - 当聊天记录仅包含单方消息时抛出 */
export class InsufficientDataError extends Error {
  constructor(message = '聊天记录需要包含双方的对话') {
    super(message);
    this.name = 'InsufficientDataError';
  }
}
