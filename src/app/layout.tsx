import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "Organize your competition team's projects, deadlines, milestones and tasks in one calm place.",
};

export const viewport: Viewport = {
  themeColor: "#f8f7fc",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <TooltipProvider>{children}</TooltipProvider>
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
