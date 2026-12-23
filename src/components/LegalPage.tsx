import Link from "next/link";
import type { ReactNode } from "react";

/** The frame of the terms and privacy pages. They are drafts until Coupé approves them (task L-01). */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main lang="id" className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12 text-base leading-relaxed text-body">
      <Link href="/" aria-label="Coupé" className="logo-mask block h-9 w-[76px] bg-walnut" />
      <h1 className="font-serif text-4xl text-ink">{title}</h1>
      <p role="note" className="rounded-lg bg-tile p-4 text-sm">
        <strong>DRAF.</strong> Teks ini belum disetujui Coupé dan belum ditinjau ahli hukum. Bagian dalam [kurung siku]
        masih harus diputuskan.
      </p>
      {children}
    </main>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export const List = ({ items }: { items: string[] }) => (
  <ul className="flex list-disc flex-col gap-1 pl-5">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);
