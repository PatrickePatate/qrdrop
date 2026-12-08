import { useState } from 'react';
import { formatBytes, rate } from '../lib/peer';
import type { Received, Session, State } from '../lib/session';
import { PillButton, ProgressDots, Row, Rows } from './Shell';

/** Both peers get the same panel: the data channel carries files in each direction independently... */
export function Transfer({ state, session, room }: { state: State; session: Session | null; room: string }) {
    const [files, setFiles] = useState<File[]>([]);
    const [dragging, setDragging] = useState(false);
    const canSend = state.phase === 'linked' || state.phase === 'reconnecting';

    function send() {
        session?.enqueue(files);
        setFiles([]);
    }

    return (
        <>
            {canSend && (
                <>
                    <label
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragging(false);
                            setFiles((f) => [...f, ...e.dataTransfer.files]);
                        }}
                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-dashed px-6 py-7 text-center transition focus-within:border-white/60 hover:border-white/40 hover:bg-white/[0.03] ${dragging ? 'border-white/60 bg-white/[0.06]' : 'border-white/15'}`}
                    >
                        <span className="font-sans text-4xl font-medium tracking-tight text-zinc-100 tabular-nums">
                            {String(files.length).padStart(2, '0')}
                        </span>
                        <span className="uppercase">
                            {files.length ? 'Files ready' : dragging ? 'Drop to add' : 'Choose or drop files'}
                        </span>
                        <input
                            type="file"
                            multiple
                            className="sr-only"
                            onChange={(e) => {
                                setFiles((f) => [...f, ...(e.target.files ?? [])]);
                                e.target.value = '';
                            }}
                        />
                    </label>

                    {files.length > 0 && (
                        <Rows>
                            {files.map((f, i) => (
                                <Row key={i} label={formatBytes(f.size)}>
                                    {f.name}
                                </Row>
                            ))}
                        </Rows>
                    )}

                    <PillButton disabled={!files.length} onClick={send}>
                        {files.length ? `Send ${files.length} file${files.length > 1 ? 's' : ''}` : 'Send'}
                    </PillButton>
                </>
            )}

            {state.phase === 'reconnecting' && (
                <p className="text-center text-[#ff9f1c] uppercase">
                    Connection lost · reconnecting, transfers will resume
                </p>
            )}

            {state.queue.length > 0 && state.outgoing && (
                <ProgressDots
                    label={`↑ ${state.outgoing.name}${state.queue.length > 1 ? ` (+${state.queue.length - 1} queued)` : ''}`}
                    detail={rate(state.outgoing)}
                    done={state.outgoing.done}
                    size={state.outgoing.size}
                    color="#818cf8"
                />
            )}
            {state.incoming && (
                <ProgressDots
                    label={`↓ ${state.incoming.name}`}
                    detail={rate(state.incoming)}
                    done={state.incoming.done}
                    size={state.incoming.size}
                    color="#3ddc84"
                />
            )}

            <Rows>
                <Row label="Room">{room.slice(0, 8).toUpperCase()}</Row>
                <Row label="Route">{state.route}</Row>
            </Rows>

            {state.received.length > 0 && (
                <ul className="flex flex-col gap-2" aria-label="Received files">
                    {state.received.map((r) => (
                        <ReceivedFile key={r.id} received={r} />
                    ))}
                </ul>
            )}
        </>
    );
}

function ReceivedFile({ received: { file, url } }: { received: Received }) {
    const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

    return (
        <li className="flex items-center gap-2">
            <a
                href={url}
                download={file.name}
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 rounded-full border border-white/15 px-4 py-2.5 font-sans text-sm text-zinc-100 transition hover:border-white/40 hover:bg-white/10"
            >
                <span className="truncate font-medium">↓ {file.name}</span>
                <span className="shrink-0 text-xs text-zinc-400">{formatBytes(file.size)} · Save</span>
            </a>
            {canShare && (
                <button
                    type="button"
                    onClick={() => navigator.share({ files: [file], title: file.name }).catch(() => {})}
                    className="cursor-pointer rounded-full bg-white px-4 py-2.5 font-sans text-sm font-medium text-black transition hover:bg-zinc-200"
                >
                    Share
                </button>
            )}
        </li>
    );
}
