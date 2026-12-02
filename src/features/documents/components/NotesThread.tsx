import { MessageSquareText } from "lucide-react";
import { EmptyState } from "@/components/ui/StateViews";
import type { Note } from "@/lib/domain/types";
import { formatDateTimeWib } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface NotesThreadProps {
  notes: Note[];
}

export function NotesThread({ notes }: NotesThreadProps) {
  if (notes.length === 0) {
    return (
      <EmptyState
        title={STRINGS_ID.documentDetail.notesEmptyTitle}
        description={STRINGS_ID.documentDetail.notesEmptyDescription}
      />
    );
  }

  return (
    <ul data-testid="notes-thread" className="space-y-3">
      {notes.map((note) => {
        const kindLabel = STRINGS_ID.documentDetail.noteKindLabels[note.jenis];
        const roleLabel = STRINGS_ID.roles[note.peranPenulis];
        return (
          <li
            key={note.noteId}
            data-note-id={note.noteId}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquareText aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
                <span className="font-bold text-[var(--text)]">{note.penulis}</span>
                <span className="rounded-full bg-[var(--accent-500)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-on-gold)]">
                  {roleLabel}
                </span>
                <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                  {kindLabel}
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {formatDateTimeWib(note.dibuatPada)}
              </span>
            </div>

            <p className="mt-2.5 leading-relaxed text-[var(--text)]">{note.isi}</p>
          </li>
        );
      })}
    </ul>
  );
}
