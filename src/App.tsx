import './App.css';
import { bitable } from "@lark-base-open/js-sdk";
import { useState, useEffect } from 'react';

interface ChatMessage {
  role: '销售' | '客户';
  content: string;
}

interface LabelValue {
  label: string;
  value: string;
}

type ContentType = 'chat' | 'label' | 'unknown';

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

function parseLabelValues(raw: string): LabelValue[] {
  if (!raw) return [];
  // 按换行分割，每行是 label: value 或 label：value
  return raw.split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const match = line.match(/^([^：:]+)[：:](.*)$/);
      if (match) {
        return { label: match[1].trim(), value: match[2].trim() };
      }
      return null;
    })
    .filter(Boolean) as LabelValue[];
}

function detectType(text: string): ContentType {
  if (!text) return 'unknown';
  // 检测聊天记录格式
  if (/(?:销售|客户)[：:]/.test(text)) return 'chat';
  // 检测 label:value 格式（至少2行匹配）
  const lines = text.split('\n').filter(l => l.trim());
  const kvCount = lines.filter(l => /^[^：:]+[：:].+/.test(l.trim())).length;
  if (kvCount >= 2 && kvCount / lines.length >= 0.5) return 'label';
  return 'unknown';
}

// 已知 label 的图标映射，未匹配的用通用颜色圆点
const LABEL_ICON_MAP: Record<string, string> = {
  '意向等级': '🎯', '意向理由': '💡', '摘要': '📝',
  '招聘岗位': '👷', '招聘人数': '👥', '痛点': '⚡',
  '异议': '🤔', '下一步': '➡️', '备注': '📌',
};

// 给未知 label 分配一个稳定的颜色
const DOT_COLORS = ['#4f8ef7', '#f5a623', '#7ed321', '#bd10e0', '#50e3c2', '#e85d75', '#9013fe', '#4a90d9'];
function getLabelColor(label: string): string {
  let hash = 0;
  for (let i = 0; i < label.length; i++) hash = label.charCodeAt(i) + ((hash << 5) - hash);
  return DOT_COLORS[Math.abs(hash) % DOT_COLORS.length];
}

/** 判断 value 是否像等级类标签（高/中/低） */
function getLevelColor(value: string): string | null {
  if (/高/.test(value)) return '#52c41a';
  if (/中/.test(value)) return '#faad14';
  if (/低/.test(value)) return '#ff4d4f';
  return null;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [labels, setLabels] = useState<LabelValue[]>([]);
  const [contentType, setContentType] = useState<ContentType>('unknown');
  const [hint, setHint] = useState('请点击单元格查看内容');
  const [viewAs, setViewAs] = useState<'客户' | '销售'>('客户');

  useEffect(() => {
    const off = bitable.base.onSelectionChange(async ({ data }) => {
      try {
        const { tableId, fieldId, recordId } = data;
        if (!tableId || !fieldId || !recordId) {
          setMessages([]);
          setLabels([]);
          setContentType('unknown');
          setHint('请点击单元格查看内容');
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

        const type = detectType(text);
        setContentType(type);

        if (type === 'chat') {
          const parsed = parseChatLog(text);
          setMessages(parsed);
          setLabels([]);
          setHint(parsed.length > 0 ? '' : '当前单元格内容无法解析');
        } else if (type === 'label') {
          const parsed = parseLabelValues(text);
          setLabels(parsed);
          setMessages([]);
          setHint(parsed.length > 0 ? '' : '当前单元格内容无法解析');
        } else {
          setMessages([]);
          setLabels([]);
          setHint('当前单元格内容不是支持的格式');
        }
      } catch {
        setMessages([]);
        setLabels([]);
        setContentType('unknown');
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

      {/* 聊天记录模式 */}
      {contentType === 'chat' && messages.length > 0 && (
        <>
          <div className="chat-header">
            <span className="chat-header-dot" />
            <span>通话记录 · 共 {messages.length} 条消息</span>
            <button
              className="chat-switch-btn"
              onClick={() => setViewAs(v => v === '客户' ? '销售' : '客户')}
            >
              🔄 切换为{viewAs === '客户' ? '销售' : '客户'}视角
            </button>
          </div>
          {messages.map((msg, i) => {
            const prevRole = i > 0 ? messages[i - 1].role : null;
            const showAvatar = msg.role !== prevRole;
            return (
              <div
                key={i}
                className={`chat-row ${msg.role === viewAs ? 'chat-left' : 'chat-right'} ${!showAvatar ? 'chat-row-cont' : ''}`}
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
          <div className="chat-end">
            <span>— 通话结束 —</span>
          </div>
        </>
      )}

      {/* Label:Value 卡片模式 */}
      {contentType === 'label' && labels.length > 0 && (
        <>
          <div className="chat-header">
            <span className="chat-header-dot" style={{ background: '#4f8ef7' }} />
            <span>信息摘要 · 共 {labels.length} 项</span>
          </div>
          <div className="label-card">
            {labels.map((item, i) => {
              const icon = LABEL_ICON_MAP[item.label];
              const levelColor = item.label.includes('等级') ? getLevelColor(item.value) : null;
              return (
                <div key={i} className={`label-row ${!item.value ? 'label-row-empty' : ''}`}>
                  <div className="label-key">
                    {icon ? (
                      <span className="label-icon">{icon}</span>
                    ) : (
                      <span className="label-dot" style={{ background: getLabelColor(item.label) }} />
                    )}
                    {item.label}
                  </div>
                  <div className="label-value">
                    {levelColor ? (
                      <span className="label-tag" style={{ background: levelColor, color: '#fff' }}>
                        {item.value || '—'}
                      </span>
                    ) : (
                      item.value || <span className="label-empty">暂无</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
