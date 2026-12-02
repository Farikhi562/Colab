import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RegisterServiceWorker } from "@/features/pwa/register-sw";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "Organize your competition team's projects, deadlines, milestones and tasks in one calm place.",
  appleWebApp: { capable: true, title: APP_NAME },
};

export const viewport: Viewport = {
  themeColor: "#f8f7fc",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
      <html lang="id" suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: `(()=>{try{const m=document.cookie.match(/(?:^|; )app_theme=(light|dark|system)/);const t=m?.[1]||'system';const d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.dataset.theme=t}catch{}})()` }} />
        </head>
        <body className="min-h-dvh">
        <TooltipProvider>{children}</TooltipProvider>
        <RegisterServiceWorker />
        <Toaster
          position="top-right"
          toastOptions={{
            classNames: {
              toast: "!rounded-xl !border-border !shadow-lift !font-sans",
              title: "!font-semibold",
            },
          }}
        />
      </body>
    </html>
  );
}
