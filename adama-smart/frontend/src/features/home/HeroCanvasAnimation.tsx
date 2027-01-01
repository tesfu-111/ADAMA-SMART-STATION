import React, { useEffect, useRef } from 'react';

interface HeroCanvasAnimationProps {
  className?: string;
}

interface TransitPulse {
  routeIdx: number;
  progress: number;
  speed: number;
  size: number;
  color: string;
}

interface SkyParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
}

interface RouteArc {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  label: string;
}

function quadraticPoint(
  t: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
  };
}

export const HeroCanvasAnimation: React.FC<HeroCanvasAnimationProps> = ({
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;
    let smoothX = 0.5;
    let smoothY = 0.5;

    const particles: SkyParticle[] = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.3) * 0.00022,
      vy: (Math.random() - 0.5) * 0.00014,
      radius: 1 + (i % 3) * 0.85,
      alpha: 0.16 + (i % 4) * 0.09,
      phase: Math.random() * Math.PI * 2,
    }));

    const pulses: TransitPulse[] = [
      { routeIdx: 0, progress: 0.08, speed: 0.0019, size: 3.4, color: '#22C55E' },
      { routeIdx: 0, progress: 0.58, speed: 0.0019, size: 2.6, color: '#38BDF8' },
      { routeIdx: 1, progress: 0.25, speed: 0.0016, size: 3.2, color: '#FACC15' },
      { routeIdx: 2, progress: 0.42, speed: 0.0021, size: 3.0, color: '#22C55E' },
      { routeIdx: 3, progress: 0.72, speed: 0.0015, size: 2.8, color: '#38BDF8' },
      { routeIdx: 4, progress: 0.15, speed: 0.0018, size: 3.0, color: '#22C55E' },
    ];

    function resize() {
      if (!canvas) return;
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 320);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function handlePointerMove(e: MouseEvent) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointerY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    }

    function getRoutes(offsetX: number, offsetY: number): RouteArc[] {
      const hubX = width * 0.52 + offsetX * 0.6;
      const hubY = height * 0.58 + offsetY * 0.6;
      return [
        {
          startX: hubX,
          startY: hubY,
          ctrlX: width * 0.34 + offsetX * 0.4,
          ctrlY: height * 0.28 + offsetY * 0.4,
          endX: width * 0.12 + offsetX * 0.2,
          endY: height * 0.22 + offsetY * 0.2,
          label: 'Addis Ababa',
        },
        {
          startX: hubX,
          startY: hubY,
          ctrlX: width * 0.66 + offsetX * 0.5,
          ctrlY: height * 0.34 + offsetY * 0.5,
          endX: width * 0.86 + offsetX * 0.3,
          endY: height * 0.28 + offsetY * 0.3,
          label: 'Bishoftu',
        },
        {
          startX: hubX,
          startY: hubY,
          ctrlX: width * 0.72 + offsetX * 0.4,
          ctrlY: height * 0.68 + offsetY * 0.4,
          endX: width * 0.92 + offsetX * 0.25,
          endY: height * 0.64 + offsetY * 0.25,
          label: 'Asella',
        },
        {
          startX: hubX,
          startY: hubY,
          ctrlX: width * 0.42 + offsetX * 0.4,
          ctrlY: height * 0.82 + offsetY * 0.4,
          endX: width * 0.18 + offsetX * 0.25,
          endY: height * 0.84 + offsetY * 0.25,
          label: 'Hawassa',
        },
        {
          startX: hubX,
          startY: hubY,
          ctrlX: width * 0.62 + offsetX * 0.45,
          ctrlY: height * 0.84 + offsetY * 0.45,
          endX: width * 0.78 + offsetX * 0.3,
          endY: height * 0.86 + offsetY * 0.3,
          label: 'Ziway',
        },
      ];
    }

    function drawFrame(timeMs: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Gentle JavaScript pointer easing
      smoothX += (pointerX - smoothX) * 0.04;
      smoothY += (pointerY - smoothY) * 0.04;
      const offsetX = (smoothX - 0.5) * 28;
      const offsetY = (smoothY - 0.5) * 18;

      const routes = getRoutes(offsetX, offsetY);

      // 1. Draw translucent Adama corridor arcs across the right/mid canvas
      routes.forEach((r) => {
        const grad = ctx.createLinearGradient(r.startX, r.startY, r.endX, r.endY);
        grad.addColorStop(0, 'rgba(34, 197, 94, 0.34)');
        grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');

        ctx.beginPath();
        ctx.moveTo(r.startX, r.startY);
        ctx.quadraticCurveTo(r.ctrlX, r.ctrlY, r.endX, r.endY);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.35;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -(timeMs * 0.015);
        ctx.stroke();
        ctx.setLineDash([]);

        // Destination endpoint node
        ctx.beginPath();
        ctx.arc(r.endX, r.endY, 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.fill();
      });

      // Central Adama hub pulse ring
      const hub = routes[0];
      if (hub) {
        const ringPulse = (Math.sin(timeMs * 0.0024) + 1) * 0.5;
        ctx.beginPath();
        ctx.arc(hub.startX, hub.startY, 9 + ringPulse * 14, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(34, 197, 94, ${0.32 - ringPulse * 0.24})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(hub.startX, hub.startY, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.78)';
        ctx.fill();
      }

      // 2. Animate kinetic minibus light pulses along corridors
      if (!prefersReduced) {
        pulses.forEach((p) => {
          p.progress = (p.progress + p.speed) % 1;
          const r = routes[p.routeIdx % routes.length];
          const pt = quadraticPoint(
            p.progress,
            r.startX,
            r.startY,
            r.ctrlX,
            r.ctrlY,
            r.endX,
            r.endY
          );

          // Soft halo glow
          const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, p.size * 4.5);
          glow.addColorStop(0, p.color);
          glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, p.size * 4.5, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();

          // Bright core
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, p.size * 0.75, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
        });
      }

      // 3. Drifting atmospheric light particles
      particles.forEach((pt) => {
        if (!prefersReduced) {
          pt.x = (pt.x + pt.vx + 1) % 1;
          pt.y = (pt.y + pt.vy + 1) % 1;
        }
        const px = pt.x * width + offsetX * 0.35;
        const py = pt.y * height + offsetY * 0.35;
        const shimmer = 0.65 + 0.35 * Math.sin(timeMs * 0.002 + pt.phase);

        ctx.beginPath();
        ctx.arc(px, py, pt.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${(pt.alpha * shimmer).toFixed(3)})`;
        ctx.fill();
      });

      if (!prefersReduced) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    animId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    />
  );
};
