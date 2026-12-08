import type { Phase } from '../lib/session';

export const TONES: Record<Phase, 'wait' | 'ok' | 'error'> = {
    pairing: 'wait',
    verifying: 'wait',
    linked: 'ok',
    reconnecting: 'wait',
    failed: 'error',
};

export const TAGS: Record<Phase, string> = {
    pairing: 'Awaiting peer',
    verifying: 'Verify',
    linked: 'Linked · verified',
    reconnecting: 'Reconnecting',
    failed: 'Signal lost',
};
