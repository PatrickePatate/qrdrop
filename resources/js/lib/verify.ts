import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

// @noble/hashes instead of crypto.subtle: SubtleCrypto is missing on plain-http LAN origins...

/**
 * Short authentication string over both DTLS certificate fingerprints.
 *
 * The browser only completes DTLS with a peer holding the certificate named in the remote SDP, so if the
 * signaling server swapped either fingerprint, the two devices hash different inputs and show different emojis.
 * The offerer commits to its nonce before seeing the answerer's, and the answerer reveals its nonce before seeing
 * the offerer's, so an attacker in the middle must fix its nonce on one side before learning the other side's
 * code: it gets a single 1-in-2^30 guess per pairing instead of grinding certificates offline.
 */
export const SAS_EMOJIS = [
    ['🐶', 'dog'],
    ['🐱', 'cat'],
    ['🦊', 'fox'],
    ['🐻', 'bear'],
    ['🐼', 'panda'],
    ['🐨', 'koala'],
    ['🐯', 'tiger'],
    ['🦁', 'lion'],
    ['🐮', 'cow'],
    ['🐷', 'pig'],
    ['🐸', 'frog'],
    ['🐵', 'monkey'],
    ['🐔', 'chicken'],
    ['🐧', 'penguin'],
    ['🦉', 'owl'],
    ['🐢', 'turtle'],
    ['🐙', 'octopus'],
    ['🦀', 'crab'],
    ['🐳', 'whale'],
    ['🐬', 'dolphin'],
    ['🦋', 'butterfly'],
    ['🐝', 'bee'],
    ['🐞', 'ladybug'],
    ['🦄', 'unicorn'],
    ['🌵', 'cactus'],
    ['🌲', 'tree'],
    ['🌻', 'sunflower'],
    ['🍄', 'mushroom'],
    ['🌙', 'moon'],
    ['⭐', 'star'],
    ['⚡', 'lightning'],
    ['🔥', 'fire'],
    ['🌈', 'rainbow'],
    ['❄️', 'snowflake'],
    ['☂️', 'umbrella'],
    ['🍎', 'apple'],
    ['🍌', 'banana'],
    ['🍇', 'grapes'],
    ['🍓', 'strawberry'],
    ['🍍', 'pineapple'],
    ['🥕', 'carrot'],
    ['🌽', 'corn'],
    ['🍕', 'pizza'],
    ['🍩', 'donut'],
    ['🧀', 'cheese'],
    ['☕', 'coffee'],
    ['🎈', 'balloon'],
    ['🎁', 'gift'],
    ['⚽', 'ball'],
    ['🎸', 'guitar'],
    ['🎲', 'dice'],
    ['🔑', 'key'],
    ['🔔', 'bell'],
    ['💡', 'bulb'],
    ['📷', 'camera'],
    ['✏️', 'pencil'],
    ['⏰', 'clock'],
    ['🚀', 'rocket'],
    ['🚲', 'bike'],
    ['⛵', 'boat'],
    ['🏠', 'house'],
    ['⚓', 'anchor'],
    ['🧲', 'magnet'],
    ['👑', 'crown'],
] as const;

export type Sas = (typeof SAS_EMOJIS)[number][];

export function fingerprint(sdp: string): string {
    const match = sdp.match(/^a=fingerprint:(\S+) (\S+)\r?$/m);
    if (!match) throw new Error('The connection has no certificate fingerprint.');
    return `${match[1].toLowerCase()} ${match[2].toUpperCase()}`;
}

export function nonce(): Uint8Array {
    return randomBytes(32);
}

export function commitment(value: Uint8Array): string {
    return bytesToHex(sha256(concatBytes(utf8ToBytes('qrdrop-commit-v1'), value)));
}

export function opens(commit: string, value: Uint8Array): boolean {
    return constantTimeEqual(commit, commitment(value));
}

export function sas(
    offerFingerprint: string,
    answerFingerprint: string,
    offerNonce: Uint8Array,
    answerNonce: Uint8Array,
): Sas {
    const digest = sha256(
        concatBytes(utf8ToBytes(`qrdrop-sas-v1|${offerFingerprint}|${answerFingerprint}|`), offerNonce, answerNonce),
    );
    const bits = (digest[0] << 22) | (digest[1] << 14) | (digest[2] << 6) | (digest[3] >> 2);
    return Array.from({ length: 5 }, (_, i) => SAS_EMOJIS[(bits >>> (24 - i * 6)) & 63]);
}

/** Proves, on a reconnected channel, knowledge of the secret shared over the verified one, bound to the new certificates. */
export function reconnectProof(
    secret: string,
    role: 'offerer' | 'answerer',
    offerFingerprint: string,
    answerFingerprint: string,
): string {
    return bytesToHex(
        hmac(
            sha256,
            hexToBytes(secret),
            utf8ToBytes(`qrdrop-reconnect-v1|${role}|${offerFingerprint}|${answerFingerprint}`),
        ),
    );
}

export function constantTimeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

export { bytesToHex, hexToBytes };
