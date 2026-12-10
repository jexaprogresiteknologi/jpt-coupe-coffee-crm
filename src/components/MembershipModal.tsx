"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { LoyaltyCardFront } from "./LoyaltyCard";

type Ctx = {
  open: () => void;
  /** The loyalty card on the page — the dialog's card lifts off from it and lands back on it. */
  slotRef: RefObject<HTMLDivElement | null>;
};
const MembershipModalContext = createContext<Ctx | null>(null);

function useMembershipModal() {
  const ctx = useContext(MembershipModalContext);
  if (!ctx) throw new Error("Membership components must be rendered inside <MembershipProvider>");
  return ctx;
}

/** The card on the page is tilted by this much; the dialog card starts from the same pose. */
const SLOT_TILT_DEG = -4;
/** One shared timeline: the card flies over the first half, flips from ~30% to the end. */
const DURATION = 1100;
const DURATION_REDUCED = 250;

const FLY_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const FLIP_EASE = "cubic-bezier(0.45, 0.05, 0.2, 1)";

/**
 * Wraps the page and owns the membership dialog.
 *
 * Opening: the loyalty card on the page is hidden and an identical copy flies from
 * its exact position and tilt to the centre of the screen, then flips over. The
 * back of the card is the waitlist form. Closing plays the same timeline in reverse,
 * so it also works when interrupted halfway.
 *
 * The form posts to /api/waitlist, which adds the email to a Resend contact list.
 */
type Status = "idle" | "sending" | "sent" | "error";

export function MembershipProvider({ children }: { children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const closing = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  const cleanup = useCallback(() => {
    animations.current.forEach((a) => a.cancel());
    animations.current = [];
    closing.current = false;
    if (slotRef.current) slotRef.current.style.visibility = "";
    document.documentElement.style.overflow = "";
  }, []);

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    const scrim = scrimRef.current;
    const fly = flyRef.current;
    const flip = flipRef.current;
    const closeBtn = closeBtnRef.current;
    if (!dialog || !scrim || !fly || !flip || !closeBtn || dialog.open) return;

    setStatus("idle");
    setError("");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slot = slotRef.current;
    const from = slot?.getBoundingClientRect();

    document.documentElement.style.overflow = "hidden";
    dialog.showModal();
    // Keep the keyboard (on phones) and the half-turned inputs out of the animation.
    dialog.focus();

    const duration = reduce ? DURATION_REDUCED : DURATION;
    const run = (el: HTMLElement, keyframes: Keyframe[]) =>
      el.animate(keyframes, { duration, fill: "both" });

    const fades = (at: number): Keyframe[] => [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: reduce ? 0 : at },
      { opacity: 1, offset: 1 },
    ];

    let flyFrames: Keyframe[];
    let flipFrames: Keyframe[];
    if (reduce || !slot || !from) {
      flyFrames = [{ opacity: 0 }, { opacity: 1 }];
      flipFrames = [{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)" }];
    } else {
      // Where the dialog card ends up, and how to dress it so it matches the page card.
      const to = fly.getBoundingClientRect();
      const scale = slot.offsetWidth / fly.offsetWidth;
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const rest = "translate(0px, 0px) rotate(0deg) scale(1)";
      flyFrames = [
        {
          offset: 0,
          transform: `translate(${dx}px, ${dy}px) rotate(${SLOT_TILT_DEG}deg) scale(${scale})`,
          // On phones the dialog card is taller than the page card to fit the form.
          height: `${slot.offsetHeight / scale}px`,
          easing: FLY_EASE,
        },
        { offset: 0.5, transform: rest, height: `${fly.offsetHeight}px` },
        { offset: 1, transform: rest, height: `${fly.offsetHeight}px` },
      ];
      flipFrames = [
        { offset: 0, transform: "rotateY(0deg)" },
        { offset: 0.3, transform: "rotateY(0deg)", easing: FLIP_EASE },
        { offset: 1, transform: "rotateY(180deg)" },
      ];
      slot.style.visibility = "hidden";
    }

    animations.current = [
      run(scrim, fades(0.4)),
      run(fly, flyFrames),
      run(flip, flipFrames),
      run(closeBtn, fades(0.75)),
    ];

    Promise.all(animations.current.map((a) => a.finished))
      .then(() => {
        if (closing.current || !window.matchMedia("(pointer: fine)").matches) return;
        nameRef.current?.focus({ preventScroll: true });
      })
      .catch(() => {});
  }, []);

  const close = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open || closing.current) return;
    closing.current = true;
    const running = animations.current;
    running.forEach((a) => a.reverse());
    Promise.all(running.map((a) => a.finished))
      .then(() => {
        dialog.close();
      })
      .catch(() => {});
  }, []);

  const submit = useCallback(async (form: HTMLFormElement) => {
    const field = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value;
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: field("name"), email: field("email"), trap: field("bx_7q") }),
      });
      if (res.ok) return setStatus("sent");
      const body = await res.json().catch(() => null);
      setError(body?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Couldn’t connect. Check your internet and try again.");
    }
    setStatus("error");
  }, []);

  // Restore the page whichever way the dialog ends (our own close, or the browser's).
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.addEventListener("close", cleanup);
    return () => {
      dialog?.removeEventListener("close", cleanup);
      cleanup();
    };
  }, [cleanup]);

  return (
    <MembershipModalContext.Provider value={{ open, slotRef }}>
      {children}
      <dialog
        ref={dialogRef}
        tabIndex={-1}
        data-lenis-prevent
        aria-labelledby="membership-title"
        onCancel={(e) => {
          // Esc: play the closing animation instead of vanishing.
          e.preventDefault();
          close();
        }}
        className="fixed inset-0 m-0 size-full max-h-none max-w-none items-center justify-center overflow-hidden border-0 bg-transparent p-0 outline-none open:flex backdrop:bg-transparent"
      >
        <div ref={scrimRef} onClick={close} className="absolute inset-0 bg-[rgb(40_28_18/0.62)]" />

        <div
          ref={flyRef}
          className="relative aspect-[420/264] min-h-[300px] w-[min(560px,calc(100%-32px))] [perspective:1600px]"
        >
          <div ref={flipRef} className="absolute inset-0 [transform-style:preserve-3d]">
            <div className="absolute inset-0 [backface-visibility:hidden]">
              <LoyaltyCardFront />
            </div>
            <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
              <CardBack status={status} error={error} nameRef={nameRef} onSubmit={submit} onDone={close} />
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute -top-12 right-0 z-10 grid size-11 cursor-pointer place-items-center text-[32px] leading-none text-cream/80 hover:text-white"
          >
            ×
          </button>
        </div>
      </dialog>
    </MembershipModalContext.Provider>
  );
}

const inputClass =
  "w-full border-0 border-b border-[#6e6a64] bg-transparent py-2.5 text-base text-ink outline-none " +
  "placeholder:font-mono placeholder:text-[11px] placeholder:tracking-[0.1em] placeholder:text-[#3a3631]/70 " +
  "focus-visible:border-walnut focus-visible:shadow-[0_1px_0_0_var(--color-walnut)]";

/** The reverse of the loyalty card: same steel, same logo and type, with the waitlist form on it. */
function CardBack({
  status,
  error,
  nameRef,
  onSubmit,
  onDone,
}: {
  status: Status;
  error: string;
  nameRef: RefObject<HTMLInputElement | null>;
  onSubmit: (form: HTMLFormElement) => void;
  onDone: () => void;
}) {
  const sent = status === "sent";
  const sending = status === "sending";
  const footer = (action: React.ReactNode) => (
    <div className="flex items-center justify-between gap-4">
      <span className="font-mono text-[10px] tracking-[0.06em] text-[#3a3631] sm:text-[11px]">
        COUPÉ™ ©2026
      </span>
      {action}
    </div>
  );
  const pill =
    "cursor-pointer rounded-full bg-walnut px-6 py-2.5 text-sm font-semibold text-cream transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-walnut-dark active:scale-[0.97] disabled:cursor-default disabled:opacity-60 disabled:active:scale-100 sm:py-3 sm:text-[15px]";

  return (
    <div className="steel relative box-border flex size-full flex-col gap-3 overflow-hidden rounded-xl p-5 sm:p-8">
      <div className="steel-grain absolute inset-0" />
      <div className="relative flex items-start justify-between">
        <div className="logo-mask h-[34px] w-[72px] bg-walnut sm:h-[47px] sm:w-[100px]" />
        <div className="text-right font-mono text-[10px] leading-normal tracking-[0.06em] text-[#3a3631]">
          THE REGULARS
          <br />
          {sent ? "YOU’RE ON THE LIST" : "COMING SOON"}
        </div>
      </div>

      {sent ? (
        <div className="relative flex flex-1 flex-col justify-between gap-3">
          <div className="flex flex-col gap-2">
            <h3
              id="membership-title"
              className="font-serif text-[34px] font-normal leading-none sm:text-[44px]"
            >
              See you soon.
            </h3>
            <p className="text-sm leading-normal text-[#3a3631] sm:text-[15px]">
              We’ll message you the moment membership opens.
            </p>
          </div>
          {footer(
            <button type="button" onClick={onDone} className={pill}>
              Done
            </button>,
          )}
        </div>
      ) : (
        <form
          className="relative flex flex-1 flex-col justify-between gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!sending) onSubmit(e.currentTarget);
          }}
        >
          <div className="flex flex-col gap-1.5">
            <h3
              id="membership-title"
              className="font-serif text-[28px] font-normal leading-none sm:text-[36px]"
            >
              Worth the wait.
            </h3>
            {status === "error" ? (
              <p role="alert" className="mb-1 text-[13px] leading-normal text-[#8a2b1c] sm:text-sm">
                {error}
              </p>
            ) : (
              <p className="mb-1 text-[13px] leading-normal text-[#3a3631] sm:text-sm">
                We’ll email you once, when membership opens.
              </p>
            )}
            <input
              ref={nameRef}
              name="name"
              required
              maxLength={80}
              autoComplete="name"
              aria-label="Name"
              placeholder="NAME"
              className={inputClass}
            />
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              aria-label="Email"
              placeholder="EMAIL"
              className={inputClass}
            />
            {/* Honeypot: invisible to people, tempting to bots. */}
            <input
              name="bx_7q"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="pointer-events-none absolute size-0 opacity-0"
            />
          </div>
          {footer(
            <button type="submit" disabled={sending} className={pill}>
              {sending ? "Sending…" : "Notify me"}
            </button>,
          )}
        </form>
      )}
    </div>
  );
}

/** The loyalty card shown in the membership section. The dialog's card lifts off from here. */
export function MemberCardSlot() {
  const { slotRef } = useMembershipModal();
  return (
    <div ref={slotRef} className="aspect-[420/264] w-full max-w-[420px] -rotate-4">
      <LoyaltyCardFront />
    </div>
  );
}

export function MemberButton({
  className,
  children = "Become a member",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const { open } = useMembershipModal();
  return (
    <button type="button" onClick={open} className={`cursor-pointer ${className ?? ""}`}>
      {children}
    </button>
  );
}
