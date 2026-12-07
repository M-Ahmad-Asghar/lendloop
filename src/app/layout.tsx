import type { Metadata, Viewport } from "next";
import { DM_Sans, Space_Grotesk, Space_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ConvexClientProvider } from "@/components/providers/ConvexClientProvider";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" });
const sans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
const mono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "LendLoop: borrow from neighbours", template: "%s · LendLoop" },
  description: "A neighbourhood tool library. Borrow what you need, lend what sits in your shed.",
};

export const viewport: Viewport = { themeColor: "#fffdf7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh antialiased">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/browse"
          signUpFallbackRedirectUrl="/browse"
          appearance={{
            // Clerk's card follows the Workshop Warm system: 2px ink border, no soft
            // shadow, hi-vis primary button with the hard "press" shadow.
            variables: {
              colorPrimary: "#171717",
              colorBackground: "#ffffff",
              colorForeground: "#171717",
              colorMutedForeground: "#4a4a4a",
              colorInput: "#ffffff",
              colorDanger: "#b42318",
              borderRadius: "8px",
              fontFamily: "var(--font-dm-sans)",
            },
            elements: {
              cardBox: "border-2! border-line! shadow-none! rounded-panel!",
              card: "shadow-none! rounded-none!",
              footer: "bg-sunk! bg-none!",
              headerTitle: "font-display! text-[22px]! font-bold!",
              // Literal hex here: Clerk defines its own --accent inside its components.
              formButtonPrimary:
                "bg-[#ffd400]! text-[#171717]! border-2! border-[#171717]! shadow-[3px_3px_0_0_#171717]! font-display! font-semibold! h-11! hover:bg-[#ffd400]! active:shadow-none! after:hidden! [&_svg]:text-[#171717]!",
              socialButtonsBlockButton: "border-2! border-line! shadow-none! h-11!",
              // One focus indicator (see globals.css): border turns focus-blue, 1px inset thickens it.
              formFieldInput:
                "border-2! border-line-soft! shadow-none! outline-none! ring-0! focus:border-[#1d4ed8]! focus:shadow-[inset_0_0_0_1px_#1d4ed8]!",
            },
          }}
        >
          <ConvexClientProvider>
            <ToastProvider>{children}</ToastProvider>
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
