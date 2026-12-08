export type Progress = { name: string; size: number; done: number; base: number; startedAt: number };
export type Route = 'Local network' | 'Internet · direct' | 'Relay server' | 'Unknown';
export type Signal = { sdp: string; ip: string | null };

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
    if (res.status === 409) throw new Error('This link was already used. Scan a fresh code.');
    if (!res.ok) throw new Error(`Could not publish ${kind} (${res.status})`);
}

export async function waitForSignal(room: string, kind: 'offer' | 'answer', signal: AbortSignal): Promise<Signal> {
    while (!signal.aborted) {
        const res = await fetch(`/api/rooms/${room}/${kind}`, {
            headers: { Accept: 'application/json' },
            signal,
        }).catch(() => null);
        if (res?.ok) return res.json();
        await new Promise((r) => setTimeout(r, res?.status === 429 ? 5000 : 1000));
    }
    throw new DOMException('Aborted', 'AbortError');
}

/**
 * Browsers hide LAN addresses behind random `.local` names that phones often cannot resolve. The server saw the
 * peer's private address when it posted its signal, so add host candidates with that address on the same port.
 */
export function withLanCandidates({ sdp, ip }: Signal): string {
    if (!ip || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return sdp;
    const extra = sdp
        .split('\r\n')
        .filter((line) => /^a=candidate:\S+ \d+ udp \d+ \S+\.local \d+ typ host/i.test(line))
        .map((line) => line.replace(/^(a=candidate:)(\S+)( \d+ udp \d+ )\S+\.local/i, `$1$2lan$3${ip}`));
    if (!extra.length) return sdp;
    return sdp.replace(/(a=candidate:[^\r\n]*\r\n)(?![\s\S]*a=candidate:)/, `$1${extra.join('\r\n')}\r\n`);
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
    const moved = p.done - p.base;
    if (seconds < 0.3 || moved <= 0) return p.base ? `resumed at ${formatBytes(p.base)}` : '';
    const perSecond = moved / seconds;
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
