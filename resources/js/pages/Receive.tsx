import { Head } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { ProgressBar, Shell, Status } from '../components/Shell';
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

    return (
        <Shell title="Receive files" subtitle="Keep this page open. Files arrive directly from the sender's device.">
            <Head title="Receive" />

            {state === 'pairing' && <Status tone="wait">Connecting to the sender…</Status>}
            {state === 'connected' && <Status tone="ok">Connected. Waiting for files…</Status>}
            {state === 'error' && <Status tone="error">{error || 'The sender disconnected.'}</Status>}

            {progress && progress.done < progress.size && (
                <ProgressBar label={progress.name} done={progress.done} size={progress.size} />
            )}

            {received.length > 0 && (
                <ul className="flex flex-col gap-2">
                    {received.map((file) => (
                        <li key={file.url}>
                            <a
                                href={file.url}
                                download={file.name}
                                className="flex items-center justify-between gap-4 rounded-xl bg-white/10 px-4 py-3 hover:bg-white/15"
                            >
                                <span className="truncate">{file.name}</span>
                                <span className="shrink-0 text-xs text-slate-400">{formatBytes(file.size)} · Save</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </Shell>
    );
}
