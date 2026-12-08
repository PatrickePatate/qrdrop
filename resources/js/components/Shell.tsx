import type { ReactNode } from 'react';

export function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 px-4 py-10 text-slate-100">
            <main className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur">
                <p className="text-xs font-semibold tracking-[0.3em] text-indigo-300 uppercase">QRDrop</p>
                <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
                <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
                <div className="mt-8 flex flex-col gap-6">{children}</div>
            </main>
        </div>
    );
}

export function ProgressBar({ label, done, size }: { label: string; done: number; size: number }) {
    const percent = size ? Math.round((done / size) * 100) : 100;
    return (
        <div
            className="flex flex-col gap-2"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={label}
        >
            <div className="flex justify-between text-sm">
                <span className="truncate pr-4">{label}</span>
                <span className="text-slate-400 tabular-nums">{percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                    className="h-full rounded-full bg-indigo-400 transition-[width]"
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
}

export function Status({ tone, children }: { tone: 'wait' | 'ok' | 'error'; children: ReactNode }) {
    const dot = { wait: 'bg-amber-400 animate-pulse', ok: 'bg-emerald-400', error: 'bg-rose-500' }[tone];
    return (
        <p className="flex items-center gap-2 text-sm text-slate-300" aria-live="polite">
            <span className={`size-2 rounded-full ${dot}`} />
            {children}
        </p>
    );
}
