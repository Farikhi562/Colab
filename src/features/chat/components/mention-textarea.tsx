"use client";

import * as React from "react";
import { UserAvatar } from "@/components/ui/avatar";
import type { Member } from "@/lib/types";
import { cn } from "@/lib/utils";
import { activeMentionIds, mentionsFromIds, type MentionRef } from "../mentions";

export { activeMentionIds, mentionsFromIds, type MentionRef };

interface MentionTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  members: Member[];
  mentions: MentionRef[];
  onMentionsChange: (mentions: MentionRef[]) => void;
  /** Called on Enter (without Shift) when no suggestion list is open. */
  onSubmit?: () => void;
  maxRows?: number;
}

const TRIGGER = /(^|\s)@([\p{L}\p{N}._-]{0,30})$/u;

export const MentionTextarea = React.forwardRef<HTMLTextAreaElement, MentionTextareaProps>(function MentionTextarea(
  { value, onValueChange, members, mentions, onMentionsChange, onSubmit, maxRows = 8, className, onKeyDown, ...props },
  forwardedRef,
) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as HTMLTextAreaElement);
  const [query, setQuery] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(0);
  const listId = React.useId();
  // Caret position to restore right after React commits an inserted mention.
  const pendingCaret = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (el && pendingCaret.current !== null) {
      el.setSelectionRange(pendingCaret.current, pendingCaret.current);
      pendingCaret.current = null;
    }
  }, [value]);

  const suggestions = React.useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    return members
      .filter((m) => {
        const name = (m.profile.full_name || m.profile.email).toLowerCase();
        return !q || name.startsWith(q) || name.split(/\s+/).some((part) => part.startsWith(q));
      })
      .slice(0, 6);
  }, [query, members]);

  // Auto-grow up to maxRows.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const line = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = `${Math.min(el.scrollHeight, line * maxRows + 20)}px`;
  }, [value, maxRows]);

  function detect(text: string, caret: number) {
    const m = text.slice(0, caret).match(TRIGGER);
    setQuery(m ? (m[2] ?? "") : null);
    setActive(0);
  }

  function pick(member: Member) {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const m = before.match(TRIGGER);
    if (!m) return;
    const name = member.profile.full_name || member.profile.email;
    const start = caret - (m[2]?.length ?? 0) - 1;
    const next = `${value.slice(0, start)}@${name} ${value.slice(caret)}`;
    pendingCaret.current = start + name.length + 2;
    onValueChange(next);
    if (!mentions.some((x) => x.id === member.user_id)) onMentionsChange([...mentions, { id: member.user_id, name }]);
    setQuery(null);
    el.focus();
  }

  const open = query !== null && suggestions.length > 0;

  return (
    <div className="relative min-w-0 flex-1">
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Mention a teammate"
          className="absolute bottom-full left-0 z-30 mb-2 w-64 overflow-hidden rounded-xl border bg-popover p-1 shadow-lift animate-pop"
        >
          <li className="px-2.5 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground" role="presentation">
            Mention a teammate
          </li>
          {suggestions.map((m, i) => (
            <li
              key={m.user_id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm", i === active && "bg-muted")}
            >
              <UserAvatar name={m.profile.full_name} src={m.profile.avatar_url} seed={m.user_id} size="sm" />
              <span className="min-w-0 flex-1 truncate font-semibold">{m.profile.full_name || m.profile.email}</span>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={ref}
        value={value}
        rows={1}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        onChange={(e) => {
          onValueChange(e.target.value);
          detect(e.target.value, e.target.selectionStart ?? e.target.value.length);
        }}
        onClick={(e) => detect(value, e.currentTarget.selectionStart ?? value.length)}
        onBlur={() => setTimeout(() => setQuery(null), 120)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === "ArrowDown") return void (e.preventDefault(), setActive((a) => (a + 1) % suggestions.length));
            if (e.key === "ArrowUp") return void (e.preventDefault(), setActive((a) => (a - 1 + suggestions.length) % suggestions.length));
            if (e.key === "Enter" || e.key === "Tab") return void (e.preventDefault(), pick(suggestions[active]!));
            if (e.key === "Escape") return void (e.preventDefault(), setQuery(null));
          }
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && onSubmit) {
            e.preventDefault();
            onSubmit();
            return;
          }
          onKeyDown?.(e);
        }}
        className={cn(
          "scrollbar-thin block w-full resize-none bg-transparent text-[15px] leading-[22px] text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0",
          className,
        )}
        {...props}
      />
    </div>
  );
});
