import { Head } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { PillButton, Shell } from '../components/Shell';
import { Transfer } from '../components/Transfer';
import { connection, localDescription, putSignal, waitForSignal } from '../lib/peer';

type Link = { pc: RTCPeerConnection; channel: RTCDataChannel };

export default function Receive({ room, iceServers }: { room: string; iceServers: RTCIceServer[] }) {
    const [link, setLink] = useState<Link | null>(null);
    const [error, setError] = useState('');
    const [activity, setActivity] = useState(0);

    useEffect(() => {
        const abort = new AbortController();
        const pc = connection(iceServers);

        pc.ondatachannel = ({ channel }) => {
            channel.onopen = () => setLink({ pc, channel });
            channel.onclose = () => setError('The other device disconnected.');
        };
        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed')
                setError('Connection failed. The devices may be on networks that block peer-to-peer traffic.');
        };

        (async () => {
            await pc.setRemoteDescription({ type: 'offer', sdp: await waitForSignal(room, 'offer', abort.signal) });
            await putSignal(room, 'answer', await localDescription(pc, await pc.createAnswer()));
        })().catch((e) => e.name !== 'AbortError' && setError(e.message));

        return () => {
            abort.abort();
            pc.close();
        };
    }, [room]);

    const tone = error ? 'error' : link ? 'ok' : 'wait';

    return (
        <Shell
            mode="Receive"
            tone={tone}
            tag={{ wait: 'Linking', ok: 'Linked', error: 'Signal lost' }[tone]}
            pulse={`${tone}:${activity}`}
        >
            <Head title="Receive" />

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
                <PillButton onClick={() => (location.href = '/')}>Send files instead</PillButton>
            ) : link ? null : (
                <p className="py-8 text-center uppercase">Connecting to the other device…</p>
            )}
        </Shell>
    );
}
