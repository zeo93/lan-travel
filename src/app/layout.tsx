import type { Metadata, Viewport } from "next";
import "./globals.css";
import { withBase } from "@/lib/base";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: { default: "AI Travel Planner", template: "%s · AI Travel Planner" },
  description: "Pianifica il tuo viaggio con luoghi reali, mappa interattiva, itinerario automatico e assistente AI.",
  applicationName: "AI Travel Planner",
  manifest: withBase("/manifest.webmanifest"),
  icons: { icon: withBase("/icons/192"), apple: withBase("/icons/192") },
  appleWebApp: { capable: true, title: "Travel Planner", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f6f3" }, { media: "(prefers-color-scheme: dark)", color: "#0b0e11" }],
};

/** Applica il tema salvato prima del primo render per evitare il "flash". */
const themeScript = `try{var t=localStorage.getItem('tp:theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
