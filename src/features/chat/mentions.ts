import type { Member } from "@/lib/types";

export interface MentionRef {
  id: string;
  name: string;
}

/** Mention ids whose "@Name" token is still present in the text. */
export function activeMentionIds(text: string, mentions: MentionRef[]) {
  return [...new Set(mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id))];
}

export function mentionsFromIds(ids: string[], members: Member[]): MentionRef[] {
  return ids
    .map((id) => members.find((m) => m.user_id === id))
    .filter((m): m is Member => Boolean(m))
    .map((m) => ({ id: m.user_id, name: m.profile.full_name || m.profile.email }));
}
