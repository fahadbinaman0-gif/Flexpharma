"use server";

import { headers } from "next/headers";

/**
 * Website contact form (owner, 2026-12-23): the floating message
 * panel sends from the site itself — the visitor never leaves for
 * WhatsApp. There is no inquiries table, so the message is emailed
 * via Resend (same verified sender as staff invites,
 * noreply@flexpharma.bond) to the owner's inbox
 * Flexpharmabd@gmail.com. Without RESEND_API_KEY or on a send
 * failure it returns an honest error — never a fake "sent".
 *
 * Spam basics: a honeypot field bots fill in (silently accepted,
 * never emailed) and a per-IP rate limit (in-memory, per server
 * instance — basic protection, not a hard guarantee).
 */
export type ContactResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "rate" | "sendFailed" };

const OWNER_INBOX = "Flexpharmabd@gmail.com";
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter(
    (at) => now - at < RATE_WINDOW_MS,
  );
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export async function sendContactMessage(input: {
  name: string;
  phone: string;
  message: string;
  /** Honeypot — real visitors never see or fill this. */
  company: string;
}): Promise<ContactResult> {
  if (input.company.trim()) return { ok: true };

  const name = input.name.trim().slice(0, 80);
  const phone = input.phone.trim().slice(0, 30);
  const message = input.message.trim().slice(0, 2000);
  if (message.length < 3) return { ok: false, error: "invalid" };
  if (phone && !/^[+\d][\d\s-]*$/.test(phone)) {
    return { ok: false, error: "invalid" };
  }

  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return { ok: false, error: "rate" };

  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "sendFailed" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Flexpharma <noreply@flexpharma.bond>",
        to: [OWNER_INBOX],
        subject: name
          ? `Flexpharma website message — ${name}`
          : "Flexpharma website message",
        text:
          `New message from the Flexpharma website.\n\n` +
          `Name: ${name || "—"}\n` +
          `Phone: ${phone || "—"}\n\n` +
          `${message}\n`,
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: "sendFailed" };
  } catch {
    return { ok: false, error: "sendFailed" };
  }
}
