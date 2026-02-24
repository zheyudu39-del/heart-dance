import { useState, useEffect } from 'react';
import { getContacts } from '../api/client';
import type { ContactSummary } from '../types';

interface ContactSelectorProps {
  value: number | undefined;
  onChange: (contactId: number | undefined) => void;
}

export default function ContactSelector({ value, onChange }: ContactSelectorProps) {
  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getContacts()
      .then((data) => {
        if (!cancelled) setContacts(data);
      })
      .catch(() => {
        // 静默处理，保留空列表
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="glass-card rounded-2xl px-4 py-3">
      <label className="block text-xs text-gray-400 mb-1.5">关联联系人</label>
      <select
        value={value ?? ''}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? undefined : Number(v));
        }}
        disabled={loading}
        className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-gray-800 text-sm focus:outline-none focus:border-violet-500 transition-colors appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <option value="" className="bg-white text-gray-500">
          未分类
        </option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id} className="bg-white text-gray-800">
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
