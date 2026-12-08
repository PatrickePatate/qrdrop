import { Head } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { PillButton, ProgressDots, Row, Rows, Shell } from '../components/Shell';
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
    const [sentCount, setSentCount] = useState(0);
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
            setSentCount((n) => n + 1);
        } finally {
            setSending(false);
        }
    }

    const room = link.split('/').pop() ?? '';

    return (
        <Shell
            mode="Send"
            tone={state === 'pairing' ? 'wait' : state === 'connected' ? 'ok' : 'error'}
            tag={state === 'pairing' ? 'Awaiting peer' : state === 'connected' ? 'Linked' : 'Signal lost'}
            pulse={`${state}:${sentCount}`}
        >
            <Head title="Send" />

            {state === 'pairing' && (
                <>
                    <div className="mx-auto aspect-square w-56 rounded-2xl bg-white p-3">
                        {qr ? (
                            <img
                                src={qr}
                                alt="QR code to pair the receiving device"
                                className="size-full [image-rendering:pixelated]"
                            />
                        ) : (
                            <div className="size-full animate-pulse rounded-xl bg-zinc-200" />
                        )}
                    </div>
                    <p className="text-center text-zinc-500">Scan with the receiving device's camera</p>
                    <Rows>
                        <Row label="Room">{room.slice(0, 8).toUpperCase() || '…'}</Row>
                        <Row label="Route">Direct · no upload</Row>
                    </Rows>
                    {link && (
                        <PillButton onClick={() => navigator.clipboard.writeText(link)}>Copy link instead</PillButton>
                    )}
                </>
            )}

            {state === 'connected' && (
                <>
                    <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-dashed border-white/15 px-6 py-8 text-center focus-within:border-white/60 hover:border-white/30">
                        <span className="font-sans text-4xl font-medium tracking-tight text-zinc-100 tabular-nums">
                            {String(files.length).padStart(2, '0')}
                        </span>
                        <span className="uppercase">{files.length ? 'Files ready' : 'Choose files'}</span>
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
                                <Row key={f.name} label={formatBytes(f.size)}>
                                    {f.name}
                                </Row>
                            ))}
                        </Rows>
                    )}
                    {progress && <ProgressDots label={progress.name} done={progress.done} size={progress.size} />}
                    <PillButton disabled={!files.length || sending} onClick={send}>
                        {sending
                            ? 'Sending…'
                            : files.length
                              ? `Send ${files.length} file${files.length > 1 ? 's' : ''}`
                              : 'Send'}
                    </PillButton>
                </>
            )}

            {state === 'error' && (
                <>
                    <p className="text-zinc-300">{error || 'The other device disconnected.'}</p>
                    <PillButton onClick={() => location.reload()}>Start over</PillButton>
                </>
            )}
        </Shell>
    );
}
