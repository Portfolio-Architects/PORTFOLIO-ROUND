import { useEffect, useRef, useState } from 'react';
import type { SceneArtView } from '../../lib/investor-life/scene-art.js';

export type ScenePlateVariant = 'hero' | 'birth' | 'play' | 'hub' | 'epilogue';

export interface InvestorLifeScenePlateProps {
  art: SceneArtView;
  variant: ScenePlateVariant;
  priority?: boolean;
  showCaption?: boolean;
  className?: string;
}

interface PlateImageSnapshot {
  src: string;
  objectPosition: string;
  width: number;
  height: number;
  alt: string;
}

export function InvestorLifeScenePlate({
  art,
  variant,
  priority = false,
  showCaption = true,
  className = '',
}: InvestorLifeScenePlateProps) {
  const [baseArt, setBaseArt] = useState<PlateImageSnapshot>(() => ({
    src: art.src,
    objectPosition: art.objectPosition,
    width: art.width,
    height: art.height,
    alt: art.alt,
  }));
  const [incomingReadySrc, setIncomingReadySrc] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const incomingImgRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const displayBase = prefersReducedMotion ? art : baseArt;
  const isTransitioning = !prefersReducedMotion && art.src !== baseArt.src;
  const incomingVisible = isTransitioning && incomingReadySrc === art.src;

  const scheduleReveal = (targetSrc: string) => {
    if (typeof window === 'undefined') {
      setIncomingReadySrc(targetSrc);
      return;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      setIncomingReadySrc(targetSrc);
    });
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Trigger smooth crossfade for already-cached incoming images once mounted at opacity-0
  useEffect(() => {
    if (!isTransitioning) {
      if (
        baseArt.src !== art.src ||
        baseArt.objectPosition !== art.objectPosition ||
        baseArt.alt !== art.alt ||
        baseArt.width !== art.width ||
        baseArt.height !== art.height
      ) {
        setBaseArt({
          src: art.src,
          objectPosition: art.objectPosition,
          width: art.width,
          height: art.height,
          alt: art.alt,
        });
      }
      if (incomingReadySrc !== null) {
        setIncomingReadySrc(null);
      }
      return undefined;
    }
    const el = incomingImgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      const id = window.requestAnimationFrame(() => {
        setIncomingReadySrc(art.src);
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [isTransitioning, art.src, art.objectPosition, art.alt, art.width, art.height, baseArt, incomingReadySrc]);

  // Promote incoming layer to base only after load + fade-in completes
  useEffect(() => {
    if (!incomingVisible) return undefined;
    const timer = window.setTimeout(() => {
      setBaseArt({
        src: art.src,
        objectPosition: art.objectPosition,
        width: art.width,
        height: art.height,
        alt: art.alt,
      });
      setIncomingReadySrc(null);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [incomingVisible, art.src, art.objectPosition, art.width, art.height, art.alt]);

  return (
    <figure
      data-testid="il-scene-plate"
      data-il-scene-plate
      data-il-plate-variant={variant}
      data-scene-art-id={art.id}
      className={`shrink-0 ${className}`.trim()}
    >
      <div
        data-il-scene-frame
        className="relative w-full overflow-hidden border border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)]"
      >
        <img
          src={displayBase.src}
          alt={isTransitioning ? '' : displayBase.alt}
          aria-hidden={isTransitioning ? 'true' : undefined}
          width={displayBase.width}
          height={displayBase.height}
          loading="eager"
          fetchPriority={!isTransitioning && priority ? 'high' : undefined}
          decoding="async"
          style={{ objectPosition: displayBase.objectPosition }}
          className={`block h-full w-full object-cover ${
            isTransitioning ? 'pointer-events-none' : ''
          }`}
        />
        {isTransitioning && (
          <img
            key={art.src}
            ref={incomingImgRef}
            src={art.src}
            alt={art.alt}
            width={art.width}
            height={art.height}
            loading="eager"
            fetchPriority={priority ? 'high' : undefined}
            decoding="async"
            onLoad={() => scheduleReveal(art.src)}
            onError={() => {
              setBaseArt({
                src: art.src,
                objectPosition: art.objectPosition,
                width: art.width,
                height: art.height,
                alt: art.alt,
              });
              setIncomingReadySrc(null);
            }}
            style={{ objectPosition: art.objectPosition }}
            className={`absolute inset-0 block h-full w-full object-cover transition-opacity duration-300 ${
              incomingVisible ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>
      {showCaption && (
        <figcaption
          data-il-scene-caption
          className="mt-1 flex items-baseline justify-between gap-2 text-[10.5px] leading-[1.35] text-[var(--ink-muted)] lg:mt-1.5 lg:text-xs"
        >
          <span className="min-w-0 truncate">
            {art.yearRange ? (
              <>
                <span className="font-mono-num font-semibold text-[var(--ink-secondary)]">
                  {art.yearRange[0]}
                </span>
                <span className="font-mono-num text-[var(--ink-muted)]">~</span>
                <span className="font-mono-num font-semibold text-[var(--ink-secondary)]">
                  {art.yearRange[1]}
                </span>
                <span className="text-[var(--ink-secondary)]">년</span>{' '}
              </>
            ) : art.yearNum !== undefined ? (
              <>
                <span className="font-mono-num font-semibold text-[var(--ink-secondary)]">
                  {art.yearNum}
                </span>
                <span className="text-[var(--ink-secondary)]">년</span>{' '}
              </>
            ) : null}
            <span>{art.captionLabel}</span>
          </span>
          {art.contextLabel && (
            <span className="shrink-0 truncate text-[var(--ink-muted)]">{art.contextLabel}</span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
