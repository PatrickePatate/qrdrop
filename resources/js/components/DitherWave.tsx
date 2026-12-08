import { useEffect, useRef } from 'react';

const CELL = 6;
const DURATION = 1400;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PALETTE = ['#ff3b3b', '#ff9f1c', '#ffe14d', '#3ddc84', '#38bdf8', '#818cf8', '#f472b6'];

/** Sweeps a band of ordered-dithered multicolor pixels across its parent whenever `trigger` changes... */
export function DitherWave({ trigger }: { trigger: unknown }) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const ctx = canvas.getContext('2d')!;
        const cols = Math.ceil(canvas.offsetWidth / CELL);
        const rows = Math.ceil(canvas.offsetHeight / CELL);
        canvas.width = cols * CELL;
        canvas.height = rows * CELL;

        const start = performance.now();
        let frame = 0;

        const draw = (now: number) => {
            const t = Math.min((now - start) / DURATION, 1);
            const center = -0.4 + 1.9 * t;
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++) {
                    const u = x / cols + (y / rows) * 0.35 + Math.sin(y / 3 + t * 8) * 0.02;
                    const d = (u - center) / 0.14;
                    const intensity = Math.exp(-d * d) * (1 - t * 0.3);
                    if (intensity <= (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16) continue;

                    ctx.fillStyle = PALETTE[Math.floor(u * 9 + y / 7) % PALETTE.length];
                    ctx.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
                }
            }

            if (t < 1) frame = requestAnimationFrame(draw);
            else ctx.clearRect(0, 0, canvas.width, canvas.height);
        };
        frame = requestAnimationFrame(draw);

        return () => cancelAnimationFrame(frame);
    }, [trigger]);

    return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full mix-blend-screen" />;
}
