import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { countPdfPages, looksLike } from "./pdf";
import { composeInfo, isRealDate, readDraft, validateIntakeFile } from "./schema";

const field = (key: string, value: string, source = "F1", page = 2, uncertain = false) => ({ key, value, source, page, uncertain });
const answer = (fields: object[], extra: object = {}) => JSON.stringify({ fields, milestones: [], deliverables: [], tasks: [], ...extra });

describe("competition intake draft", () => {
  it("keeps sources and leaves missing information empty", () => {
    const draft = readDraft(answer([field("name", "Lomba A"), field("organizer", "Belum ditemukan")]), ["guide.pdf"], false)!;
    expect(draft.fields.name).toMatchObject({ origin: "document", source: "guide.pdf · hal. 2", needsCheck: false });
    expect(draft.fields.organizer).toMatchObject({ value: "", origin: "none" });
    expect(draft.fields.submissionDeadline.value).toBe("");
  });

  it("drops dates that are unsupported or impossible, and flags uncertain facts", () => {
    const draft = readDraft(answer([
      field("name", "Lomba A"),
      field("submissionDeadline", "2027-02-30"),
      field("registrationDeadline", "2027-01-10", ""),
      field("presentationDate", "2027-03-01T09:00", "F1", 3, true),
      field("organizer", "Kampus X", "F9"),
      field("level", "Nasional", "U"),
    ]), ["guide.pdf"], false)!;
    expect(draft.fields.submissionDeadline.value).toBe("");
    expect(draft.fields.registrationDeadline.value).toBe("");
    expect(draft.fields.presentationDate).toMatchObject({ value: "2027-03-01T09:00", needsCheck: true });
    // A source that does not exist is not a fact.
    expect(draft.fields.organizer).toMatchObject({ origin: "ai", needsCheck: true });
    expect(draft.fields.level.origin).toBe("ai");
  });

  it("separates AI suggestions from documented items and rejects empty answers", () => {
    const draft = readDraft(answer([], {
      milestones: [{ title: "Riset", dueDate: "besok", source: "", page: 0, uncertain: false }],
      deliverables: [{ title: "Proposal", dueDate: "2027-02-01", source: "U", page: 0, uncertain: false }],
    }), [], true)!;
    expect(draft.milestones[0]).toMatchObject({ origin: "ai", dueDate: "" });
    expect(draft.deliverables[0]).toMatchObject({ origin: "user", dueDate: "2027-02-01" });
    expect(readDraft(answer([]), [], true)).toBeNull();
    expect(readDraft("bukan json", [], true)).toBeNull();
  });

  it("saves extra details as text with their source", () => {
    const draft = readDraft(answer([field("name", "Lomba A"), field("judgingCriteria", "Inovasi 40%", "F1", 5, true)]), ["guide.pdf"], false)!;
    expect(composeInfo(draft.fields)).toBe("Kriteria penilaian: Inovasi 40% (sumber: guide.pdf · hal. 5, perlu dikonfirmasi)");
  });

  it("validates files and dates", () => {
    expect(validateIntakeFile("a.webp", 10)).toBeNull();
    expect(validateIntakeFile("a.docx", 10)).not.toBeNull();
    expect(validateIntakeFile("a.pdf", 16 * 1024 * 1024)).not.toBeNull();
    expect(isRealDate("2027-12-31T23:59")).toBe(true);
    expect(isRealDate("31/12/2027")).toBe(false);
  });

  it("counts pages in plain and compressed PDFs and checks file signatures", () => {
    const page = "<< /Type /Page >>";
    const plain = Buffer.from(`%PDF-1.7\n<< /Type /Pages >>\n${page}${page}`);
    expect(countPdfPages(plain)).toBe(2);
    const packed = Buffer.concat([Buffer.from("%PDF-1.7\n<< /Type /ObjStm >>\nstream\n"), deflateSync(page.repeat(31)), Buffer.from("\nendstream")]);
    expect(countPdfPages(packed)).toBe(31);
    expect(looksLike(plain, "application/pdf")).toBe(true);
    expect(looksLike(plain, "image/png")).toBe(false);
  });
});
