"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Ctx = { open: () => void };
const MembershipModalContext = createContext<Ctx | null>(null);

function useMembershipModal() {
  const ctx = useContext(MembershipModalContext);
  if (!ctx) throw new Error("MemberButton must be rendered inside <MembershipProvider>");
  return ctx;
}

/**
 * Wraps the page and owns the "coming soon" membership dialog so any
 * <MemberButton> can open it.
 *
 * STUB: the waitlist form does not send the details anywhere yet. It only
 * flips to the "See you soon" state. Wire `onSubmit` to the CRM/waitlist
 * backend when that work starts.
 */
export function MembershipProvider({ children }: { children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [sent, setSent] = useState(false);

  const open = useCallback(() => {
    setSent(false);
    dialogRef.current?.showModal();
  }, []);
  const close = useCallback(() => dialogRef.current?.close(), []);

  return (
    <MembershipModalContext.Provider value={{ open }}>
      {children}
      <dialog
        ref={dialogRef}
        // Clicks on the backdrop land on the <dialog> element itself.
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
        aria-labelledby="membership-title"
        className="m-auto w-[calc(100%-32px)] max-w-[600px] overflow-visible rounded-md bg-paper p-0 text-ink backdrop:bg-[rgb(40_28_18/0.55)]"
      >
        <div className="relative flex flex-col gap-[18px] p-7 sm:p-[52px]">
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 grid size-11 cursor-pointer place-items-center text-[28px] leading-none text-muted hover:text-ink sm:right-4 sm:top-3"
          >
            ×
          </button>
          <div className="label text-xs">{sent ? "YOU’RE ON THE LIST" : "COMING SOON"}</div>
          <h3
            id="membership-title"
            className="font-serif text-[clamp(40px,11vw,52px)] font-normal leading-[0.95]"
          >
            {sent ? "See you soon." : "Worth the wait."}
          </h3>
          <p className="text-base leading-[1.55] text-body">
            {sent
              ? "We’ll message you the moment membership opens."
              : "The membership program is almost ready. Leave your details and you’ll hear first."}
          </p>
          {!sent && (
            <form
              className="flex flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
            >
              <div className="mt-1 flex flex-col">
                <input
                  name="name"
                  required
                  autoComplete="name"
                  aria-label="Name"
                  placeholder="Name"
                  className="border-0 border-t border-rule bg-transparent py-3.5 text-[15px] text-ink outline-none placeholder:text-muted/80 focus-visible:border-walnut"
                />
                <input
                  name="contact"
                  required
                  autoComplete="email"
                  aria-label="Email or WhatsApp"
                  placeholder="Email or WhatsApp"
                  className="border-0 border-y border-rule bg-transparent py-3.5 text-[15px] text-ink outline-none placeholder:text-muted/80 focus-visible:border-walnut"
                />
              </div>
              <button
                type="submit"
                className="mt-[22px] cursor-pointer self-start rounded-full bg-walnut px-7 py-[15px] text-[15px] font-semibold text-cream hover:bg-walnut-dark"
              >
                Notify me
              </button>
            </form>
          )}
        </div>
      </dialog>
    </MembershipModalContext.Provider>
  );
}

export function MemberButton({
  className,
  onOpen,
  children = "Become a member",
}: {
  className?: string;
  /** Runs when the dialog opens, e.g. to close the mobile menu behind it. */
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  const { open } = useMembershipModal();
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        open();
      }}
      className={`cursor-pointer ${className ?? ""}`}
    >
      {children}
    </button>
  );
}
