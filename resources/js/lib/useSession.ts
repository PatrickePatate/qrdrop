import { useEffect, useState } from 'react';
import { initialState, Session, type Role, type State } from './session';

export function useSession(role: Role, room: string, iceServers: RTCIceServer[]): [State, Session | null] {
    const [session, setSession] = useState<Session | null>(null);
    const [state, setState] = useState<State | null>(null);

    useEffect(() => {
        const created = new Session(role, room, iceServers, setState);
        setSession(created);
        setState(created.state);
        created.start();
        return () => created.close();
    }, [role, room]);

    return [state ?? initialState(), session];
}
