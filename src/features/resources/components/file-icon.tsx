import { FileArchive, FileImage, FileSpreadsheet, FileText, FileType2, Link2, Presentation } from "lucide-react";
import { fileKind } from "@/lib/files";
import { cn } from "@/lib/utils";

const STYLES = {
  pdf: { icon: FileText, cls: "bg-rose-100 text-rose-600" },
  doc: { icon: FileType2, cls: "bg-sky-100 text-sky-600" },
  sheet: { icon: FileSpreadsheet, cls: "bg-emerald-100 text-emerald-600" },
  slides: { icon: Presentation, cls: "bg-orange-100 text-orange-600" },
  image: { icon: FileImage, cls: "bg-pink-100 text-pink-600" },
  zip: { icon: FileArchive, cls: "bg-slate-200 text-slate-600" },
  link: { icon: Link2, cls: "bg-violet-100 text-violet-600" },
} as const;

export function FileIcon({ name, kind, size = "md", className }: { name?: string | null; kind?: "file" | "link"; size?: "sm" | "md"; className?: string }) {
  const s = STYLES[fileKind(name, kind)];
  const Icon = s.icon;
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-xl", size === "sm" ? "size-8 rounded-lg [&_svg]:size-4" : "size-10 [&_svg]:size-5", s.cls, className)} aria-hidden>
      <Icon />
    </span>
  );
}
