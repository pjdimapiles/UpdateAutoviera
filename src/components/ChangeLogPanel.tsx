import React, { useState } from 'react';
import { CheckCircle2, Circle, Copy, Plus, Trash2 } from 'lucide-react';
import { ChangeLogEntry, RoadmapNote } from '../types/marketplace';

interface ChangeLogPanelProps {
  entries: ChangeLogEntry[];
  notes: RoadmapNote[];
  onAddNote: (text: string) => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
}

export const ChangeLogPanel: React.FC<ChangeLogPanelProps> = ({
  entries,
  notes,
  onAddNote,
  onToggleNote,
  onDeleteNote,
}) => {
  const [newNoteText, setNewNoteText] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    onAddNote(newNoteText.trim());
    setNewNoteText('');
  };

  const handleCopyMarkdown = () => {
    const md = [
      '# AutoGrid Global — Change Log & Roadmap',
      '',
      '## Tracked Requirements & Roadmap Notes',
      ...notes.map((n) => `- [${n.completed ? 'x' : ' '}] ${n.text} (${n.createdAt})`),
      '',
      '## Release History',
      ...entries.flatMap((entry) => [
        `### ${entry.version} — ${entry.title} (${entry.date})`,
        entry.summary,
        ...entry.items.map((item) => `- ${item}`),
        '',
      ]),
    ].join('\n');

    navigator.clipboard.writeText(md).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="mx-auto max-w-[1000px] space-y-10 py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-6" style={{ borderColor: 'var(--border-color)' }}>
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
            Change Log & Project Reference
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Persistent record of your marketplace specifications, visual customization updates, and upcoming milestones.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyMarkdown}
          className="inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          <Copy className="h-3.5 w-3.5" />
          <span>{copied ? 'Copied Markdown' : 'Copy as Markdown'}</span>
        </button>
      </div>

      {/* Interactive Requirements & Roadmap Notes */}
      <section className="space-y-4">
        <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
          Tracked Requirements & Future Notes
        </h2>

        <form onSubmit={handleSubmitNote} className="flex gap-2">
          <input
            type="text"
            value={newNoteText}
            onChange={(e) => setNewNoteText(e.target.value)}
            placeholder="Add a future requirement, feature idea, or change note..."
            className="flex-1 border px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Note</span>
          </button>
        </form>

        <div
          className="divide-y border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          {notes.map((note) => (
            <div
              key={note.id}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <button
                type="button"
                onClick={() => onToggleNote(note.id)}
                className="flex flex-1 items-start gap-3 text-left cursor-pointer"
              >
                {note.completed ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--accent)' }}
                  />
                ) : (
                  <Circle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  />
                )}
                <span
                  className={`text-sm ${note.completed ? 'line-through opacity-70' : ''}`}
                  style={{ color: 'var(--text-primary)' }}
                >
                  {note.text}
                </span>
              </button>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {note.createdAt}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteNote(note.id)}
                  aria-label="Delete note"
                  className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Versioned Change History */}
      <section className="space-y-4">
        <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
          Build & Design Change History
        </h2>
        <div className="space-y-4">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                    {entry.version}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{entry.date}</span>
                </div>
              </div>

              <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                {entry.title}
              </h3>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {entry.summary}
              </p>

              <ul className="space-y-1.5 pt-1">
                {entry.items.map((item, idx) => (
                  <li
                    key={`${entry.id}-${idx}`}
                    className="flex items-start gap-2 text-xs sm:text-sm"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span style={{ color: 'var(--accent)' }}>—</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
