import { Head } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { PillButton, Row, Rows, Shell } from '../components/Shell';
import { TAGS, TONES } from '../components/Tags';
import { Transfer } from '../components/Transfer';
import { Verify } from '../components/Verify';
import { copyText, newRoomId } from '../lib/peer';
import { useSession } from '../lib/useSession';

export default function Send({
    iceServers,
    lanIp,
    appUrl,
}: {
    iceServers: RTCIceServer[];
    lanIp: string | null;
    appUrl: string;
}) {
    const [room] = useState(newRoomId);
    const [state, session] = useSession('offerer', room, iceServers);
    const [qr, setQr] = useState('');
    const [copied, setCopied] = useState('');
    const url = `${shareableOrigin(appUrl, lanIp)}/r/${room}`;

    useEffect(() => {
        void QRCode.toDataURL(url, { margin: 1, width: 512, color: { dark: '#0f172a', light: '#ffffff' } }).then(setQr);
    }, [url]);

    async function copy() {
        try {
            await copyText(url);
            setCopied('Copied');
        } catch {
            setCopied('Copy failed: select the link above');
        }
        setTimeout(() => setCopied(''), 2000);
    }

    return (
        <Shell mode="Send" tone={TONES[state.phase]} tag={TAGS[state.phase]} pulse={`${state.phase}:${state.activity}`}>
            <Head title="Send" />

            {state.phase === 'failed' && <p className="text-[#ff6b6b]">{state.error}</p>}

            {state.phase === 'pairing' && (
                <>
                    <div className="mx-auto aspect-square w-56 rounded-2xl bg-white p-3">
                        {qr ? (
                            <img
                                src={qr}
                                alt="QR code to pair the other device"
                                className="size-full [image-rendering:pixelated]"
                            />
                        ) : (
                            <div className="size-full animate-pulse rounded-xl bg-zinc-200" />
                        )}
                    </div>
                    <p className="text-center text-zinc-500">Scan with the other device's camera · works once</p>
                    <Rows>
                        <Row label="Room">{room.slice(0, 8).toUpperCase()}</Row>
                        <Row label="Link">
                            <span className="select-all">{url.replace(/^https?:\/\//, '')}</span>
                        </Row>
                    </Rows>
                    <PillButton onClick={copy}>{copied || 'Copy link instead'}</PillButton>
                </>
            )}

            {state.phase === 'verifying' && session && <Verify state={state} session={session} />}
            {(state.phase === 'linked' || state.phase === 'reconnecting' || state.received.length > 0) && (
                <Transfer state={state} session={session} room={room} />
            )}
            {state.phase === 'failed' && <PillButton onClick={() => location.reload()}>Start over</PillButton>}
        </Shell>
    );
}

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

/** Phones can't reach this computer's loopback address, so a QR made from one points at the LAN instead... */
function shareableOrigin(appUrl: string, lanIp: string | null): string {
    if (!LOOPBACK.includes(location.hostname)) return location.origin;

    const configured = URL.canParse(appUrl) ? new URL(appUrl) : null;
    if (configured && !LOOPBACK.includes(configured.hostname)) return configured.origin;

    return lanIp ? `${location.protocol}//${lanIp}${location.port ? `:${location.port}` : ''}` : location.origin;
}
