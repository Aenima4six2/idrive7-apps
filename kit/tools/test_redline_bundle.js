'use strict';
// Exercise the actual Node 8 bundle through the same head unit stub used by the emulator.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { headUnit } = require('./hu-stub');
const { rmTree } = require('./redline_test_harness');

const stage = path.resolve(process.argv[2] || path.join(__dirname, '../../dist/redline'));
const js = path.join(stage, 'source/javascript');
assert.deepStrictEqual(fs.readdirSync(js).sort(), ['app.js', 'kit'], 'only the bundle and the staged kit ship');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-preview-'));
process.env.MGU_HUD_CLAIMS = path.join(tmp, 'claims');
process.env.MGU_PANIC_DIR = tmp;
process.env.MGU_AMBIENT_FLASH = path.join(tmp, 'flash.json');
process.env.REDLINE_SHARE_DIR = path.join(tmp, 'share');
delete process.env.MGU_RENDERD_SOCKET;
delete process.env.MGU_RENDERD_FILE;
const frames = [];
const hu = headUnit(stage, {
    fresh: true, dataDir: tmp,
    image(name, cv) {
        assert.strictEqual(name, 'MAIN_GFX');
        const pixels = cv.d;
        assert(pixels && pixels.length === 1600 * 520 * 4, 'expected a full tach display');
        frames.push(crypto.createHash('sha256').update(Buffer.from(pixels)).digest('hex'));
    },
});

async function test() {
    hu.start();
    await hu.loopFn();
    assert(frames.length, 'no first frame');
    const pages = new Set([frames[frames.length - 1]]);
    for (let i = 1; i < 8; ++i) {
        const before = frames.length;
        await hu.handlers.BTN_PAGE();
        assert(frames.length > before, 'page ' + i + ' did not render');
        pages.add(frames[frames.length - 1]);
    }
    assert.strictEqual(pages.size, 8, 'all eight demo pages should render distinct images');
    console.log('Redline bundle rendered all eight pages');
}

process.on('exit', () => rmTree(tmp));
test().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
