// Ölçüm katmanı — GTM/GA4 kimliği girilmemiş olsa bile güvenle çağrılabilir.
//
// Olaylar dataLayer'a yazılır; GTM konteyneri bağlandığı anda hepsi otomatik
// akmaya başlar (kod değişikliği gerekmez). GTM yoksa push edilen olay sadece
// dizide birikir, hata vermez.
//
// GA4 tarafında dönüşüm olarak işaretlenmesi gerekenler: generate_lead,
// contact_click, whatsapp_click.

export type AnalyticsEvent =
  // Form gönderimi başarılı — asıl dönüşüm
  | { event: "generate_lead"; form: "contact" | "audit"; service?: string; locale: string; event_id?: string }
  // Formu görüntüledi / doldurmaya başladı
  | { event: "form_start"; form: "contact" | "audit"; locale: string }
  // Telefon, e-posta, WhatsApp tıklaması
  | { event: "contact_click"; method: "phone" | "email" | "maps"; locale: string }
  | { event: "whatsapp_click"; locale: string }
  // CTA butonları — hangi bölümden tıklandığı
  | { event: "cta_click"; label: string; location: string; locale: string }
  // Hesaplayıcı kullanımı
  | { event: "calculator_use"; tool: "roas"; locale: string }
  // Blog etkileşimi
  | { event: "article_read"; slug: string; locale: string };

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: unknown[]) => void;
  }
}

/** Pixel ile sunucu (Conversions API) olayını eşleştirmek için tek kullanımlık kimlik. */
export function newEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Pixel'in tarayıcıya yazdığı _fbp / _fbc çerezleri (CAPI eşleşmesi için). */
export function metaBrowserIds(): { fbp?: string; fbc?: string } {
  if (typeof document === "undefined") return {};
  const get = (n: string) => document.cookie.match(new RegExp(`(?:^|; )${n}=([^;]+)`))?.[1];
  return { fbp: get("_fbp"), fbc: get("_fbc") };
}

/**
 * Forma eklenen Meta verisi. Sunucu CAPI olayını yalnızca ziyaretçi Marketing
 * onayı verdiyse gönderir; onay yoksa bu alan sunucuda yok sayılır.
 */
export function metaPayload(eventId: string) {
  let marketing = false;
  try {
    const raw = localStorage.getItem("edm.consent");
    marketing = !!(raw && JSON.parse(raw).marketing);
  } catch {
    /* yok say */
  }
  return { event_id: eventId, marketing, url: typeof location !== "undefined" ? location.href : undefined, ...metaBrowserIds() };
}

export function track(payload: AnalyticsEvent): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ...payload });

  // Meta Pixel (yalnızca Marketing onayıyla yüklüyse window.fbq vardır).
  const fbq = window.fbq;
  if (!fbq) return;
  if (payload.event === "generate_lead") {
    fbq(
      "track",
      "Lead",
      { content_name: payload.form, content_category: payload.service ?? "" },
      payload.event_id ? { eventID: payload.event_id } : undefined,
    );
  } else if (payload.event === "contact_click" || payload.event === "whatsapp_click") {
    fbq("track", "Contact", { method: payload.event === "whatsapp_click" ? "whatsapp" : payload.method });
  }
}

/** Sayfadaki tüm tel:, mailto: ve WhatsApp bağlantılarını tek noktadan izler. */
export function trackLinkClick(href: string, locale: string): void {
  if (href.startsWith("tel:")) track({ event: "contact_click", method: "phone", locale });
  else if (href.startsWith("mailto:")) track({ event: "contact_click", method: "email", locale });
  else if (href.includes("wa.me") || href.includes("whatsapp")) track({ event: "whatsapp_click", locale });
  else if (href.includes("maps.google")) track({ event: "contact_click", method: "maps", locale });
}
