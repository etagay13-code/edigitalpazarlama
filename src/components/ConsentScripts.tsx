"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { CONSENT_CHANGE, readConsent, type Consent } from "@/lib/consent";

type Integrations = {
  gtm: string | null;
  ga4: string | null;
  clarity: string | null;
  hotjar: string | null;
  metaPixel: string | null;
};

type GtagWindow = { gtag?: (...args: unknown[]) => void };

const g = (on: boolean) => (on ? "granted" : "denied");

// Analiz betikleri "Statistik", reklam betikleri (Meta Pixel, Google Ads
// sinyalleri) "Marketing" onayıyla yüklenir. Hiçbiri yoksa sayfaya hiçbir
// üçüncü taraf betiği girmez (TDDDG § 25 — Consent Mode "basic").
export function ConsentScripts({ integrations: i }: { integrations: Integrations }) {
  const [stats, setStats] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const c = readConsent();
    setStats(!!c?.stats);
    setMarketing(!!c?.marketing);
    const on = (e: Event) => {
      const d = (e as CustomEvent<Consent>).detail;
      setStats(d.stats);
      setMarketing(d.marketing);
    };
    window.addEventListener(CONSENT_CHANGE, on);
    return () => window.removeEventListener(CONSENT_CHANGE, on);
  }, []);

  // Sayfa yenilenmeden onay genişletilirse (ör. sonradan Marketing açıldı)
  // Google etiketine güncel durumu bildir.
  useEffect(() => {
    (window as unknown as GtagWindow).gtag?.("consent", "update", {
      analytics_storage: g(stats),
      ad_storage: g(marketing),
      ad_user_data: g(marketing),
      ad_personalization: g(marketing),
    });
  }, [stats, marketing]);

  // İstemci tarafı sayfa geçişlerinde Pixel'e PageView gönder (ilk yükleme
  // zaten init betiğinde sayılıyor).
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq?.("track", "PageView");
  }, [pathname]);

  if (!stats && !marketing) return null;

  // Consent Mode v2 — varsayılan durum onay kararını birebir yansıtır.
  const consentDefault = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
    gtag('consent','default',{analytics_storage:'${g(stats)}',ad_storage:'${g(marketing)}',ad_user_data:'${g(marketing)}',ad_personalization:'${g(marketing)}'});`;

  return (
    <>
      {(i.gtm || i.ga4) && (
        <Script id="consent-default" strategy="afterInteractive">
          {consentDefault}
        </Script>
      )}

      {/* Meta Pixel — yalnızca Marketing onayıyla. */}
      {marketing && i.metaPixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
            n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
            document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init','${i.metaPixel}');fbq('track','PageView');`}
        </Script>
      )}

      {/* Google Tag Manager */}
      {i.gtm && (
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','${i.gtm}');`}
        </Script>
      )}

      {/* Google Analytics 4 — yalnızca GTM YOKKEN doğrudan yüklenir.
          GTM varsa GA4 zaten konteynerdeki Google etiketiyle geliyor; ikisini
          birden yüklemek aynı sayfa görüntülemesini iki kez sayar. */}
      {!i.gtm && i.ga4 && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${i.ga4}`}
            strategy="afterInteractive"
          />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${i.ga4}');`}
          </Script>
        </>
      )}

      {/* Microsoft Clarity */}
      {stats && i.clarity && (
        <Script id="clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){
            c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
            t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
            y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
            })(window, document, "clarity", "script", "${i.clarity}");`}
        </Script>
      )}

      {/* Hotjar */}
      {stats && i.hotjar && (
        <Script id="hotjar" strategy="afterInteractive">
          {`(function(h,o,t,j,a,r){h.hj=h.hj||function(){(h.hj.q=h.hj.q||[]).push(arguments)};
            h._hjSettings={hjid:${i.hotjar},hjsv:6};
            a=o.getElementsByTagName('head')[0];r=o.createElement('script');r.async=1;
            r.src=t+h._hjSettings.hjid+j+h._hjSettings.hjsv;
            a.appendChild(r);})(window,document,'https://static.hotjar.com/c/hotjar-','.js?sv=');`}
        </Script>
      )}
    </>
  );
}
