import { describe, expect, it } from 'vite-plus/test';
import { commitment, fingerprint, nonce, opens, reconnectProof, sas } from './verify';

const A = 'sha-256 AA:11';
const B = 'sha-256 BB:22';
const MITM = 'sha-256 EE:99';

describe('verification', () => {
    it('reads the certificate fingerprint from an SDP', () => {
        expect(fingerprint('v=0\r\na=fingerprint:SHA-256 ab:cd\r\na=setup:actpass\r\n')).toBe('sha-256 AB:CD');
    });

    it('shows the same emojis on both devices when nobody is in the middle', () => {
        const [na, nb] = [nonce(), nonce()];
        expect(sas(A, B, na, nb)).toEqual(sas(A, B, na, nb));
        expect(sas(A, B, na, nb)).toHaveLength(5);
    });

    it('shows different emojis when the server swapped a fingerprint', () => {
        const differs = Array.from({ length: 50 }, () => {
            const [na, nb] = [nonce(), nonce()];
            return JSON.stringify(sas(A, MITM, na, nb)) !== JSON.stringify(sas(MITM, B, na, nb));
        });
        expect(differs.every(Boolean)).toBe(true);
    });

    it('rejects a nonce that does not open the commitment', () => {
        const value = nonce();
        expect(opens(commitment(value), value)).toBe(true);
        expect(opens(commitment(value), nonce())).toBe(false);
    });

    it('binds reconnect proofs to the role and both certificates', () => {
        const secret = '00'.repeat(32);
        expect(reconnectProof(secret, 'offerer', A, B)).toBe(reconnectProof(secret, 'offerer', A, B));
        expect(reconnectProof(secret, 'offerer', A, B)).not.toBe(reconnectProof(secret, 'answerer', A, B));
        expect(reconnectProof(secret, 'offerer', A, MITM)).not.toBe(reconnectProof(secret, 'offerer', A, B));
        expect(reconnectProof('11'.repeat(32), 'offerer', A, B)).not.toBe(reconnectProof(secret, 'offerer', A, B));
    });
});
