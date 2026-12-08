const CHUNK = 16 * 1024;
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];

export type Progress = { name: string; size: number; done: number };

export function newRoomId(): string {
    // randomUUID needs a secure context; phones on the LAN usually reach the app over plain http...
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function connection(): RTCPeerConnection {
    return new RTCPeerConnection({ iceServers: ICE });
}

// shortcut: waits for full ICE gathering instead of trickling candidates, so pairing takes ~1s longer.
export async function localDescription(pc: RTCPeerConnection, desc: RTCSessionDescriptionInit): Promise<string> {
    await pc.setLocalDescription(desc);
    if (pc.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 3000);
            pc.addEventListener('icegatheringstatechange', () => {
                if (pc.iceGatheringState === 'complete') {
                    clearTimeout(timer);
                    resolve();
                }
            });
        });
    }
    return pc.localDescription!.sdp;
}

export async function putSignal(room: string, kind: 'offer' | 'answer', sdp: string): Promise<void> {
    const res = await fetch(`/api/rooms/${room}/${kind}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sdp }),
    });
    if (!res.ok) throw new Error(`Could not publish ${kind} (${res.status})`);
}

export async function waitForSignal(room: string, kind: 'offer' | 'answer', signal: AbortSignal): Promise<string> {
    while (!signal.aborted) {
        const res = await fetch(`/api/rooms/${room}/${kind}`, { headers: { Accept: 'application/json' }, signal });
        if (res.ok) return (await res.json()).sdp;
        await new Promise((r) => setTimeout(r, 1000));
    }
    throw new DOMException('Aborted', 'AbortError');
}

export async function sendFile(channel: RTCDataChannel, file: File, onProgress: (p: Progress) => void): Promise<void> {
    channel.bufferedAmountLowThreshold = CHUNK * 16;
    channel.send(JSON.stringify({ name: file.name, size: file.size, type: file.type }));

    for (let offset = 0; offset < file.size; offset += CHUNK) {
        if (channel.bufferedAmount > CHUNK * 64) {
            await new Promise((r) => channel.addEventListener('bufferedamountlow', r, { once: true }));
        }
        channel.send(await file.slice(offset, offset + CHUNK).arrayBuffer());
        onProgress({ name: file.name, size: file.size, done: Math.min(offset + CHUNK, file.size) });
    }
}

export function receiveFiles(
    channel: RTCDataChannel,
    onProgress: (p: Progress) => void,
    onFile: (file: File) => void,
): void {
    channel.binaryType = 'arraybuffer';
    let meta: { name: string; size: number; type: string } | null = null;
    let parts: ArrayBuffer[] = [];
    let done = 0;

    channel.onmessage = ({ data }) => {
        if (typeof data === 'string') {
            meta = JSON.parse(data);
            parts = [];
            done = 0;
            if (meta!.size === 0) finish();
            return;
        }
        if (!meta) return;
        parts.push(data);
        done += data.byteLength;
        onProgress({ name: meta.name, size: meta.size, done });
        if (done >= meta.size) finish();
    };

    function finish() {
        onFile(new File(parts, meta!.name, { type: meta!.type }));
        meta = null;
        parts = [];
    }
}

export function formatBytes(n: number): string {
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
        n /= 1024;
        i++;
    }
    return `${n.toFixed(i ? 1 : 0)} ${units[i]}`;
}
