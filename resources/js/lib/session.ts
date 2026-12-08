import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import {
    connection,
    localDescription,
    putSignal,
    route,
    waitForSignal,
    withLanCandidates,
    type Progress,
    type Route,
} from './peer';
import {
    bytesToHex,
    commitment,
    constantTimeEqual,
    fingerprint,
    hexToBytes,
    nonce,
    opens,
    reconnectProof,
    sas,
    type Sas,
} from './verify';

const CHUNK = 16 * 1024;
const FLUSH_BYTES = 64 * 1024 * 1024;
const PROGRESS_MS = 100;

export type Role = 'offerer' | 'answerer';
export type Phase = 'pairing' | 'verifying' | 'linked' | 'reconnecting' | 'failed';
export type Received = { id: string; file: File; url: string };

export type State = {
    phase: Phase;
    error: string;
    sas: Sas | null;
    confirmed: boolean;
    peerConfirmed: boolean;
    route: Route;
    queue: File[];
    outgoing: Progress | null;
    incoming: Progress | null;
    received: Received[];
    activity: number;
};

export function initialState(): State {
    return {
        phase: 'pairing',
        error: '',
        sas: null,
        confirmed: false,
        peerConfirmed: false,
        route: 'Unknown',
        queue: [],
        outgoing: null,
        incoming: null,
        received: [],
        activity: 0,
    };
}

type Message =
    | { t: 'commit'; c: string }
    | { t: 'nonce'; n: string }
    | { t: 'reveal'; n: string }
    | { t: 'confirm'; ok: boolean }
    | { t: 'secret'; s: string }
    | { t: 'proof'; p: string }
    | { t: 'file'; id: string; name: string; size: number; type: string }
    | { t: 'accept'; id: string; from: number };

type Incoming = {
    id: string;
    name: string;
    size: number;
    type: string;
    parts: Blob[];
    pending: ArrayBuffer[];
    pendingBytes: number;
    done: number;
};
type Waiter = { resolve: () => void; reject: (e: Error) => void };

/**
 * One end of a QRDrop link: pairs through the signaling server, verifies the peer with a short emoji code,
 * reconnects on its own after a drop, and resumes interrupted files from the last byte received.
 */
export class Session {
    state: State = initialState();

    private pc?: RTCPeerConnection;
    private channel?: RTCDataChannel;
    private abort?: AbortController;
    private generation = 0;
    private secret: string | null = null;
    private fingerprints = { offer: '', answer: '' };
    private ownNonce?: Uint8Array;
    private peerCommit?: string;
    private peerNonce?: Uint8Array;
    private accepts = new Map<string, { resolve: (from: number) => void; reject: (e: Error) => void }>();
    private linkWaiters: Waiter[] = [];
    private partials = new Map<string, Incoming>();
    private current: Incoming | null = null;
    private fileIds = new WeakMap<File, string>();
    private pumping = false;
    private closed = false;
    private lastProgress = 0;

    constructor(
        readonly role: Role,
        readonly room: string,
        private readonly iceServers: RTCIceServer[],
        private readonly onChange: (state: State) => void,
    ) {}

    start(): void {
        void this.connect(this.room);
    }

    close(): void {
        this.closed = true;
        this.abort?.abort();
        this.pc?.close();
        this.state.received.forEach((r) => URL.revokeObjectURL(r.url));
    }

    confirm(match: boolean): void {
        this.send({ t: 'confirm', ok: match });
        if (!match)
            return this.fail(
                'You reported different emojis, so the connection was closed: someone may be intercepting it. Pair again, ideally on another network.',
            );
        this.update({ confirmed: true });
        this.maybeLink();
    }

    enqueue(files: File[]): void {
        this.update({ queue: [...this.state.queue, ...files] });
        void this.pump();
    }

    private update(patch: Partial<State> | Record<string, unknown>): void {
        this.state = { ...this.state, ...patch };
        this.onChange(this.state);
    }

    private fail(error: string): void {
        if (this.closed) return;
        this.closed = true;
        this.abort?.abort();
        this.pc?.close();
        this.linkWaiters.splice(0).forEach((w) => w.reject(new Error(error)));
        this.update({ phase: 'failed', error });
    }

    private async connect(room: string): Promise<void> {
        this.abort?.abort();
        this.pc?.close();
        const abort = (this.abort = new AbortController());
        const pc = (this.pc = connection(this.iceServers));

        const wire = (channel: RTCDataChannel) => {
            channel.binaryType = 'arraybuffer';
            channel.onopen = () => this.opened(pc, channel);
            channel.onclose = () => this.dropped(pc);
            channel.onmessage = ({ data }) => (typeof data === 'string' ? this.receive(data) : this.receiveChunk(data));
        };
        pc.onconnectionstatechange = () => pc.connectionState === 'failed' && this.dropped(pc);

        try {
            if (this.role === 'offerer') {
                wire(pc.createDataChannel('qrdrop', { ordered: true }));
                await putSignal(room, 'offer', await localDescription(pc, await pc.createOffer()));
                await pc.setRemoteDescription({
                    type: 'answer',
                    sdp: withLanCandidates(await waitForSignal(room, 'answer', abort.signal)),
                });
            } else {
                pc.ondatachannel = ({ channel }) => wire(channel);
                await pc.setRemoteDescription({
                    type: 'offer',
                    sdp: withLanCandidates(await waitForSignal(room, 'offer', abort.signal)),
                });
                await putSignal(room, 'answer', await localDescription(pc, await pc.createAnswer()));
            }
        } catch (e) {
            if (abort.signal.aborted) return;
            if (!this.secret) return this.fail((e as Error).message);
            setTimeout(() => this.dropped(pc), 2000);
        }
    }

    private opened(pc: RTCPeerConnection, channel: RTCDataChannel): void {
        if (pc !== this.pc) return;
        this.channel = channel;

        const local = fingerprint(pc.localDescription!.sdp);
        const remote = fingerprint(pc.remoteDescription!.sdp);
        this.fingerprints =
            this.role === 'offerer' ? { offer: local, answer: remote } : { offer: remote, answer: local };
        void route(pc).then(
            (r) => pc === this.pc && this.update({ route: r }),
            () => {},
        );

        if (this.secret) {
            this.send({
                t: 'proof',
                p: reconnectProof(this.secret, this.role, this.fingerprints.offer, this.fingerprints.answer),
            });
            return;
        }

        this.update({ phase: 'verifying' });
        if (this.role === 'offerer') {
            this.ownNonce = nonce();
            this.send({ t: 'commit', c: commitment(this.ownNonce) });
        }
    }

    private dropped(pc: RTCPeerConnection): void {
        if (pc !== this.pc || this.closed) return;
        this.channel = undefined;
        this.current = null;
        this.accepts.forEach((a) => a.reject(new Error('Disconnected')));
        this.accepts.clear();

        if (!this.secret) {
            return this.fail(
                this.state.phase === 'pairing'
                    ? 'Connection failed. The devices may be on networks that block peer-to-peer traffic: set TURN_URL to use a relay.'
                    : 'The other device disconnected before you both confirmed the emojis.',
            );
        }

        // shortcut: a reconnect offer lives 10 minutes in the cache, so a device asleep longer than that cannot rejoin.
        this.generation++;
        this.update({ phase: 'reconnecting' });
        void this.connect(reconnectRoom(this.secret, this.generation));
    }

    private send(message: Message): void {
        if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(message));
    }

    private receive(raw: string): void {
        let m: Message;
        try {
            m = JSON.parse(raw);
        } catch {
            return;
        }

        switch (m.t) {
            case 'commit':
                if (this.role !== 'answerer' || this.secret || this.peerCommit || !isHex(m.c, 64)) return;
                this.peerCommit = m.c;
                this.ownNonce = nonce();
                return this.send({ t: 'nonce', n: bytesToHex(this.ownNonce) });

            case 'nonce':
                if (this.role !== 'offerer' || !this.ownNonce || this.peerNonce || !isHex(m.n, 64)) return;
                this.peerNonce = hexToBytes(m.n);
                this.send({ t: 'reveal', n: bytesToHex(this.ownNonce) });
                return this.update({
                    sas: sas(this.fingerprints.offer, this.fingerprints.answer, this.ownNonce, this.peerNonce),
                });

            case 'reveal': {
                if (this.role !== 'answerer' || !this.peerCommit || !this.ownNonce || this.peerNonce || !isHex(m.n, 64))
                    return;
                const revealed = hexToBytes(m.n);
                if (!opens(this.peerCommit, revealed))
                    return this.fail(
                        'The other device sent a verification code that does not match its commitment. The connection was closed.',
                    );
                this.peerNonce = revealed;
                return this.update({
                    sas: sas(this.fingerprints.offer, this.fingerprints.answer, revealed, this.ownNonce),
                });
            }

            case 'confirm':
                if (!this.state.sas) return;
                if (!m.ok)
                    return this.fail(
                        'The other device reported different emojis, so the connection was closed: someone may be intercepting it.',
                    );
                this.update({ peerConfirmed: true });
                return this.maybeLink();

            case 'secret':
                if (
                    this.role !== 'answerer' ||
                    this.secret ||
                    !this.state.confirmed ||
                    !this.state.peerConfirmed ||
                    !isHex(m.s, 64)
                )
                    return;
                this.secret = m.s;
                return this.link();

            case 'proof': {
                if (!this.secret || this.state.phase !== 'reconnecting') return;
                const peer = this.role === 'offerer' ? 'answerer' : 'offerer';
                const expected = reconnectProof(this.secret, peer, this.fingerprints.offer, this.fingerprints.answer);
                if (!constantTimeEqual(String(m.p), expected))
                    return this.fail(
                        'The device that reconnected could not prove it is the one you verified. Pair again.',
                    );
                return this.link();
            }

            case 'file':
                return this.startIncoming(m);

            case 'accept':
                this.accepts.get(m.id)?.resolve(Math.max(0, Math.floor(Number(m.from)) || 0));
                return void this.accepts.delete(m.id);
        }
    }

    private maybeLink(): void {
        if (!this.state.confirmed || !this.state.peerConfirmed || this.secret || this.role !== 'offerer') return;
        this.secret = bytesToHex(randomBytes(32));
        this.send({ t: 'secret', s: this.secret });
        this.link();
    }

    private link(): void {
        this.update({ phase: 'linked', activity: this.state.activity + 1 });
        this.linkWaiters.splice(0).forEach((w) => w.resolve());
        void this.pump();
    }

    private linked(): Promise<void> {
        if (this.state.phase === 'linked') return Promise.resolve();
        return new Promise((resolve, reject) => this.linkWaiters.push({ resolve, reject }));
    }

    private async pump(): Promise<void> {
        if (this.pumping) return;
        this.pumping = true;
        try {
            while (this.state.queue.length) {
                const file = this.state.queue[0];
                try {
                    await this.sendOne(file);
                    this.update({ queue: this.state.queue.slice(1), activity: this.state.activity + 1 });
                } catch {
                    await this.linked();
                }
            }
        } catch {
            // The session failed for good; the queue stays visible...
        } finally {
            this.pumping = false;
        }
    }

    private async sendOne(file: File): Promise<void> {
        await this.linked();
        const channel = this.channel!;
        const id = this.fileIds.get(file) ?? newId();
        this.fileIds.set(file, id);

        const from = await new Promise<number>((resolve, reject) => {
            this.accepts.set(id, { resolve, reject });
            this.send({ t: 'file', id, name: file.name, size: file.size, type: file.type });
        });

        const progress: Progress = {
            name: file.name,
            size: file.size,
            done: Math.min(from, file.size),
            base: Math.min(from, file.size),
            startedAt: performance.now(),
        };
        this.update({ outgoing: progress });
        channel.bufferedAmountLowThreshold = CHUNK * 16;

        for (let offset = progress.done; offset < file.size; offset += CHUNK) {
            if (channel !== this.channel || channel.readyState !== 'open') throw new Error('Disconnected');
            if (channel.bufferedAmount > CHUNK * 64) await drained(channel);
            const chunk = await file.slice(offset, offset + CHUNK).arrayBuffer();
            if (channel.readyState !== 'open') throw new Error('Disconnected');
            channel.send(chunk);
            progress.done = Math.min(offset + CHUNK, file.size);
            this.reportProgress('outgoing', progress, progress.done === file.size);
        }
        this.update({ outgoing: { ...progress, done: file.size } });
    }

    private startIncoming(m: Extract<Message, { t: 'file' }>): void {
        if (this.state.phase !== 'linked') return;
        if (
            typeof m.id !== 'string' ||
            m.id.length > 64 ||
            typeof m.name !== 'string' ||
            !Number.isSafeInteger(m.size) ||
            m.size < 0
        )
            return;

        let partial = this.partials.get(m.id);
        if (!partial || partial.size !== m.size) {
            partial = {
                id: m.id,
                name: m.name.slice(0, 255) || 'file',
                size: m.size,
                type: String(m.type ?? '').slice(0, 255),
                parts: [],
                pending: [],
                pendingBytes: 0,
                done: 0,
            };
            this.partials.set(m.id, partial);
        }
        this.current = partial;
        this.send({ t: 'accept', id: m.id, from: partial.done });
        this.update({
            incoming: {
                name: partial.name,
                size: partial.size,
                done: partial.done,
                base: partial.done,
                startedAt: performance.now(),
            },
        });
        if (partial.done >= partial.size) this.finish(partial);
    }

    private receiveChunk(data: ArrayBuffer): void {
        const partial = this.current;
        if (this.state.phase !== 'linked' || !partial) return;

        const room = partial.size - partial.done;
        const bytes = data.byteLength > room ? data.slice(0, room) : data;
        partial.pending.push(bytes);
        partial.pendingBytes += bytes.byteLength;
        partial.done += bytes.byteLength;
        // Browsers can page large Blobs out to disk, unlike loose ArrayBuffers...
        if (partial.pendingBytes >= FLUSH_BYTES) flush(partial);

        if (this.state.incoming)
            this.reportProgress(
                'incoming',
                { ...this.state.incoming, done: partial.done },
                partial.done >= partial.size,
            );
        if (partial.done >= partial.size) this.finish(partial);
    }

    private finish(partial: Incoming): void {
        flush(partial);
        const file = new File(partial.parts, partial.name, { type: partial.type });
        this.partials.delete(partial.id);
        this.current = null;
        this.update({
            received: [{ id: partial.id, file, url: URL.createObjectURL(file) }, ...this.state.received],
            incoming: null,
            activity: this.state.activity + 1,
        });
    }

    private reportProgress(kind: 'incoming' | 'outgoing', progress: Progress, force: boolean): void {
        const now = performance.now();
        if (!force && now - this.lastProgress < PROGRESS_MS) return;
        this.lastProgress = now;
        this.update({ [kind]: { ...progress } });
    }
}

function flush(partial: Incoming): void {
    if (!partial.pending.length) return;
    partial.parts.push(new Blob(partial.pending));
    partial.pending = [];
    partial.pendingBytes = 0;
}

function drained(channel: RTCDataChannel): Promise<void> {
    return new Promise((resolve) => {
        const done = () => {
            channel.removeEventListener('bufferedamountlow', done);
            channel.removeEventListener('close', done);
            resolve();
        };
        channel.addEventListener('bufferedamountlow', done);
        channel.addEventListener('close', done);
    });
}

function reconnectRoom(secret: string, generation: number): string {
    return bytesToHex(sha256(utf8ToBytes(`qrdrop-room-v1|${secret}|${generation}`))).slice(0, 32);
}

function newId(): string {
    return bytesToHex(randomBytes(12));
}

function isHex(value: unknown, length: number): value is string {
    return typeof value === 'string' && value.length === length && /^[0-9a-f]+$/.test(value);
}
