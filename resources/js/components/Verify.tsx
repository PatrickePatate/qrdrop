import type { Session, State } from '../lib/session';
import { PillButton } from './Shell';

export function Verify({ state, session }: { state: State; session: Session }) {
    if (!state.sas) return <p className="py-8 text-center uppercase">Exchanging security codes…</p>;

    return (
        <>
            <p className="text-center text-zinc-300">
                Check that the other screen shows the same 5 emojis, in the same order.
            </p>
            <ol className="grid grid-cols-5 gap-2" aria-label="Security code">
                {state.sas.map(([emoji, name], i) => (
                    <li key={i} className="flex flex-col items-center gap-1 rounded-2xl bg-white/[0.04] py-3">
                        <span className="text-3xl" aria-hidden>
                            {emoji}
                        </span>
                        <span className="text-[9px] tracking-wide text-zinc-500 uppercase">{name}</span>
                    </li>
                ))}
            </ol>
            {state.confirmed ? (
                <p className="text-center uppercase">Waiting for the other device to confirm…</p>
            ) : (
                <div className="flex flex-col gap-2">
                    <PillButton onClick={() => session.confirm(true)}>They match</PillButton>
                    <button
                        type="button"
                        onClick={() => session.confirm(false)}
                        className="cursor-pointer rounded-full border border-[#ff3b3b]/40 px-4 py-2.5 font-sans text-sm text-[#ff6b6b] transition hover:border-[#ff3b3b] hover:bg-[#ff3b3b]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff3b3b]"
                    >
                        They don't match
                    </button>
                </div>
            )}
            <p className="text-center text-zinc-600">
                Different emojis mean someone could be intercepting the connection.
            </p>
        </>
    );
}
