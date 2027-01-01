import { AnimatePresence, motion } from 'motion/react';
import React, { useState } from 'react';

export interface SceneSlide {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  readonly caption: string;
  readonly brighten?: boolean;
}

export const ADAMA_OROMIA_SCENES: readonly SceneSlide[] = [
  {
    id: 'adama-minibus-boulevard',
    label: 'Adama Minibuses',
    src: '/assets/media/images_e888d645.jfif',
    caption: 'Adama Minibus & Bus Boulevard',
  },
  {
    id: 'adama-avenue',
    label: 'City Avenue',
    src: '/assets/media/images__1__780ab7bd.jfif',
    caption: 'Adama Main Transit Avenue',
  },
  {
    id: 'oromia-flag',
    label: 'Oromia Flag',
    src: '/assets/media/oromia-regional-flag-republic-ethiopia-vector-illustration-blue-sky-background-oromia-regional-flag-republic-ethiopia-204792837_1aac860a.webp',
    caption: 'Oromia Regional Flag',
  },
  {
    id: 'adama-monument',
    label: 'Adama Monument',
    src: '/assets/media/Adama-Monument-1024x985_9cdb5e84.jpg',
    caption: 'Adama Landmark Monument',
  },
  {
    id: 'adama-plaza',
    label: 'Odaa Plaza',
    src: '/assets/media/images__2__89c4abfb.jfif',
    caption: 'Adama Odaa Plaza',
    brighten: true,
  },
] as const;

interface DaylightSceneBackgroundProps {
  activeIndex: number;
  scenes?: readonly SceneSlide[];
  showMosaic?: boolean;
  scrimVariant?: 'hero' | 'banner';
  intervalMs?: number;
}

export const DaylightSceneBackground: React.FC<DaylightSceneBackgroundProps> = ({
  activeIndex,
  scenes = ADAMA_OROMIA_SCENES,
  showMosaic = false,
  scrimVariant = 'hero',
  intervalMs = 60_000,
}) => {
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const safeIdx = ((activeIndex % scenes.length) + scenes.length) % scenes.length;
  const activeScene = scenes[safeIdx];

  function markFailed(id: string) {
    setFailedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }

  // Royal blue-sky scrim on hero (matching the navy-blue & vibrant green mockup, never black)
  const scrimGradient =
    scrimVariant === 'hero'
      ? 'linear-gradient(96deg, rgba(11, 37, 69, 0.90) 0%, rgba(16, 62, 122, 0.78) 42%, rgba(2, 132, 199, 0.28) 74%, rgba(56, 189, 248, 0.14) 100%)'
      : 'linear-gradient(100deg, rgba(255, 255, 255, 0.93) 0%, rgba(246, 251, 255, 0.82) 56%, rgba(240, 249, 255, 0.52) 100%)';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none overflow-hidden ${
        scrimVariant === 'hero'
          ? 'bg-gradient-to-br from-[#0B2545] via-[#134E8E] to-[#38BDF8]'
          : 'bg-gradient-to-br from-sky-100 via-white to-emerald-50'
      }`}
    >
      {/* Smooth Ken Burns Pan & Zoom Crossfade Across Minibus & Adama Scenes */}
      <AnimatePresence mode="sync">
        {!failedIds[activeScene.id] && (
          <motion.img
            key={activeScene.id}
            src={activeScene.src}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => markFailed(activeScene.id)}
            initial={{ opacity: 0, scale: 1.08, x: 16 }}
            animate={{
              opacity: showMosaic ? 0.78 : 0.72,
              scale: 1,
              x: 0,
            }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{
              opacity: { duration: 1.1, ease: [0.16, 1, 0.3, 1] },
              scale: { duration: 14, ease: 'easeOut' },
              x: { duration: 14, ease: 'easeOut' },
            }}
            className={`absolute inset-0 w-full h-full object-cover object-center will-change-transform ${
              activeScene.brighten ? 'brightness-125' : ''
            }`}
          />
        )}
      </AnimatePresence>

      {/* Right-Side Bright Minibus & Adama Transit Vista on Hero */}
      {showMosaic && (
        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="hidden lg:grid absolute right-0 top-0 bottom-0 w-[55%] grid-cols-6 grid-rows-6 opacity-90 will-change-transform"
        >
          {scenes.slice(0, 5).map((sc, i) => {
            const spans = [
              'col-span-4 row-span-4',
              'col-span-2 row-span-2',
              'col-span-2 row-span-2',
              'col-span-3 row-span-2',
              'col-span-3 row-span-2',
            ];
            const isHighlighted = i === safeIdx;
            return (
              <div
                key={sc.id}
                className={`${spans[i] || 'col-span-2 row-span-2'} relative overflow-hidden`}
              >
                {!failedIds[`mosaic-${sc.id}`] && (
                  <motion.img
                    src={sc.src}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => markFailed(`mosaic-${sc.id}`)}
                    animate={{
                      scale: isHighlighted ? 1.04 : 1,
                      opacity: isHighlighted ? 1 : 0.85,
                    }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    className={`w-full h-full object-cover ${
                      i === 3 ? 'object-top' : 'object-center'
                    } ${sc.brighten ? 'brightness-125' : ''}`}
                  />
                )}
              </div>
            );
          })}
        </motion.div>
      )}

      {/* Ambient Sky Light Glow (Compositor-Only) */}
      <motion.div
        animate={{
          x: [0, 24, -10, 0],
          y: [0, -12, 8, 0],
          opacity: [0.25, 0.45, 0.3, 0.25],
        }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-20 right-1/4 w-[420px] h-[420px] rounded-full will-change-transform"
        style={{
          background:
            scrimVariant === 'hero'
              ? 'radial-gradient(circle, rgba(56, 189, 248, 0.42) 0%, rgba(11, 37, 69, 0) 70%)'
              : 'radial-gradient(circle, rgba(186, 230, 253, 0.55) 0%, rgba(255, 255, 255, 0) 70%)',
        }}
      />

      {/* Measured Scrim */}
      <div className="absolute inset-0" style={{ background: scrimGradient }} />

      {/* Subtle 1-Minute Cycle Progress Hairline at Top Edge */}
      <motion.div
        key={`progress-${safeIdx}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: intervalMs / 1000, ease: 'linear' }}
        style={{ transformOrigin: '0% 50%' }}
        className={`absolute top-0 left-0 right-0 h-[2px] will-change-transform ${
          scrimVariant === 'hero' ? 'bg-[#22C55E]/65' : 'bg-[#065F46]/35'
        }`}
      />
    </div>
  );
};
