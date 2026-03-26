import './App.css';
import { bitable } from "@lark-base-open/js-sdk";
import { useState, useEffect } from 'react';

interface ChatMessage {
  role: '销售' | '客户';
  content: string;
}

function parseChatLog(raw: string): ChatMessage[] {
  if (!raw) return [];
  const cleaned = raw.replace(/<[^>]+\/?>/g, '').trim();
  return cleaned.split(';')
    .map(s => s.trim())
    .filter(Boolean)
    .map(segment => {
      const match = segment.match(/^(销售|客户)[：:](.+)/);
      if (match) {
        return { role: match[1] as ChatMessage['role'], content: match[2].trim() };
      }
      return null;
    })
    .filter(Boolean) as ChatMessage[];
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hint, setHint] = useState('请点击包含通话记录的单元格');

  useEffect(() => {
    const off = bitable.base.onSelectionChange(async ({ data }) => {
      try {
        const { tableId, fieldId, recordId } = data;
        if (!tableId || !fieldId || !recordId) {
          setMessages([]);
          setHint('请点击包含通话记录的单元格');
          return;
        }
        const table = await bitable.base.getTableById(tableId);
        const cellValue = await table.getCellValue(fieldId, recordId);
        let text = '';
        if (typeof cellValue === 'string') {
          text = cellValue;
        } else if (Array.isArray(cellValue)) {
          text = cellValue.map((v: any) => v.text ?? '').join('');
        }
        const parsed = parseChatLog(text);
        if (parsed.length > 0) {
          setMessages(parsed);
          setHint('');
        } else {
          setMessages([]);
          setHint('当前单元格内容不是通话记录格式');
        }
      } catch {
        setMessages([]);
        setHint('读取单元格失败');
      }
    });
    return () => { off(); };
  }, []);

  return (
    <main className="chat-container">
      {hint && (
        <div className="chat-hint">
          <div className="chat-hint-icon">💬</div>
          <div>{hint}</div>
        </div>
      )}
      {messages.length > 0 && (
        <div className="chat-header">
          <span className="chat-header-dot" />
          通话记录 · 共 {messages.length} 条消息
        </div>
      )}
      {messages.map((msg, i) => {
        const prevRole = i > 0 ? messages[i - 1].role : null;
        const showAvatar = msg.role !== prevRole;
        return (
          <div
            key={i}
            className={`chat-row ${msg.role === '客户' ? 'chat-right' : 'chat-left'} ${!showAvatar ? 'chat-row-cont' : ''}`}
          >
            <div className={`chat-avatar ${showAvatar ? '' : 'chat-avatar-hidden'}`}>
              {msg.role === '销售' ? '🎧' : '👤'}
            </div>
            <div className="chat-bubble-wrap">
              {showAvatar && <div className="chat-name">{msg.role}</div>}
              <div className="chat-bubble">{msg.content}</div>
            </div>
          </div>
        );
      })}
      {messages.length > 0 && (
        <div className="chat-end">
          <span>— 通话结束 —</span>
        </div>
      )}
    </main>
  );
}
