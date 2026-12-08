# QRDrop

Send files between two devices by scanning a QR code. Files travel directly from browser to browser over WebRTC; the
Laravel for Rust app only relays the few-kilobyte connection handshake, and each handshake can be read once.

After pairing, both screens show 5 emojis built from both devices' encryption certificates. Comparing them catches
anyone (including this server) sitting in the middle. Dropped connections reconnect on their own and interrupted files
resume from the last byte received.

## Run it

```sh
npm install
laravel migrate
npm run tls:cert   # once, and again whenever this computer's LAN IP changes
npm run build
cargo run          # app on http://127.0.0.1:8000
npm run serve:https  # LAN entry point on https://<lan-ip>:8443
```

`npm run dev` starts the app, queue, Vite and the HTTPS proxy together. Set `APP_URL` in `.env` to
`https://<lan-ip>:8443` so the QR code points phones at the HTTPS address. Open port 8443 in your firewall if needed.

## Trusting the certificate on a phone (once)

The certificate comes from this computer's own [mkcert](https://github.com/FiloSottile/mkcert) authority, so phones need
to trust it. `npm run tls:cert` copies its public certificate to `storage/app/tls/qrdrop-local-ca.pem`; send that file to
the phone (QRDrop itself works: accept the browser warning once), then:

- **Android**: Settings → Security → Encryption & credentials → Install a certificate → CA certificate.
- **iOS**: open the file to download the profile, install it in Settings → General → VPN & Device Management, then turn
  it on in Settings → General → About → Certificate Trust Settings.

Only install it on your own devices: anyone with this computer's mkcert key could then impersonate any website to them.

## Other networks

Devices on networks that block peer-to-peer traffic need a TURN relay: set `TURN_URL`, `TURN_USERNAME` and
`TURN_CREDENTIAL` in `.env`.

## Tests

```sh
cargo test
npm test
```
