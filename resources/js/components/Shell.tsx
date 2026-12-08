import type { ReactNode } from 'react';
import { DitherWave } from './DitherWave';

type Tone = 'wait' | 'ok' | 'error';

export function Shell({
    mode,
    tag,
    tone,
    pulse,
    children,
}: {
    mode: string;
    tag: string;
    tone: Tone;
    pulse: unknown;
    children: ReactNode;
}) {
    return (
        <div className="dot-grid relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#07080a] px-4 py-10 font-mono text-[11px] text-zinc-400">
            <div className="scanlines pointer-events-none absolute inset-0" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.75))]" />

            <main className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-white/[0.07] bg-[#141518] p-5 shadow-[0_10px_40px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.04)]">
                <header className="flex items-start justify-between">
                    <div className="leading-tight tracking-wide text-zinc-500 uppercase">
                        <div className="text-zinc-200">QRDrop / {mode}</div>
                        <div>Peer-to-peer · WebRTC</div>
                    </div>
                    <Tag tone={tone}>{tag}</Tag>
                </header>

                <div className="hatch my-4 h-2 text-zinc-800" />

                <div className="flex flex-col gap-4">{children}</div>

                <DitherWave trigger={pulse} />
            </main>
        </div>
    );
}

function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
    const color = { wait: 'bg-[#ff9f1c] animate-pulse', ok: 'bg-[#3ddc84]', error: 'bg-[#ff3b3b]' }[tone];
    return (
        <span
            aria-live="polite"
            className={`rounded-sm px-1.5 text-[9px] font-bold tracking-widest text-black uppercase ${color}`}
        >
            {children}
        </span>
    );
}

export function Rows({ children }: { children: ReactNode }) {
    return <dl className="divide-y divide-white/[0.05] rounded-2xl bg-white/[0.04] px-4">{children}</dl>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-zinc-500 uppercase">{label}</dt>
            <dd className="min-w-0 truncate font-sans text-[13px] text-zinc-100">{children}</dd>
        </div>
    );
}

export function PillButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
    return (
        <button
            type="button"
            {...props}
            className="cursor-pointer rounded-full bg-white px-4 py-2.5 font-sans text-sm font-medium text-black transition hover:-translate-y-px hover:bg-zinc-200 hover:shadow-[0_6px_24px_-6px_rgba(255,255,255,0.45)] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:translate-y-0 disabled:hover:bg-white disabled:hover:shadow-none"
        >
            {children}
        </button>
    );
}

export function ProgressDots({
    label,
    detail = '',
    done,
    size,
    color,
}: {
    label: string;
    detail?: string;
    done: number;
    size: number;
    color: string;
}) {
    const value = size ? done / size : 1;
    const count = 32;
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuenow={Math.round(value * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
        >
            <div className="flex justify-between uppercase">
                <span className="truncate pr-4 text-zinc-300 normal-case">{label}</span>
                <span className="shrink-0 text-zinc-500 tabular-nums">
                    {detail && `${detail} · `}
                    <span className="text-zinc-300">{Math.round(value * 100)}%</span>
                </span>
            </div>
            <div className="mt-1.5 flex gap-[3px]">
                {Array.from({ length: count }, (_, i) => (
                    <span
                        key={i}
                        className="h-3 flex-1 rounded-[1px]"
                        style={{ background: i / count < value ? color : 'rgb(255 255 255 / 0.06)' }}
                    />
                ))}
            </div>
        </div>
    );
}
