import type { Metadata } from "next";
import { Suspense } from "react";
import { UnsubscribeButton } from "./UnsubscribeButton";

export const metadata: Metadata = { title: "Email preferences", robots: { index: false } };

export default function UnsubscribePage(props: PageProps<"/unsubscribe">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <h1 className="font-serif text-4xl text-ink">Stop offers by email?</h1>
      <p className="text-base text-body">You will still get sign-in codes and notices about your account.</p>
      <Suspense>
        <Confirm searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

// A button, not the visit itself: mail scanners open links.
async function Confirm({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  const { m, t } = await searchParams;
  return <UnsubscribeButton m={typeof m === "string" ? m : ""} t={typeof t === "string" ? t : ""} />;
}
