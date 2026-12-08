import { useEffect, useState } from 'react';
import { formatBytes, rate, receiveFiles, route, sendFile, type Progress, type Route } from '../lib/peer';
import { PillButton, ProgressDots, Row, Rows } from './Shell';

type Received = { name: string; size: number; url: string };

/** Both peers get the same panel: the data channel carries files in each direction independently... */
export function Transfer({
    pc,
    channel,
    room,
    onActivity,
}: {
    pc: RTCPeerConnection;
    channel: RTCDataChannel;
    room: string;
    onActivity: () => void;
}) {
    const [via, setVia] = useState<Route>('Unknown');
    const [files, setFiles] = useState<File[]>([]);
    const [dragging, setDragging] = useState(false);
    const [sending, setSending] = useState(false);
    const [outgoing, setOutgoing] = useState<Progress | null>(null);
    const [incoming, setIncoming] = useState<Progress | null>(null);
    const [received, setReceived] = useState<Received[]>([]);
    const [error, setError] = useState('');

    useEffect(() => {
        route(pc)
            .then(setVia)
            .catch(() => setVia('Unknown'));
        receiveFiles(channel, setIncoming, (file) => {
            setReceived((r) => [{ name: file.name, size: file.size, url: URL.createObjectURL(file) }, ...r]);
            onActivity();
        });
    }, [pc, channel]);

    useEffect(() => () => received.forEach((f) => URL.revokeObjectURL(f.url)), []);

    async function send() {
        setSending(true);
        setError('');
        try {
            for (const file of files) await sendFile(channel, file, setOutgoing);
            setFiles([]);
            onActivity();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setSending(false);
        }
    }

    return (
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
                    if (!sending) setFiles([...e.dataTransfer.files]);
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
                    disabled={sending}
                    onChange={(e) => setFiles([...(e.target.files ?? [])])}
                />
            </label>

            {files.length > 0 && (
                <Rows>
                    {files.map((f) => (
                        <Row key={f.name + f.size} label={formatBytes(f.size)}>
                            {f.name}
                        </Row>
                    ))}
                </Rows>
            )}

            {outgoing && (
                <ProgressDots
                    label={`↑ ${outgoing.name}`}
                    detail={rate(outgoing)}
                    done={outgoing.done}
                    size={outgoing.size}
                    color="#818cf8"
                />
            )}
            {incoming && incoming.done < incoming.size && (
                <ProgressDots
                    label={`↓ ${incoming.name}`}
                    detail={rate(incoming)}
                    done={incoming.done}
                    size={incoming.size}
                    color="#3ddc84"
                />
            )}
            {error && <p className="text-[#ff3b3b]">{error}</p>}

            <PillButton disabled={!files.length || sending} onClick={send}>
                {sending
                    ? 'Sending…'
                    : files.length
                      ? `Send ${files.length} file${files.length > 1 ? 's' : ''}`
                      : 'Send'}
            </PillButton>

            <Rows>
                <Row label="Room">{room.slice(0, 8).toUpperCase()}</Row>
                <Row label="Route">{via}</Row>
            </Rows>

            {received.length > 0 && (
                <ul className="flex flex-col gap-2" aria-label="Received files">
                    {received.map((file) => (
                        <li key={file.url}>
                            <a
                                href={file.url}
                                download={file.name}
                                className="flex cursor-pointer items-center justify-between gap-4 rounded-full border border-white/15 px-4 py-2.5 font-sans text-sm text-zinc-100 transition hover:border-white/40 hover:bg-white/10"
                            >
                                <span className="truncate font-medium">↓ {file.name}</span>
                                <span className="shrink-0 text-xs text-zinc-400">{formatBytes(file.size)} · Save</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
