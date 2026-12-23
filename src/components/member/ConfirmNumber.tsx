import { site } from "@/lib/site";
import { Heading } from "./MemberShell";

/** Asks the member to send the cafe a WhatsApp message from the number they signed up with. */
export function ConfirmNumber({ code, phone }: { code: string; phone: string }) {
  const message = `Confirm my number for The Regulars: ${code}`;
  return (
    <section className="flex flex-col gap-3 rounded-lg border-2 border-walnut p-4">
      <Heading>Confirm your number</Heading>
      <p className="text-base text-body">
        Send us this message on WhatsApp from {phone}, or show it to us at the counter. Your purchases and rewards
        appear once we&apos;ve confirmed it.
      </p>
      <p className="font-mono text-2xl tracking-[0.3em] text-ink">{code}</p>
      <a
        href={`${site.whatsappUrl}?text=${encodeURIComponent(message)}`}
        className="flex min-h-11 items-center justify-center rounded-md bg-walnut px-4 text-base text-cream hover:text-cream"
      >
        Send on WhatsApp
      </a>
    </section>
  );
}
