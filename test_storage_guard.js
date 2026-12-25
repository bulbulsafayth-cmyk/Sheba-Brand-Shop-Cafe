// Storage Guard (v4.28) fixture test: backup verify, tamper, current-year guard.
// Usage: node test_storage_guard.js [path-to-index.html]
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('./.test-deps/node_modules/jsdom');
const file = process.argv[2] || __dirname + '/index.html';
const html = fs.readFileSync(file, 'utf8');
let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed++; console.log('  PASS', name); } else { failed++; console.log('  FAIL', name, extra || ''); } };

(async () => {
  const vc = new VirtualConsole();
  const dom = new JSDOM(html, { url: 'https://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc });
  const { window } = dom; const { document } = window;
  await new Promise(r => window.addEventListener('load', r, { once: true }));
  await new Promise(r => setTimeout(r, 1500));
  const sg = window.__sg;
  check('storage guard code present', !!sg);
  if (!sg) { console.log(`\n${passed} passed, ${failed} failed`); process.exit(1); }
  check('warn 350 / action 400', sg.SG_WARN_MB === 350 && sg.SG_ACTION_MB === 400);
  check('nav is Admin only', !!document.querySelector('[data-tab="storageguard"].adminOnly'));
  check('section + meter + buttons exist', !!document.getElementById('storageguard') && !!document.getElementById('sgMeter')
    && !!document.getElementById('sgBackupBtn') && !!document.getElementById('sgArchiveBtn') && !!document.getElementById('sgRestoreBtn'));
  const years = [...document.getElementById('sgYear').options].map(o => parseInt(o.value, 10));
  check('year select previous years only', years.length > 0 && years.every(y => y < sg.sgCurrentYear()), years.join(','));
  check('archive locked before verify', document.getElementById('sgArchiveBtn').disabled === true);
  check('archive not allowed without admin/verify', sg.sgArchiveAllowed(sg.sgCurrentYear() - 1) === false);
  check('bounds ts +06', sg.sgBounds(2026, true)[0] === '2026-01-01T00:00:00+06:00' && sg.sgBounds(2026, true)[1] === '2027-01-01T00:00:00+06:00');
  check('bounds date', sg.sgBounds(2026, false)[0] === '2026-01-01' && sg.sgBounds(2026, false)[1] === '2027-01-01');
  check('live stock/settings never archived', !sg.SG_TABLES.some(t => ['products','branches','charge_rates','profiles'].includes(t.name)));

  const tables = {}; const counts = {};
  for (const t of sg.SG_TABLES) { tables[t.name] = t.name === 'sales' ? [{ id: 1, quantity: 2, unit_price: 100 }] : []; counts[t.name] = tables[t.name].length; }
  const good = { kind: 'storage-guard-year-backup', year: sg.sgCurrentYear() - 1, counts, tables, checksum: sg.sgHash(JSON.stringify(tables)) };
  check('valid previous-year backup verifies', sg.sgVerifyBackupData(JSON.parse(JSON.stringify(good))).ok === true);
  const tampered = JSON.parse(JSON.stringify(good)); tampered.tables.sales[0].unit_price = 999;
  check('tampered backup rejected (checksum)', sg.sgVerifyBackupData(tampered).ok === false);
  const wrongCount = JSON.parse(JSON.stringify(good)); wrongCount.counts.sales = 5;
  check('count mismatch rejected', sg.sgVerifyBackupData(wrongCount).ok === false);
  const curYear = JSON.parse(JSON.stringify(good)); curYear.year = sg.sgCurrentYear();
  check('current-year backup rejected', sg.sgVerifyBackupData(curYear).ok === false);
  check('non-backup file rejected', sg.sgVerifyBackupData({ hello: 1 }).ok === false);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
