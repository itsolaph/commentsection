import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const archivoBlack = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "https://commentsection-alxe.onrender.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "COMMENTSECTION — Guess the Song from Real YouTube Comments",
  description:
    "Play on mute. Read 5 real YouTube comments from vague to unhinged and name the track before clue 5. Challenge friends on the exact same 5 songs.",
  openGraph: {
    title: "COMMENTSECTION — Guess the Song from Its YouTube Comments",
    description:
      "5 real YouTube comments. Zero audio. Can you name the song before clue 5?",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "CommentSection — Guess the song from its real YouTube comments" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "COMMENTSECTION — Guess the Song on Mute",
    description:
      "Read 5 real YouTube comments and name the track. No audio needed.",
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#090909",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${archivoBlack.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          src="https://api.mindcase.co/badge.js"
          data-key="7e825d5b82d149db8c35c0b2618d7f7a"
          defer
        ></script>
      </head>
      <body>{children}</body>
    </html>
  );
}
