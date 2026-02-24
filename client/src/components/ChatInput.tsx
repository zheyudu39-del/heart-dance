import { useState, type FormEvent } from 'react';

interface ChatInputProps {
  onSubmit: (text: string) => void;
  isLoading: boolean;
}

export default function ChatInput({ onSubmit, isLoading }: ChatInputProps) {
  const [text, setText] = useState('');

  const isDisabled = isLoading || text.trim() === '';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isDisabled) {
      onSubmit(text.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="glass-card rounded-2xl p-1">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`请粘贴聊天记录，格式如下：\n[用户] 14:00 你好\n[对方] 14:05 你好呀\n[用户] 14:06 在干嘛\n[对方] 14:08 在看书呢，你呢？`}
          rows={10}
          disabled={isLoading}
          className="w-full rounded-xl bg-transparent p-4 text-sm text-gray-700 leading-relaxed placeholder:text-gray-400/70 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed resize-none"
        />
      </div>
      <button
        type="submit"
        disabled={isDisabled}
        className="w-full glow-btn rounded-xl px-6 py-3.5 text-sm flex items-center justify-center gap-2"
      >
        {isLoading ? (
          <>
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            分析中...
          </>
        ) : (
          <>💫 开始分析</>
        )}
      </button>
    </form>
  );
}
