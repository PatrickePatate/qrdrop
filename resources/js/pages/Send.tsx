import { Head } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { PillButton, Row, Rows, Shell } from '../components/Shell';
import { Transfer } from '../components/Transfer';
import { connection, copyText, localDescription, newRoomId, putSignal, waitForSignal } from '../lib/peer';

type Link = { pc: RTCPeerConnection; channel: RTCDataChannel };

export default function Send({ iceServers, lanIp }: { iceServers: RTCIceServer[]; lanIp: string | null }) {
    const [room] = useState(newRoomId);
    const [qr, setQr] = useState('');
    const [link, setLink] = useState<Link | null>(null);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState('');
    const [activity, setActivity] = useState(0);
    const url = `${shareableOrigin(lanIp)}/r/${room}`;

    useEffect(() => {
        const abort = new AbortController();
        const pc = connection(iceServers);
        const channel = pc.createDataChannel('files', { ordered: true });

        channel.onopen = () => setLink({ pc, channel });
        channel.onclose = () => setError('The other device disconnected.');
        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed')
                setError(
                    'Connection failed. The devices may be on networks that block peer-to-peer traffic: set TURN_URL to use a relay.',
                );
        };

        (async () => {
            setQr(await QRCode.toDataURL(url, { margin: 1, width: 512, color: { dark: '#0f172a', light: '#ffffff' } }));
            await putSignal(room, 'offer', await localDescription(pc, await pc.createOffer()));
            await pc.setRemoteDescription({ type: 'answer', sdp: await waitForSignal(room, 'answer', abort.signal) });
        })().catch((e) => e.name !== 'AbortError' && setError(e.message));

        return () => {
            abort.abort();
            pc.close();
        };
    }, []);

    async function copy() {
        try {
            await copyText(url);
            setCopied('Copied');
        } catch {
            setCopied('Copy failed: select the link above');
        }
        setTimeout(() => setCopied(''), 2000);
    }

    const tone = error ? 'error' : link ? 'ok' : 'wait';

    return (
        <Shell
            mode="Send"
            tone={tone}
            tag={{ wait: 'Awaiting peer', ok: 'Linked', error: 'Signal lost' }[tone]}
            pulse={`${tone}:${activity}`}
        >
            <Head title="Send" />

            {error && <p className="text-[#ff3b3b]">{error}</p>}
            {link && (
                <Transfer
                    pc={link.pc}
                    channel={link.channel}
                    room={room}
                    onActivity={() => setActivity((n) => n + 1)}
                />
            )}
            {error ? (
                <PillButton onClick={() => location.reload()}>Start over</PillButton>
            ) : link ? null : (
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
                    <p className="text-center text-zinc-500">Scan with the other device's camera</p>
                    <Rows>
                        <Row label="Room">{room.slice(0, 8).toUpperCase()}</Row>
                        <Row label="Link">
                            <span className="select-all">{url.replace(/^https?:\/\//, '')}</span>
                        </Row>
                    </Rows>
                    <PillButton onClick={copy}>{copied || 'Copy link instead'}</PillButton>
                </>
            )}
        </Shell>
    );
}

function shareableOrigin(lanIp: string | null): string {
    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    return isLoopback && lanIp
        ? `${location.protocol}//${lanIp}${location.port ? `:${location.port}` : ''}`
        : location.origin;
}
