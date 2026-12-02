"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "ios" | "android" | "desktop";

// Captured at module load: the browser may fire this before React has hydrated.
let deferredPrompt: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    installed = false;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, but has a touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "desktop";
}

const GUIDES: Record<Platform, { label: string; steps: string[] }> = {
  android: {
    label: "Android",
    steps: [
      "Buka situs ini di Chrome.",
      "Tap menu ⋮ di pojok kanan atas.",
      "Pilih “Instal aplikasi” atau “Tambahkan ke layar utama”.",
      "Tap “Instal”.",
    ],
  },
  ios: {
    label: "iPhone / iPad",
    steps: [
      "Buka situs ini di Safari.",
      "Tap tombol Bagikan (kotak dengan panah ke atas).",
      "Gulir, lalu pilih “Tambah ke Layar Utama”.",
      "Tap “Tambah”.",
    ],
  },
  desktop: {
    label: "Laptop / PC",
    steps: [
      "Buka situs ini di Chrome atau Edge.",
      "Klik ikon instal di ujung kanan address bar (atau menu ⋮ → cari “Instal”).",
      "Klik “Instal”.",
      "Pakai Safari di Mac? Pilih File → Add to Dock.",
    ],
  },
};

/** "Install app" call to action. Renders nothing when already running as an installed app. */
export function InstallApp({ variant, collapsed = false }: { variant: "card" | "sidebar"; collapsed?: boolean }) {
  const prompt = React.useSyncExternalStore(subscribe, () => deferredPrompt, () => null);
  const justInstalled = React.useSyncExternalStore(subscribe, () => installed, () => false);
  const [ready, setReady] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [platform, setPlatform] = React.useState<Platform>("android");

  React.useEffect(() => {
    if (isStandalone()) return;
    setPlatform(detectPlatform());
    setReady(true);
  }, []);

  if (!ready || justInstalled) return null;

  const install = async () => {
    // No native prompt (iOS, Safari, Firefox, or dismissed earlier): show the manual steps.
    if (!prompt) return setOpen(true);
    await prompt.prompt();
    await prompt.userChoice;
    deferredPrompt = null; // a prompt event can only be used once
    emit();
  };

  return (
    <>
      {variant === "card" ? (
        <div className="mb-4 rounded-xl border bg-card p-4 shadow-soft">
          <p className="text-sm font-bold">Pasang {APP_NAME} di HP atau laptop</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Buka langsung dari layar utama, tanpa lewat Play Store.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" onClick={install}>
              <Download aria-hidden />
              Download aplikasi
            </Button>
            <Button type="button" variant="link" className="text-[13px]" onClick={() => setOpen(true)}>
              Cara pasang
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={install}
          aria-label="Download aplikasi"
          title={collapsed ? "Download aplikasi" : undefined}
          className={cn("mb-2 w-full justify-start", collapsed && "justify-center px-0")}
        >
          <Download aria-hidden />
          {!collapsed && "Download aplikasi"}
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cara pasang {APP_NAME}</DialogTitle>
            <DialogDescription>Ini aplikasi web (PWA), jadi dipasang langsung dari browser.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="mb-4 flex flex-wrap gap-2">
              {(Object.keys(GUIDES) as Platform[]).map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={platform === key ? "default" : "outline"}
                  aria-pressed={platform === key}
                  onClick={() => setPlatform(key)}
                >
                  {GUIDES[key].label}
                </Button>
              ))}
            </div>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {GUIDES[platform].steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="mt-4 text-[13px] text-muted-foreground">
              Membuka link dari Instagram, WhatsApp, atau Line? Buka dulu di Chrome atau Safari.
            </p>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
