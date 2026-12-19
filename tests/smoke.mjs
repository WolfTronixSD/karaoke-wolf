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

  const counts = await page.evaluate(() => [window.SONGS.length, KaraokeWolf.LIB.length, document.querySelectorAll('.song-card:not(.make-card)').length]);
  check(counts[0] > 0 && counts[0] === counts[1] && counts[1] === counts[2], `all ${counts[0]} songs build and show on the home screen`);

  for (const s of ['progress', 'lab', 'takes', 'badges', 'home']) {
    await page.click(`.nav-btn[data-go="${s}"]`);
    check(await page.isVisible(`#screen-${s}`), `${s} screen opens`);
  }

  // every song opens and renders its first line
  const bad = await page.evaluate(async () => {
    const out = [];
    for (const card of document.querySelectorAll('.song-card:not(.make-card)')) {
      card.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!document.querySelector('#lyric-cur').textContent.trim()) out.push(card.querySelector('h3').textContent);
      document.querySelector('#btn-back').click();
    }
    return out;
  });
  check(!bad.length, 'every song opens with lyrics' + (bad.length ? ': ' + bad.join(', ') : ''));

  // the header Share button opens the share sheet with the app link
  await page.evaluate(() => { navigator.share = async (d) => { window.__shared = d; }; });
  await page.click('#btn-share');
  const shared = await page.evaluate(() => window.__shared);
  check(!!shared && shared.url === new globalThis.URL(URL).origin + '/' && /Karaoke Wolf/.test(shared.text), 'Share button shares the app link');

  // song data: duet parts, minor key, warm-up of the day, long-note analysis
  const data = await page.evaluate(() => {
    const KW = window.KaraokeWolf;
    const duet = KW.LIB.find((s) => s.id === 'howl-back');
    const minor = KW.LIB.find((s) => s.id === 'lonely-moon');
    const lastPad = minor.events.filter((e) => e.k === 'pad').pop();
    const d1 = KW.dailySong('2026-12-19');
    const d2 = KW.dailySong('2026-12-19');
    const d3 = KW.dailySong('2026-12-20');
    const fake = (fn) => { const smp = []; for (let t = 0.2; t < 1.6; t += 1 / 60) smp.push(t, fn(t)); return { smp, v: 1.6, lastV: 1.58 }; };
    const note = { d: 4 };
    const steady = KW.analyzeHold(fake(() => 0.03), note).kind;
    const vib = KW.analyzeHold(fake((t) => 0.4 * Math.sin(2 * Math.PI * 5.5 * t)), note).kind;
    const wob = KW.analyzeHold(fake((t) => 0.5 * Math.sin(2 * Math.PI * 1.3 * t)), note).kind;
    const ran = KW.analyzeHold({ smp: fake(() => 0).smp.slice(0, 40), v: 0.9, lastV: 0.9 }, note).ranOut;
    return {
      duet: duet.duet && duet.lines[0].part === 'A' && duet.lines[1].part === 'B' && duet.lines[4].part === 'AB',
      minorEnd: lastPad.ms.map((m) => m % 12).sort((a, b) => a - b).join(','),
      daily: d1.lines.length === 12 && d1.artist === d2.artist && d1.notes.length > 20,
      dailyChanges: d1.artist !== d3.artist || d1.lines.join() !== d3.lines.join(),
      steady, vib, wob, ran,
    };
  });
  check(data.duet, 'duet song has A, B and both parts');
  check(data.minorEnd === '0,4,9', `minor song ends on A minor (got ${data.minorEnd})`);
  check(data.daily, 'warm-up of the day builds the same set all day');
  check(data.dailyChanges, 'warm-up of the day changes the next day');
  check(data.steady === 'steady' && data.vib === 'vibrato' && data.wob === 'wobbly', `long notes: steady/vibrato/wobbly detected (${data.steady}/${data.vib}/${data.wob})`);
  check(data.ran === true, 'long notes: running out of air is detected');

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
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('#rs-card')]);
  check(dl && /\.png$/.test(dl.suggestedFilename()), 'share card downloads a picture');
  await page.click('#rs-home');
  const prog = await page.evaluate(() => ({ h: JSON.parse(localStorage.getItem('kw:history') || '[]').length, s: KaraokeWolf.streakInfo().current }));
  check(prog.h === 1 && prog.s === 1, `the run is saved to progress and starts a streak (${prog.h} run, ${prog.s} day)`);
  await page.click('.nav-btn[data-go="progress"]');
  check((await page.locator('#pg-runs tbody tr').count()) === 1, 'progress screen lists the run');
  check((await page.locator('#pg-cal i.on').count()) === 1, 'progress calendar marks today');

  // TV view: giant lyrics, no lane; Escape leaves it
  await page.click('.nav-btn[data-go="home"]');
  await page.click('.song-card');
  await page.click('#btn-tv');
  check(await page.isHidden('#lane') && await page.isVisible('#lyric-cur') && await page.isVisible('#tv-exit'), 'TV view shows only the lyrics');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check(!(await page.evaluate(() => document.body.classList.contains('tv'))), 'Escape leaves TV view');
  await page.click('#btn-back');

  // Party mode on the duet: both singers get points and a winner is shown
  await page.click('#btn-party');
  await page.fill('#pt-name1', 'Ava');
  await page.fill('#pt-name2', 'Ben');
  await page.click('#pt-on');
  await page.click('.chip[data-cat="duets"]');
  await page.click('.song-card:not(.make-card)');
  check((await page.textContent('#lyric-who')).includes('Ava'), 'party mode shows whose turn it is');
  await page.click('#btn-play');
  const dsecs = await page.evaluate(() => KaraokeWolf.state().song.seconds / 1.3);
  await page.waitForSelector('#results:not([hidden])', { timeout: (dsecs + 15) * 1000 });
  const pr = await page.evaluate(() => KaraokeWolf.state().party.score);
  check(pr[0] > 0 && pr[1] > 0 && await page.isVisible('#rs-party'), `party results show both singers (${pr.join(' vs ')})`);
  await page.click('#rs-home');
  await page.click('#btn-party');
  await page.click('#pt-off');
  await page.click('.chip[data-cat="all"]');

  // Song maker: type words, tap notes, save, find it in My songs
  await page.click('.make-card');
  check(await page.isVisible('#screen-maker'), 'song maker opens');
  await page.fill('#mk-title', 'Test Howl');
  await page.fill('#mk-words', 'hel-lo moon');
  for (const m of [60, 64, 67]) await page.click(`#mk-keys [data-m="${m}"]`);
  check((await page.inputValue('#mk-lines')) === 'hel-:C4/1 lo:E4/1 moon:G4/1', 'tapping keys writes the syllables and notes');
  await page.click('#mk-save');
  await page.click('.nav-btn[data-go="home"]');
  await page.click('.chip[data-cat="mine"]');
  check((await page.textContent('#song-grid')).includes('Test Howl'), 'saved song shows under My songs');
  await page.click('.chip[data-cat="all"]');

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
    const want = await page.evaluate(() => KaraokeWolf.LIB.length + KaraokeWolf.mine().length);
    check((await page.locator('.song-card:not(.make-card)').count()) === want, 'app loads offline (with your own songs)');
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
    for (const s of ['home', 'progress', 'lab', 'takes', 'badges']) {
      await p.evaluate((s) => document.querySelector(`.nav-btn[data-go="${s}"]`).click(), s);
      await p.waitForTimeout(100);
      const wide = await p.evaluate(() => [...document.querySelectorAll('.screen.active *')]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && el.offsetParent !== null && !el.closest('.sheet')).length);
      check(wide === 0, `${width}px ${s}: nothing sticks out past the screen edge`);
    }
    await p.evaluate(() => document.querySelector('.make-card').click());
    await p.waitForTimeout(100);
    const wideMk = await p.evaluate(() => [...document.querySelectorAll('.screen.active *')]
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && el.offsetParent !== null).length);
    check(wideMk === 0, `${width}px song maker: nothing sticks out past the screen edge`);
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
