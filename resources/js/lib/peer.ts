const CHUNK = 16 * 1024;
const FLUSH_BYTES = 64 * 1024 * 1024;

export type Progress = { name: string; size: number; done: number; startedAt: number };
export type Route = 'Local network' | 'Internet · direct' | 'Relay server' | 'Unknown';

export function newRoomId(): string {
    // randomUUID needs a secure context; phones on the LAN usually reach the app over plain http...
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function connection(iceServers: RTCIceServer[]): RTCPeerConnection {
    return new RTCPeerConnection({ iceServers });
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

export async function route(pc: RTCPeerConnection): Promise<Route> {
    const stats = await pc.getStats();
    let pairId: string | undefined;
    stats.forEach((s) => {
        if (s.type === 'transport' && s.selectedCandidatePairId) pairId = s.selectedCandidatePairId;
    });
    const pair = pairId
        ? stats.get(pairId)
        : [...stats.values()].find((s) => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
    const local = pair && stats.get(pair.localCandidateId);
    const remote = pair && stats.get(pair.remoteCandidateId);
    if (!local || !remote) return 'Unknown';
    if (local.candidateType === 'relay' || remote.candidateType === 'relay') return 'Relay server';
    if (local.candidateType === 'host' && remote.candidateType === 'host') return 'Local network';
    return 'Internet · direct';
}

export async function sendFile(channel: RTCDataChannel, file: File, onProgress: (p: Progress) => void): Promise<void> {
    const startedAt = performance.now();
    channel.bufferedAmountLowThreshold = CHUNK * 16;
    channel.send(JSON.stringify({ name: file.name, size: file.size, type: file.type }));
    onProgress({ name: file.name, size: file.size, done: 0, startedAt });

    for (let offset = 0; offset < file.size; offset += CHUNK) {
        if (channel.readyState !== 'open') throw new Error('The other device disconnected.');
        if (channel.bufferedAmount > CHUNK * 64) {
            await new Promise((r) => channel.addEventListener('bufferedamountlow', r, { once: true }));
        }
        channel.send(await file.slice(offset, offset + CHUNK).arrayBuffer());
        onProgress({ name: file.name, size: file.size, done: Math.min(offset + CHUNK, file.size), startedAt });
    }
}

export function receiveFiles(
    channel: RTCDataChannel,
    onProgress: (p: Progress) => void,
    onFile: (file: File) => void,
): void {
    channel.binaryType = 'arraybuffer';
    let meta: { name: string; size: number; type: string } | null = null;
    let parts: BlobPart[] = [];
    let pending: ArrayBuffer[] = [];
    let pendingBytes = 0;
    let done = 0;
    let startedAt = 0;

    channel.addEventListener('message', ({ data }) => {
        if (typeof data === 'string') {
            meta = JSON.parse(data);
            parts = [];
            pending = [];
            pendingBytes = 0;
            done = 0;
            startedAt = performance.now();
            if (meta!.size === 0) finish();
            return;
        }
        if (!meta) return;
        pending.push(data);
        pendingBytes += data.byteLength;
        done += data.byteLength;
        // Browsers can page large Blobs out to disk, unlike loose ArrayBuffers...
        if (pendingBytes >= FLUSH_BYTES) flush();
        onProgress({ name: meta.name, size: meta.size, done, startedAt });
        if (done >= meta.size) finish();
    });

    function flush() {
        parts.push(new Blob(pending));
        pending = [];
        pendingBytes = 0;
    }

    function finish() {
        flush();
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

export function rate(p: Progress): string {
    const seconds = (performance.now() - p.startedAt) / 1000;
    if (seconds < 0.3 || !p.done) return '';
    const perSecond = p.done / seconds;
    const left = Math.ceil((p.size - p.done) / perSecond);
    return `${formatBytes(perSecond)}/s${p.done < p.size ? ` · ${left}s left` : ''}`;
}

export async function copyText(text: string): Promise<void> {
    if (navigator.clipboard && isSecureContext) return navigator.clipboard.writeText(text);

    // The async clipboard API is missing on plain-http LAN origins...
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('Copy failed');
}
