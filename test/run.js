#!/usr/bin/env node
/* Runs test/index.html in headless Chrome/Edge (via DevTools Protocol, real time) and reports the result.
 * Usage: node test/run.js   (Node 22+; set CHROME_PATH to override browser detection)
 * You can also simply open test/index.html in any browser.
 */
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var url = require('url');
var spawn = require('child_process').spawn;

var TIMEOUT_MS = 60000;

function findBrowser() {
    var candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser'
    ];
    for (var i = 0; i < candidates.length; i++) {
        if (candidates[i] && fs.existsSync(candidates[i])) return candidates[i];
    }
    return null;
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function waitForPort(profileDir, deadline) {
    var file = path.join(profileDir, 'DevToolsActivePort');
    while (Date.now() < deadline) {
        if (fs.existsSync(file)) {
            var port = fs.readFileSync(file, 'utf8').split('\n')[0].trim();
            if (port) return port;
        }
        await sleep(100);
    }
    throw new Error('browser did not start');
}

function checkDocsCopy() {
    var root = path.join(__dirname, '..');
    var src = fs.readFileSync(path.join(root, 'scrollhint.js'), 'utf8');
    var copy = path.join(root, 'docs', 'scrollhint.js');
    if (!fs.existsSync(copy) || fs.readFileSync(copy, 'utf8') !== src) {
        console.error('docs/scrollhint.js is out of date. Run: npm run sync-docs');
        return false;
    }
    return true;
}

async function main() {
    if (!checkDocsCopy()) return 1;
    if (typeof WebSocket === 'undefined') {
        console.error('Node 22+ is required (global WebSocket).');
        process.exit(2);
    }
    var browser = findBrowser();
    if (!browser) {
        console.error('Chrome/Chromium not found. Set CHROME_PATH, or open test/index.html in a browser.');
        process.exit(2);
    }

    var deadline = Date.now() + TIMEOUT_MS;
    var profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrollhint-test-'));
    var proc = spawn(browser, [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--window-size=1200,800',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profileDir,
        'about:blank'
    ], { stdio: 'ignore' });

    var ws;
    try {
        var port = await waitForPort(profileDir, deadline);
        var targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
        var target = targets.filter(function (t) { return t.type === 'page'; })[0];
        if (!target) throw new Error('no page target');

        ws = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise(function (res, rej) { ws.onopen = res; ws.onerror = rej; });

        var id = 0;
        var pending = {};
        ws.onmessage = function (ev) {
            var msg = JSON.parse(ev.data);
            if (msg.id && pending[msg.id]) { pending[msg.id](msg); delete pending[msg.id]; }
        };
        var send = function (method, params) {
            return new Promise(function (res) {
                id++;
                pending[id] = res;
                ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
            });
        };

        var pageUrl = url.pathToFileURL(path.join(__dirname, 'index.html')).href;
        await send('Page.navigate', { url: pageUrl });

        var text = '';
        while (Date.now() < deadline) {
            await sleep(250);
            var r = await send('Runtime.evaluate', {
                expression: "(document.getElementById('result') || {}).textContent || ''",
                returnByValue: true
            });
            text = (r.result && r.result.result && r.result.result.value) || '';
            if (/RESULT: (PASS|FAIL)/.test(text)) break;
        }

        console.log(text || '(no result)');
        if (!/RESULT: (PASS|FAIL)/.test(text)) console.log('TIMEOUT');
        return /RESULT: PASS/.test(text) ? 0 : 1;
    } finally {
        if (ws) try { ws.close(); } catch (e) { /* ignore */ }
        proc.kill();
        await sleep(300);
        try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
    }
}

main().then(function (code) { process.exit(code); }, function (err) {
    console.error(err);
    process.exit(1);
});
