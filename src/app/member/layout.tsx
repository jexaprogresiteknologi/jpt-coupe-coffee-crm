import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "The Regulars", template: "%s · The Regulars" },
  robots: { index: false, follow: false },
};

export default function MemberLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh">{children}</div>;
}
