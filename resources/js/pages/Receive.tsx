import { Head } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { ProgressDots, Row, Rows, Shell } from '../components/Shell';
import {
    connection,
    formatBytes,
    localDescription,
    putSignal,
    receiveFiles,
    waitForSignal,
    type Progress,
} from '../lib/peer';

type State = 'pairing' | 'connected' | 'error';
type Received = { name: string; size: number; url: string };

export default function Receive({ room }: { room: string }) {
    const [state, setState] = useState<State>('pairing');
    const [error, setError] = useState('');
    const [progress, setProgress] = useState<Progress | null>(null);
    const [received, setReceived] = useState<Received[]>([]);

    useEffect(() => {
        const abort = new AbortController();
        const pc = connection();

        pc.ondatachannel = ({ channel }) => {
            channel.onopen = () => setState('connected');
            channel.onclose = () => setState('error');
            receiveFiles(channel, setProgress, (file) =>
                setReceived((r) => [{ name: file.name, size: file.size, url: URL.createObjectURL(file) }, ...r]),
            );
        };

        (async () => {
            const offer = await waitForSignal(room, 'offer', abort.signal);
            await pc.setRemoteDescription({ type: 'offer', sdp: offer });
            await putSignal(room, 'answer', await localDescription(pc, await pc.createAnswer()));
        })().catch((e) => {
            if (e.name === 'AbortError') return;
            setError(e.message);
            setState('error');
        });

        return () => {
            abort.abort();
            pc.close();
        };
    }, [room]);

    const incoming = progress && progress.done < progress.size;

    return (
        <Shell
            mode="Receive"
            tone={state === 'pairing' ? 'wait' : state === 'connected' ? 'ok' : 'error'}
            tag={state === 'pairing' ? 'Linking' : state === 'connected' ? 'Linked' : 'Signal lost'}
            pulse={`${state}:${received.length}`}
        >
            <Head title="Receive" />

            <div className="py-4 text-center">
                <div className="font-sans text-5xl font-medium tracking-tight text-zinc-100 tabular-nums">
                    {String(received.length).padStart(2, '0')}
                </div>
                <div className="mt-1 uppercase">
                    {state === 'pairing' && 'Connecting to sender…'}
                    {state === 'connected' && (incoming ? 'Receiving…' : 'Files received · waiting for more')}
                    {state === 'error' && (error || 'The sender disconnected')}
                </div>
            </div>

            <Rows>
                <Row label="Room">{room.slice(0, 8).toUpperCase()}</Row>
                <Row label="Route">Direct · no upload</Row>
            </Rows>

            {incoming && <ProgressDots label={progress.name} done={progress.done} size={progress.size} />}

            {received.length > 0 && (
                <ul className="flex flex-col gap-2">
                    {received.map((file) => (
                        <li key={file.url}>
                            <a
                                href={file.url}
                                download={file.name}
                                className="flex items-center justify-between gap-4 rounded-full bg-white px-4 py-2.5 font-sans text-sm text-black hover:bg-zinc-200"
                            >
                                <span className="truncate font-medium">{file.name}</span>
                                <span className="shrink-0 text-xs text-zinc-500">{formatBytes(file.size)} · Save</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </Shell>
    );
}
