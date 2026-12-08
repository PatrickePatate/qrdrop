import { Head } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { ProgressBar, Shell, Status } from '../components/Shell';
import {
    connection,
    formatBytes,
    localDescription,
    newRoomId,
    putSignal,
    sendFile,
    waitForSignal,
    type Progress,
} from '../lib/peer';

type State = 'pairing' | 'connected' | 'error';

export default function Send() {
    const [link, setLink] = useState('');
    const [qr, setQr] = useState('');
    const [state, setState] = useState<State>('pairing');
    const [error, setError] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [progress, setProgress] = useState<Progress | null>(null);
    const [sending, setSending] = useState(false);
    const channel = useRef<RTCDataChannel | null>(null);

    useEffect(() => {
        const abort = new AbortController();
        const pc = connection();
        const dc = pc.createDataChannel('files', { ordered: true });
        const room = newRoomId();
        const url = `${location.origin}/r/${room}`;

        dc.onopen = () => {
            channel.current = dc;
            setState('connected');
        };
        dc.onclose = () => setState('error');
        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed') {
                setError('Connection failed. The devices may be on networks that block peer-to-peer traffic.');
                setState('error');
            }
        };

        (async () => {
            setLink(url);
            setQr(await QRCode.toDataURL(url, { margin: 1, width: 512, color: { dark: '#0f172a', light: '#ffffff' } }));
            await putSignal(room, 'offer', await localDescription(pc, await pc.createOffer()));
            const answer = await waitForSignal(room, 'answer', abort.signal);
            await pc.setRemoteDescription({ type: 'answer', sdp: answer });
        })().catch((e) => {
            if (e.name === 'AbortError') return;
            setError(e.message);
            setState('error');
        });

        return () => {
            abort.abort();
            pc.close();
        };
    }, []);

    async function send() {
        if (!channel.current) return;
        setSending(true);
        try {
            for (const file of files) await sendFile(channel.current, file, setProgress);
            setFiles([]);
        } finally {
            setSending(false);
        }
    }

    return (
        <Shell
            title="Send files"
            subtitle="Scan the code with the receiving device's camera. Files go straight from this device to theirs."
        >
            <Head title="Send" />

            {state === 'pairing' && (
                <>
                    <div className="relative mx-auto aspect-square w-64 rounded-2xl bg-white p-3 shadow-[0_0_60px_-10px] shadow-indigo-500/60">
                        {qr ? (
                            <img src={qr} alt="QR code to pair the receiving device" className="size-full" />
                        ) : (
                            <div className="size-full animate-pulse rounded-xl bg-slate-200" />
                        )}
                    </div>
                    <Status tone="wait">Waiting for the other device to scan…</Status>
                    {link && (
                        <button
                            type="button"
                            onClick={() => navigator.clipboard.writeText(link)}
                            className="truncate rounded-xl border border-white/10 px-3 py-2 text-left text-xs text-slate-400 hover:bg-white/5"
                        >
                            Copy link instead: {link}
                        </button>
                    )}
                </>
            )}

            {state === 'connected' && (
                <>
                    <Status tone="ok">Connected peer-to-peer</Status>
                    <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-white/15 px-6 py-10 text-center hover:border-indigo-400/60 focus-within:border-indigo-400">
                        <span className="font-medium">Choose files</span>
                        <span className="text-xs text-slate-400">
                            {files.length
                                ? files.map((f) => `${f.name} (${formatBytes(f.size)})`).join(', ')
                                : 'Any type, any size'}
                        </span>
                        <input
                            type="file"
                            multiple
                            className="sr-only"
                            disabled={sending}
                            onChange={(e) => setFiles([...(e.target.files ?? [])])}
                        />
                    </label>
                    {progress && <ProgressBar label={progress.name} done={progress.done} size={progress.size} />}
                    <button
                        type="button"
                        disabled={!files.length || sending}
                        onClick={send}
                        className="rounded-xl bg-indigo-500 px-4 py-3 font-medium hover:bg-indigo-400 disabled:opacity-40"
                    >
                        {sending ? 'Sending…' : 'Send'}
                    </button>
                </>
            )}

            {state === 'error' && (
                <>
                    <Status tone="error">{error || 'The other device disconnected.'}</Status>
                    <button
                        type="button"
                        onClick={() => location.reload()}
                        className="rounded-xl bg-white/10 px-4 py-3 font-medium hover:bg-white/15"
                    >
                        Start over
                    </button>
                </>
            )}
        </Shell>
    );
}
