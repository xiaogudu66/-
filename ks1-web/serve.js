/**
 * 考试1号 前端独立部署服务器
 *
 * 与后端完全分离：
 *   - 静态资源由本服务提供（默认 http://127.0.0.1:5173）
 *   - /api 请求反向代理到后端（默认 http://127.0.0.1:8201）
 *
 * 可用环境变量：
 *   PORT        前端端口，默认 5173
 *   KS1_SERVER  后端地址，默认 http://127.0.0.1:8201
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 5173);
const SERVER = process.env.KS1_SERVER || 'http://127.0.0.1:8201';
const ROOT = __dirname;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
};

function proxy(req, res) {
    const target = new URL(SERVER);
    const options = {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (target.protocol === 'https:' ? 443 : 80),
        path: req.url,
        method: req.method,
        headers: Object.assign({}, req.headers, { host: target.host })
    };
    const upstream = http.request(options, function (upRes) {
        res.writeHead(upRes.statusCode, upRes.headers);
        upRes.pipe(res);
    });
    upstream.on('error', function () {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ code: 502, message: '无法连接后端服务：' + SERVER }));
    });
    req.pipe(upstream);
}

function serveStatic(req, res) {
    let pathname = decodeURIComponent(req.url.split('?')[0]);
    if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
    }
    const filePath = path.normalize(path.join(ROOT, pathname));
    if (filePath.indexOf(ROOT) !== 0) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }
    fs.readFile(filePath, function (err, data) {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
    });
}

http.createServer(function (req, res) {
    if (req.url.indexOf('/api/') === 0) {
        proxy(req, res);
        return;
    }
    serveStatic(req, res);
}).listen(PORT, function () {
    console.log('考试1号前端已启动: http://127.0.0.1:' + PORT);
    console.log('后端接口代理: ' + SERVER);
});
