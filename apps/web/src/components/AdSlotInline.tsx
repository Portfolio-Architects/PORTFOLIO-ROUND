import { useEffect, useRef } from 'react';

interface AdSlotInlineProps {
  enabled: boolean;
  label: string;
  adsenseClient: string;
  slotId: string;
}

/**
 * Renders ONLY when ads.enabled === true AND both adsenseClient (ca-pub-...) and numeric slotId are valid.
 * Never outputs empty placeholder boxes on public pages (AdSense thin/under-construction defense).
 */
export function AdSlotInline({ enabled, label, adsenseClient, slotId }: AdSlotInlineProps) {
  const pushedRef = useRef(false);
  const cleanSlot = slotId.trim();
  const cleanClient = adsenseClient.trim();
  const isValidClient = /^ca-pub-\d{10,20}$/.test(cleanClient);
  const isPureNumericSlot = /^\d{6,20}$/.test(cleanSlot);
  const canRender = enabled && isValidClient && isPureNumericSlot;

  useEffect(() => {
    if (!canRender || pushedRef.current) return;
    pushedRef.current = true;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
    } catch {
      // AdSense script blocked or not yet loaded — non-fatal
    }
  }, [canRender]);

  if (!canRender) return null;

  return (
    <aside
      aria-label="광고"
      data-ad-slot="feed-inline"
      className="border-y border-[var(--border-hairline)] bg-[var(--surface-recessed)] px-4 py-4 text-left"
    >
      <div className="mb-1.5 text-[11px] font-semibold leading-[1.3] text-[var(--ink-muted)]">
        {label || '광고'}
      </div>
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={cleanClient}
        data-ad-slot={cleanSlot}
        data-ad-format="fluid"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
