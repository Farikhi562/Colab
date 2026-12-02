import * as React from "react";
import type { Member } from "@/lib/types";
import { cn } from "@/lib/utils";

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,!?:;'"])/g;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function linkify(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={`${keyPrefix}-u${i}`} href={part} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary underline underline-offset-2 break-all">
        {part}
      </a>
    ) : (
      <React.Fragment key={`${keyPrefix}-t${i}`}>{part}</React.Fragment>
    ),
  );
}

/**
 * Renders message text with structured mentions highlighted. Only users in
 * `mentionIds` (stored server-side) are highlighted, never arbitrary "@text".
 */
export function MessageBody({
  body, mentionIds, members, currentUserId, className,
}: { body: string; mentionIds: string[]; members: Map<string, Member>; currentUserId: string; className?: string }) {
  const named = mentionIds
    .map((id) => ({ id, name: members.get(id)?.profile.full_name }))
    .filter((m): m is { id: string; name: string } => Boolean(m.name))
    .sort((a, b) => b.name.length - a.name.length);

  let nodes: React.ReactNode[];
  if (named.length === 0) {
    nodes = linkify(body, "b");
  } else {
    const re = new RegExp(`(${named.map((m) => `@${escapeRe(m.name)}`).join("|")})`, "g");
    nodes = body.split(re).flatMap((part, i): React.ReactNode[] => {
      const m = named.find((x) => `@${x.name}` === part);
      if (!m) return linkify(part, `p${i}`);
      return [
        <span
          key={`m${i}`}
          className={cn(
            "rounded-md px-1 py-px font-semibold",
            m.id === currentUserId ? "bg-amber-100 text-amber-900" : "bg-primary/10 text-primary",
          )}
        >
          {part}
        </span>,
      ];
    });
  }
  return <div className={cn("whitespace-pre-wrap break-words text-[15px] leading-relaxed", className)}>{nodes}</div>;
}
