#!/bin/sh
# Issues a certificate for this machine's LAN address with the local mkcert CA. Rerun when the LAN IP changes.
set -eu
cd "$(dirname "$0")/.."
ip=$(ip route get 1.1.1.1 | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
mkdir -p storage/app/tls
mkcert -cert-file storage/app/tls/cert.pem -key-file storage/app/tls/key.pem "$ip" localhost 127.0.0.1 ::1
cp "$(mkcert -CAROOT)/rootCA.pem" storage/app/tls/qrdrop-local-ca.pem
echo "Certificate issued for $ip. Install storage/app/tls/qrdrop-local-ca.pem on phones to trust it."
