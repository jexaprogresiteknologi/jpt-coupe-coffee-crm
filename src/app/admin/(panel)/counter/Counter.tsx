"use client";

import { useState } from "react";
import { field, LevelBadge, Panel, primaryButton, quietButton, Tag } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";
import type { CounterMember } from "@/crm/rewards/counter";
import { BENEFIT_LIMIT_NAMES } from "@/crm/tiers";

type Message = { ok: boolean; text: string };
type Redeemed = { memberId: string; memberName: string; memberNo: number; rewardName: string; stampCost: number };

const bigField = `${field} min-h-12 text-lg`;

function Notice({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-3 text-base font-medium ${message.ok ? "bg-tile text-ink" : "bg-[#f4dcd6] text-[#8a2b1c]"}`}
    >
      {message.text}
    </p>
  );
}

export function Counter() {
  const [code, setCode] = useState("");
  const [query, setQuery] = useState("");
  const [member, setMember] = useState<CounterMember | null>(null);
  const [codeMessage, setCodeMessage] = useState<Message | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  /** One per benefit per look-up: a double press records it once. */
  const [requests, setRequests] = useState<Record<string, string>>({});

  async function load(body: { query: string } | { memberId: string }) {
    const res = await postJson("/api/admin/counter/lookup", body);
    if (!res.ok) {
      setMember(null);
      setMessage({ ok: false, text: res.error });
      return;
    }
    const found = (res.data as { member: CounterMember }).member;
    setMember(found);
    setRequests(Object.fromEntries(found.benefits.map((b) => [b.id, crypto.randomUUID()])));
  }

  async function redeem(value: string) {
    setBusy(true);
    setCodeMessage(null);
    const res = await postJson("/api/admin/counter/redeem", { code: value });
    setBusy(false);
    if (!res.ok) return setCodeMessage({ ok: false, text: res.error });
    const done = res.data as Redeemed;
    setCode("");
    setCodeMessage({ ok: true, text: `Give ${done.memberName} (#${done.memberNo}): ${done.rewardName}. ${done.stampCost} stamps used.` });
    if (member?.id === done.memberId) await load({ memberId: member.id });
  }

  async function act(path: string, body: object, done: string) {
    if (!member) return;
    setBusy(true);
    setMessage(null);
    const res = await postJson(path, body);
    setMessage(res.ok ? { ok: true, text: done } : { ok: false, text: res.error });
    await load({ memberId: member.id });
    setBusy(false);
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="Reward code">
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void redeem(code);
            }}
          >
            <input
              aria-label="Reward code"
              placeholder="RG-7K4Q9M"
              value={code}
              required
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className={`${bigField} font-mono tracking-widest`}
            />
            <button type="submit" disabled={busy} className={`${primaryButton} min-h-12`}>
              Use code
            </button>
            <Notice message={codeMessage} />
          </form>
        </Panel>
        <Panel title="Find a member">
          <form
            role="search"
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setMessage(null);
              void load({ query });
            }}
          >
            <input
              aria-label="Member number or phone number"
              placeholder="Member number or phone"
              value={query}
              required
              autoComplete="off"
              inputMode="tel"
              onChange={(e) => setQuery(e.target.value)}
              className={bigField}
            />
            <button type="submit" disabled={busy} className={`${quietButton} min-h-12`}>
              Look up
            </button>
          </form>
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Notice message={message} />
        {member && (
          <>
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-5">
                <div className="min-w-0">
                  <h2 className="break-words font-serif text-3xl text-ink">{member.name}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-body">
                    #{member.memberNo} · phone {member.phone} <LevelBadge tier={member.tier} />
                    {member.blocked && <Tag tone="bad">Blocked</Tag>}
                  </p>
                </div>
                <p className="text-right">
                  <span className="block text-4xl font-semibold text-ink">{member.stamps}</span>
                  <span className="text-sm text-muted">stamps (card of {member.cardSize})</span>
                </p>
              </div>
              {member.code && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rule bg-paper/70 p-3">
                  <p className="text-sm text-body">
                    Has an open code for <strong className="text-ink">{member.code.rewardName}</strong>:{" "}
                    <strong className="font-mono text-ink">{member.code.code}</strong>
                  </p>
                  {member.code.inPos ? (
                    <p className="text-sm text-muted">Enter it in the Runchise cashier app.</p>
                  ) : (
                    <button type="button" disabled={busy} className={primaryButton} onClick={() => void redeem(member.code!.code)}>
                      Use code
                    </button>
                  )}
                </div>
              )}
            </Panel>
            {!member.confirmed && (
              <Panel title="Phone number not confirmed">
                <div className="flex flex-col items-start gap-3 text-sm text-body">
                  <p>
                    Check that a WhatsApp message with code <strong className="font-mono text-ink">{member.checkCode}</strong>{" "}
                    came from <strong className="text-ink">{member.phone}</strong>, or that they show it on that phone. Until
                    then they can&apos;t use benefits or rewards.
                  </p>
                  <button
                    type="button"
                    disabled={busy || member.blocked}
                    className={primaryButton}
                    onClick={() => void act(`/api/admin/members/${member.id}/confirm-phone`, {}, "Number confirmed.")}
                  >
                    Confirm number
                  </button>
                </div>
              </Panel>
            )}
            <Panel title="Benefits">
              {member.benefits.length === 0 && <p className="text-sm text-muted">None at this level.</p>}
              <ul className="flex flex-col divide-y divide-rule">
                {member.benefits.map((benefit) => (
                  <li key={benefit.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-base text-ink">{benefit.text}</p>
                      <p className="text-xs text-muted">{BENEFIT_LIMIT_NAMES[benefit.limit]}</p>
                    </div>
                    {benefit.state === "used" && <Tag>Already given</Tag>}
                    {benefit.state === "not_now" && <Tag>Not their birthday month</Tag>}
                    {benefit.state === "available" && (
                      <button
                        type="button"
                        disabled={busy || member.blocked || !member.confirmed}
                        className={primaryButton}
                        onClick={() =>
                          void act(
                            "/api/admin/counter/benefit",
                            { memberId: member.id, benefitId: benefit.id, requestId: requests[benefit.id] },
                            `Recorded. Give: ${benefit.text}`,
                          )
                        }
                      >
                        Give
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
