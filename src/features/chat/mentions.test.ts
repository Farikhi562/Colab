import { describe, expect, it } from "vitest";
import { activeMentionIds, mentionsFromIds } from "./mentions";
import type { Member } from "@/lib/types";

const member = (id: string, name: string): Member => ({
  user_id: id, role: "member", joined_at: "2026-01-01", profile: { id, email: `${id}@x.id`, full_name: name, avatar_url: null },
});

describe("mentions", () => {
  const mentions = [{ id: "a", name: "Alice Pratama" }, { id: "b", name: "Bima" }];
  it("keeps only mentions still present in the text", () => {
    expect(activeMentionIds("@Alice Pratama tolong cek", mentions)).toEqual(["a"]);
    expect(activeMentionIds("tidak ada mention", mentions)).toEqual([]);
    expect(activeMentionIds("@Bima @Bima @Alice Pratama", mentions).sort()).toEqual(["a", "b"]);
  });
  it("maps stored ids back to names, ignoring non-members", () => {
    expect(mentionsFromIds(["a", "zzz"], [member("a", "Alice Pratama")])).toEqual([{ id: "a", name: "Alice Pratama" }]);
  });
});
