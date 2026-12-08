// Karaoke Wolf smoke test: drives the real app in headless Chromium.
//
//   python3 -m http.server 8123 &
//   npm install --no-save playwright && npx playwright install chromium
//   node tests/smoke.mjs http://localhost:8123/
//
// A fake microphone sings the melody, so scoring is checked end to end.

import { chromium } from 'playwright';

const URL = process.argv[2] || 'http://localhost:8123/';
const failures = [];
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failures.push(msg); };

// Replaces getUserMedia with an oscillator that follows the current note.
function fakeMic() {
  navigator.mediaDevices.getUserMedia = async () => {
    const ac = new AudioContext();
    const o = ac.createOscillator();
    o.type = 'triangle';
    const g = ac.createGain();
    g.gain.value = 0.3;
    const d = ac.createMediaStreamDestination();
    o.connect(g).connect(d);
    o.start();
    setInterval(() => {
      const KW = window.KaraokeWolf;
      const cur = KW && KW.state();
      if (!cur) return;
      const b = KW.beatNow();
      const n = cur.song.notes.find((x) => x.t <= b && x.t + x.d > b) || cur.song.notes.find((x) => x.t > b);
      if (n) o.frequency.value = 440 * Math.pow(2, (n.midi + cur.transpose - 69) / 12);
    }, 10);
    return d.stream;
  };
}

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const watch = (page) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
};

try {
  console.log('Desktop');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(fakeMic);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(URL);
  await page.waitForFunction(() => window.KaraokeWolf);

  const counts = await page.evaluate(() => [window.SONGS.length, KaraokeWolf.LIB.length, document.querySelectorAll('.song-card').length]);
  check(counts[0] > 0 && counts[0] === counts[1] && counts[1] === counts[2], `all ${counts[0]} songs build and show on the home screen`);

  for (const s of ['lab', 'takes', 'badges', 'home']) {
    await page.click(`.nav-btn[data-go="${s}"]`);
    check(await page.isVisible(`#screen-${s}`), `${s} screen opens`);
  }

  // every song opens and renders its first line
  const bad = await page.evaluate(async () => {
    const out = [];
    for (const card of document.querySelectorAll('.song-card')) {
      card.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!document.querySelector('#lyric-cur').textContent.trim()) out.push(card.querySelector('h3').textContent);
      document.querySelector('#btn-back').click();
    }
    return out;
  });
  check(!bad.length, 'every song opens with lyrics' + (bad.length ? ': ' + bad.join(', ') : ''));

  // "Hear line" must stop when you leave the stage
  await page.click('.song-card');
  await page.click('#btn-hear');
  await page.waitForTimeout(300);
  await page.click('#btn-back');
  await page.waitForTimeout(200);
  check((await page.evaluate(() => KaraokeWolf.eng.live.size)) === 0, 'leaving the stage stops the line preview');

  // lyric sheet opens, lines are buttons, Escape closes it
  await page.click('.song-card');
  await page.click('#btn-sheet');
  check(await page.isVisible('#sheet .go'), 'lyric sheet lines are buttons');
  await page.keyboard.press('Escape');
  check(await page.isHidden('#sheet'), 'Escape closes the lyric sheet');
  await page.click('#btn-back');

  // settings dialog: focus moves in, Escape closes
  await page.click('#btn-settings');
  await page.waitForTimeout(100);
  check(await page.evaluate(() => document.querySelector('#settings').contains(document.activeElement)), 'settings dialog takes focus');
  await page.keyboard.press('Escape');
  check(await page.isHidden('#settings'), 'Escape closes settings');

  // a full song with the fake mic singing along
  await page.click('#btn-mic');
  await page.waitForTimeout(300);
  await page.evaluate(() => { const s = document.querySelector('#in-tempo'); s.value = 130; s.dispatchEvent(new Event('input')); });
  await page.evaluate(() => [...document.querySelectorAll('.song-card')].find((c) => c.textContent.includes('Twinkle')).click());
  await page.click('#btn-play');
  const secs = await page.evaluate(() => KaraokeWolf.state().song.seconds / 1.3);
  await page.waitForSelector('#results:not([hidden])', { timeout: (secs + 15) * 1000 });
  const acc = parseInt(await page.textContent('#rs-acc'), 10);
  check(acc >= 60, `singing along scores well (accuracy ${acc}%)`);
  check(await page.evaluate(() => document.querySelector('#results').contains(document.activeElement)), 'results dialog takes focus');
  await page.click('#rs-home');

  // offline: the service worker serves the app with no network
  const sw = await page.evaluate(async () => {
    if (!navigator.serviceWorker) return false;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 8000))]);
    return !!(reg && reg.active);
  });
  check(sw, 'service worker is active');
  if (sw) {
    const before = errors.length;
    await ctx.setOffline(true);
    await page.reload();
    check((await page.locator('.song-card').count()) === counts[0], 'app loads offline');
    await ctx.setOffline(false);
    errors.length = before; // failed font downloads while offline are expected
  }
  await ctx.close();

  console.log('Phones');
  for (const width of [320, 390]) {
    const m = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true });
    const p = await m.newPage();
    watch(p);
    await p.goto(URL);
    await p.waitForFunction(() => window.KaraokeWolf);
    for (const s of ['home', 'lab', 'takes', 'badges']) {
      await p.evaluate((s) => document.querySelector(`.nav-btn[data-go="${s}"]`).click(), s);
      await p.waitForTimeout(100);
      const wide = await p.evaluate(() => [...document.querySelectorAll('.screen.active *')]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && el.offsetParent !== null && !el.closest('.sheet')).length);
      check(wide === 0, `${width}px ${s}: nothing sticks out past the screen edge`);
    }
    const head = await p.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().height);
    check(head <= 120, `${width}px header is compact (${Math.round(head)}px)`);
    await m.close();
  }

  check(!errors.length, 'no console errors' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
} finally {
  await browser.close();
}

if (failures.length) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
