// Meta Conversions API — form gönderimini sunucudan da "Lead" olarak bildirir.
// Tarayıcı Pixel'i reklam engelleyici / Safari ITP yüzünden olayların bir
// kısmını kaybeder; aynı event_id ile gönderilen sunucu olayı Meta tarafında
// tekilleştirilir (çift sayılmaz).
//
// Yalnızca: (1) META_CAPI_TOKEN tanımlıysa, (2) site_settings.meta_pixel_id
// doluysa, (3) ziyaretçi çerez banner'ında Marketing'i onayladıysa çalışır.
import { createHash } from "crypto";

type MetaInput = {
  pixelId: string | null | undefined;
  meta: unknown;
  email: string;
  phone: string | null;
  name: string;
  formType: string;
  ip: string | null;
  userAgent: string | null;
};

const sha = (v: string) => createHash("sha256").update(v.trim().toLowerCase()).digest("hex");

export async function sendMetaLead(i: MetaInput): Promise<void> {
  const token = process.env.META_CAPI_TOKEN;
  if (!token || !i.pixelId) return;
  const m = (i.meta ?? {}) as { event_id?: string; marketing?: boolean; url?: string; fbp?: string; fbc?: string };
  if (!m.marketing || typeof m.event_id !== "string") return;

  const [fn, ...rest] = i.name.trim().split(/\s+/);
  const phoneDigits = i.phone?.replace(/\D/g, "") ?? "";
  const user_data: Record<string, unknown> = {
    em: [sha(i.email)],
    ...(phoneDigits.length >= 7 ? { ph: [sha(phoneDigits)] } : {}),
    ...(fn ? { fn: [sha(fn)] } : {}),
    ...(rest.length ? { ln: [sha(rest.join(" "))] } : {}),
    ...(i.ip ? { client_ip_address: i.ip.split(",")[0].trim() } : {}),
    ...(i.userAgent ? { client_user_agent: i.userAgent } : {}),
    ...(m.fbp ? { fbp: m.fbp } : {}),
    ...(m.fbc ? { fbc: m.fbc } : {}),
  };

  const body = {
    data: [
      {
        event_name: "Lead",
        event_time: Math.floor(Date.now() / 1000),
        event_id: m.event_id.slice(0, 64),
        action_source: "website",
        event_source_url: typeof m.url === "string" ? m.url.slice(0, 500) : undefined,
        user_data,
        custom_data: { content_name: i.formType },
      },
    ],
    ...(process.env.META_CAPI_TEST_CODE ? { test_event_code: process.env.META_CAPI_TEST_CODE } : {}),
  };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${i.pixelId}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) console.error("meta capi:", res.status, await res.text().catch(() => ""));
  } catch (err) {
    console.error("meta capi:", err);
  }
}
