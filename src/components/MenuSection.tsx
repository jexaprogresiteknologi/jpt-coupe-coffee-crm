"use client";

import Image from "next/image";
import { useState } from "react";
import { menu } from "@/lib/menu";

export function MenuSection() {
  const [activeId, setActiveId] = useState(menu[0].id);
  const category = menu.find((c) => c.id === activeId) ?? menu[0];

  return (
    <section id="menu" className="scroll-mt-16 border-b border-rule px-6 py-16 md:px-14 md:py-[88px] lg:scroll-mt-0">
      <div className="label mb-3 flex items-baseline justify-between gap-4 text-xs">
        <div>Nº 02 — MENU</div>
        <div>PRICES IN IDR ×1000</div>
      </div>

      <div className="mb-8 flex flex-wrap items-end justify-between gap-5 border-b-[1.5px] border-ink pb-5 md:mb-12">
        <h2 className="font-serif text-[clamp(52px,12vw,88px)] font-normal leading-none">
          {category.title}
        </h2>
        <div role="tablist" aria-label="Menu categories" className="flex flex-wrap gap-2">
          {menu.map((c) => {
            const on = c.id === activeId;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                id={`tab-${c.id}`}
                aria-selected={on}
                aria-controls="menu-panel"
                onClick={() => setActiveId(c.id)}
                className={`cursor-pointer rounded-full border px-4 py-2.5 font-mono text-xs uppercase tracking-[0.1em] ${
                  on
                    ? "border-ink bg-ink text-paper"
                    : "border-chip bg-transparent text-body hover:border-ink"
                }`}
              >
                {c.title}
              </button>
            );
          })}
        </div>
      </div>

      <div id="menu-panel" role="tabpanel" aria-labelledby={`tab-${category.id}`}>
        <p className="mb-8 max-w-[520px] text-[17px] leading-[1.55] text-body md:mb-10">
          {category.note}
        </p>
        <div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
          {category.items.map((item) => (
            <article key={item.name} className="flex flex-col gap-4">
              <div className="relative aspect-[4/5] bg-tile sm:aspect-[3/4]">
                {item.image ? (
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="(min-width:1280px) 280px, (min-width:640px) 45vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  // Temporary empty frame until the client supplies drink photos.
                  <div className="absolute inset-3 grid place-items-center border border-dashed border-chip font-mono text-[11px] tracking-[0.1em] text-muted">
                    {item.name.toUpperCase()}
                  </div>
                )}
                {item.tag && (
                  <span className="pointer-events-none absolute left-3.5 top-3.5 bg-lime px-[9px] py-[5px] font-mono text-[10px] font-medium tracking-[0.1em] text-ink">
                    {item.tag}
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-[32px] font-normal leading-[1.05]">{item.name}</h3>
                <span className="font-mono text-sm">{item.price}</span>
              </div>
              <p className="text-[15px] leading-normal text-body [text-wrap:pretty]">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
