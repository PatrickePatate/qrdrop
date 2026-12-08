// Terminates TLS for the LAN and forwards to the app, which only speaks plain HTTP...
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';

const port = Number(process.env.HTTPS_PORT ?? 8443);
const target = { host: '127.0.0.1', port: Number(process.env.SERVER_PORT ?? 8000) };
if (!existsSync('storage/app/tls/cert.pem')) {
    console.log('No certificate yet: run `npm run tls:cert` to serve the app over HTTPS on your LAN.');
    // Stay alive so `npm run dev` (concurrently --kill-others) keeps the other processes running...
    setInterval(() => {}, 1 << 30);
} else {
    serve();
}

function serve() {
    const tls = { cert: readFileSync('storage/app/tls/cert.pem'), key: readFileSync('storage/app/tls/key.pem') };

    const server = https.createServer(tls, (req, res) => {
        const headers = {
            ...req.headers,
            'x-forwarded-for': req.socket.remoteAddress,
            'x-forwarded-proto': 'https',
            'x-forwarded-host': req.headers.host,
            'x-forwarded-port': String(port),
        };
        const upstream = http.request({ ...target, method: req.method, path: req.url, headers }, (response) => {
            res.writeHead(response.statusCode ?? 502, response.headers);
            response.pipe(res);
        });
        upstream.on('error', () => {
            if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
            res.end('The app is not running on port ' + target.port);
        });
        req.pipe(upstream);
    });

    server.listen(port, '0.0.0.0', () =>
        console.log(`HTTPS proxy on https://0.0.0.0:${port} → http://${target.host}:${target.port}`),
    );
}
