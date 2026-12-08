import { describe, expect, it } from 'vite-plus/test';
import { withLanCandidates } from './peer';

const SDP = [
    'v=0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=candidate:1 1 udp 2113937151 abc-123.local 51000 typ host generation 0',
    'a=candidate:2 1 udp 1677729535 203.0.113.9 51000 typ srflx raddr 0.0.0.0 rport 0',
    'a=sctp-port:5000',
    '',
].join('\r\n');

describe('LAN candidates', () => {
    it('adds a host candidate with the address the server saw, on the same port', () => {
        const sdp = withLanCandidates({ sdp: SDP, ip: '192.168.1.20' });
        expect(sdp).toContain('a=candidate:1lan 1 udp 2113937151 192.168.1.20 51000 typ host generation 0\r\n');
        expect(sdp).toContain('abc-123.local');
        expect(sdp.indexOf('1lan')).toBeGreaterThan(sdp.indexOf('typ srflx'));
        expect(sdp.indexOf('1lan')).toBeLessThan(sdp.indexOf('a=sctp-port'));
    });

    it('leaves the SDP alone without a usable address', () => {
        expect(withLanCandidates({ sdp: SDP, ip: null })).toBe(SDP);
        expect(withLanCandidates({ sdp: SDP, ip: 'evil\r\na=x' })).toBe(SDP);
    });
});
