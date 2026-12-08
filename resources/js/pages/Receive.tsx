import { Head } from '@inertiajs/react';
import { PillButton, Shell } from '../components/Shell';
import { TAGS, TONES } from '../components/Tags';
import { Transfer } from '../components/Transfer';
import { Verify } from '../components/Verify';
import { useSession } from '../lib/useSession';

export default function Receive({ room, iceServers }: { room: string; iceServers: RTCIceServer[] }) {
    const [state, session] = useSession('answerer', room, iceServers);

    return (
        <Shell
            mode="Receive"
            tone={TONES[state.phase]}
            tag={state.phase === 'pairing' ? 'Linking' : TAGS[state.phase]}
            pulse={`${state.phase}:${state.activity}`}
        >
            <Head title="Receive" />

            {state.phase === 'failed' && <p className="text-[#ff6b6b]">{state.error}</p>}
            {state.phase === 'pairing' && <p className="py-8 text-center uppercase">Connecting to the other device…</p>}
            {state.phase === 'verifying' && session && <Verify state={state} session={session} />}
            {(state.phase === 'linked' || state.phase === 'reconnecting' || state.received.length > 0) && (
                <Transfer state={state} session={session} room={room} />
            )}
            {state.phase === 'failed' && <PillButton onClick={() => (location.href = '/')}>Pair again</PillButton>}
        </Shell>
    );
}
