import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { RecordComment } from '../types/domain';
import { formatDateTime } from '../lib/format';
import { Button, Card, inputClass } from './ui';

export const CommentsPanel: React.FC<{
  entityType: RecordComment['entityType'];
  entityId: string;
}> = ({ entityType, entityId }) => {
  const { db, addComment } = useAppStore();
  const [text, setText] = useState('');

  const items = db.comments.filter((c) => c.entityType === entityType && c.entityId === entityId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    addComment(entityType, entityId, text);
    setText('');
  };

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
        <MessageSquare className="h-4 w-4 text-cyan-500" />
        Internal Notes &amp; Comments ({items.length})
      </div>
      <form onSubmit={submit} className="mb-3 flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add an operational note (stored locally)..."
          className={inputClass}
        />
        <Button type="submit" variant="aqua" size="sm" disabled={!text.trim()}>
          <Send className="h-3.5 w-3.5" />
          Post
        </Button>
      </form>
      {items.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No notes yet for this record.</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((c) => (
            <div
              key={c.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--text-primary)]">
                  {c.author} <span className="font-normal text-[var(--text-muted)]">({c.role.replace('_', ' ')})</span>
                </span>
                <span className="text-[var(--text-muted)]">{formatDateTime(c.createdAt)}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{c.text}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
