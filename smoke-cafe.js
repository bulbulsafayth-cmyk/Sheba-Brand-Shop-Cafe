// jsdom smoke test for the Cafe single-file app.
// Usage: node smoke-cafe.js [path-to-index.html]
// Checks the app loads with zero JS errors and the main UI works.
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('./.test-deps/node_modules/jsdom');

const file = process.argv[2] || __dirname + '/index.html';
const html = fs.readFileSync(file, 'utf8');

const errors = [];
const resourceErrors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => {
  const msg = String((e && e.detail) || e);
  if (/Not implemented: window\.scrollTo/.test(msg)) return; // jsdom limitation, not an app bug
  if (/Could not load (script|link)/.test(msg)) { resourceErrors.push(msg); return; }
  errors.push('jsdomError: ' + msg);
});
vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) { passed++; console.log('  PASS', name); }
  else { failed++; console.log('  FAIL', name, extra ? '— ' + extra : ''); }
}

(async () => {
  const dom = new JSDOM(html, {
    url: 'https://localhost/',
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      window.__errors = [];
      window.addEventListener('error', e => window.__errors.push(e.message || String(e.error || e)));
    },
  });
  const { window } = dom;
  const { document } = window;
  await new Promise(r => window.addEventListener('load', r, { once: true }));
  await new Promise(r => setTimeout(r, 8000)); // let CDN + init settle
  console.log('Smoke test:', file);
  const pageErrors = (window.__errors || []).filter(m => !/scrollTo/.test(m));
  check('zero JS errors on load', pageErrors.length === 0 && errors.length === 0,
    [...pageErrors, ...errors].slice(0, 3).join(' | '));
  if (resourceErrors.length) console.log('  NOTE resource load failures (CDN):', resourceErrors.length);

  check('storage guard admin tab + meter + locked archive (v4.29)', !!document.querySelector('[data-tab="storageguard"].adminOnly') && !!document.getElementById('sgMeter') && document.getElementById('sgArchiveBtn').disabled === true && !!window.__sg);
  check('login has Admin / Showroom Manager toggle tabs', !!document.getElementById('loginTabAdmin') && !!document.getElementById('loginTabManager'));
  check('single login form with User ID + password + Show toggle', !!document.getElementById('loginForm') && !!document.getElementById('loginEmail') && !!document.getElementById('loginPass') && !!document.getElementById('loginPwEye'));
  check('login header shows Sanguine name + logo Option3 (v4.57)', /Sanguine Brandshop Cafe Sales System/.test(document.getElementById('authPanel')?.textContent || '') && !!document.querySelector('.loginlogo') && /^Sanguine Brandshop Cafe Sales System$/.test(document.title) && /Sanguine Brandshop Cafe Sales System/.test(document.querySelector('header')?.textContent || '') && !!document.querySelector('.brandlogo'));
  check('login toggle defaults to Admin', document.getElementById('loginTabAdmin').classList.contains('active') && document.getElementById('loginEmail').placeholder === 'Admin ID');
  const eyes = document.querySelectorAll('.pw-eye').length;
  check('one password Show button', eyes === 1, `got ${eyes}`);
  check('header shows Version 4.60', /Version 4\.60/.test(document.querySelector('header')?.textContent || ''));
  check('footer shows Version 4.60', /Version 4\.60/.test(document.querySelector('footer')?.textContent || ''));

  const darkBtn = [...document.querySelectorAll('button')].find(b => /🌙|☀️/.test(b.textContent));
  if (darkBtn) {
    darkBtn.click();
    check('dark toggle works', document.body.classList.contains('dark'));
    darkBtn.click();
  } else check('dark toggle button found', false);

  check('sales tab visible to Admin and managers', !document.querySelector('[data-tab="sales"]').classList.contains('managerOnly'));
  check('products tab visible to Admin too (edit/delete/import)', !document.querySelector('[data-tab="products"]').classList.contains('managerOnly'));
  check('collect-due tab is manager-only (hidden for Admin)', document.querySelector('[data-tab="dues"]').classList.contains('managerOnly'));
  check('purchases menu entry removed', !document.querySelector('[data-tab="purchases"]'));
  check('profit visible to managers, total purchases Admin-only', !document.getElementById('profit').closest('.card').classList.contains('adminOnly') && document.getElementById('totalPurchases').closest('.card').classList.contains('adminOnly'));
  check('sellshowroom tab is admin-only', document.querySelector('[data-tab="sellshowroom"]').classList.contains('adminOnly'));
  check('sellshowroom has showroom cards + 3 steps + summary', !!document.getElementById('sellCards') && !!document.getElementById('sellStep1') && !!document.getElementById('sellStep3') && !!document.getElementById('sellSummaryBody'));
  check('sell panel has no Received-now field', !document.getElementById('sellPaid'));
  check('sell brand is a dropdown with only Afia\'s brands', document.getElementById('sellBrand').tagName === 'SELECT' && [...document.getElementById('sellBrand').options].map(o => o.value).join(',') === ',Vivo,Oppo,Realme,Honor,Samsung,Nokia,Extra,HTC,ZTE');
  const posSteps = [...document.querySelectorAll('#saleForm .pos-step')].map(el => el.textContent.trim());
  check('sale form order is Customer, Product, Collection', posSteps[0].includes('Customer details') && posSteps[1].includes('Product details') && posSteps[3].includes('Collection'));
  check('collection step holds payment + received + save', !!document.querySelector('#saleForm .pos-right #payChips') && !!document.querySelector('#saleForm .pos-right #salePaid') && !!document.querySelector('#saleForm .pos-right #saveSaleBtn'));
  const navOrder = [...document.querySelectorAll('.tabs button')].map(b => b.dataset.tab);
  check('sellshowroom sits right under products', navOrder.indexOf('sellshowroom') === navOrder.indexOf('products') + 1);
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
  check('dark mode brightens muted text', /body\.dark\s*\{\s*--muted:#e0a8c8/.test(css));
  check('dark mode fixes selected showroom card', /body\.dark \.sell-card\.sel\{background:#5c1a42;color:#fff/.test(css));
  check('dark mode brightens placeholders', /body\.dark input::placeholder/.test(css));
  // v1.42: Sell to Showroom text is clearer (bigger, darker labels/hints/steps)
  check('sell to showroom text is clearer (bigger, darker labels/hints)', /#sellshowroom \.small\{font-size:13px;color:#475569\}/.test(css) && /#sellshowroom \.lbl\{font-size:13px;color:#334155/.test(css) && /#sellshowroom \.sell-step\{font-size:14px;font-weight:700;color:#475569\}/.test(css) && /#sellshowroom \.sell-card span:nth-child\(2\)\{font-weight:600\}/.test(css));
  // v1.45: Preview button on the right of the steps line + preview modal
  const stepsRow = document.querySelector('.sell-steps');
  check('preview button sits at the right of the steps line', !!document.getElementById('sellPreviewBtn') && stepsRow && stepsRow.lastElementChild && stepsRow.lastElementChild.id === 'sellPreviewBtn');
  check('delivery preview modal exists with its buttons', !!document.getElementById('sellPreviewModal') && !!document.getElementById('sellPreviewBody') && !!document.getElementById('sellPreviewCloseBtn') && !!document.getElementById('sellPreviewSendBtn'));
  check('preview builder exists in source', /function sellPreviewHtml/.test(html) && /function openSellPreview/.test(html) && /function closeSellPreview/.test(html));
  // v1.46: Bkash spelling + Bank account dropdown
  check('payment chips spell it Bkash (B big, k small, rest small)', /data-v="Bkash">📱 Bkash</.test(html) && !/bKash/.test(html));
  check('Bank has an account dropdown with the seven accounts', !!document.getElementById('bankRow') && [...document.querySelectorAll('#bankAccountSel option')].map(o => o.textContent).join('|') === 'Dutch Bangla Bank|DBBL 1994|DBBL 5451|Dhaka Bank Telecom|City Bank Telecom|One Bank Distribution|Brac Bank');
  check('Bank account is saved with the sale', /const BANK_ACCOUNTS = \['Dutch Bangla Bank', 'DBBL 1994', 'DBBL 5451', 'Dhaka Bank Telecom', 'City Bank Telecom', 'One Bank Distribution', 'Brac Bank'\]/.test(html) && /if\(v === 'Bank'\) return 'Bank \(' \+ \$id\('bankAccountSel'\)\.value \+ '\)'/.test(html));
  check('Bangla QR accounts include Brac Bank', /const QR_BANKS = \['One Bank', 'UCBL Sheba BS Cafe', 'DBBL Sheba BS Cafe', 'Brac Bank'\]/.test(html));
  // v1.47: Card Sale Report tab + Ok Wallet payment method
  check('card sale report tab + wrap exist (visible to both roles)', !!document.getElementById('repTabCard') && !!document.getElementById('dailyCardWrap'));
  check('Ok Wallet is removed everywhere (One Bank is Ok Wallet)', !/Ok Wallet/.test(html) && !/\['Ok Wallet'/.test(html));
  // v1.50: Mac-style motion (spring easing, soft fades, gentle lifts)
  check('Mac motion: spring easing variables exist', /--ease-spring:cubic-bezier\(\.34,1\.56,.64,1\)/.test(html) && /--ease-smooth:cubic-bezier\(\.22,1,.36,1\)/.test(html));
  check('Mac motion: tabs fade + rise, modals spring in, overlay fades', /\.tabcontent\{animation:tabIn/.test(html) && /\.modal\{animation:popIn \.32s var\(--ease-spring\)/.test(html) && /\.modal-overlay\{animation:overlayIn/.test(html));
  check('Mac motion: buttons lift on hover, cards spring', /button:not\(:disabled\):hover\{transform:translateY\(-1px\)\}/.test(html) && /\.sell-card:hover\{transform:translateY\(-2px\)/.test(html));
  // v1.51: Face login (Supabase passkeys / WebAuthn)
  check('passkey client flag is set', /experimental: \{ passkey: true \}/.test(html));
  check('login page has a Face ID button + note', !!document.getElementById('passkeyLoginBtn') && !!document.getElementById('passkeyNote'));
  check('header has a register-face-login button', !!document.getElementById('passkeyBtn'));
  check('passkey sign-in + register wired with clear error text', /sb\.auth\.signInWithPasskey\(\)/.test(html) && /sb\.auth\.registerPasskey\(\)/.test(html) && /Relying Party Origins/.test(html) && /isUserVerifyingPlatformAuthenticatorAvailable/.test(html));
  // v1.52: Face login buttons are always visible — unsupported devices get an explanation, not silence
  check('face login buttons always shown, faded + explained when unsupported', /async function initPasskeyButtons\(\)/.test(html) && /if\(!passkeySupported\)\{ authStatus\.textContent = 'এই ডিভাইসে Face ID/.test(html) && /if\(!passkeySupported\)\{ alert\('এই ডিভাইসে Face ID/.test(html) && !/showPasskeyLoginIfSupported/.test(html));
  // v1.53: register checks the live session first; "Auth session missing" is explained in Bengali
  check('face login register checks the session first', /const \{ data: \{ session \} \} = await sb\.auth\.getSession\(\);/.test(html) && /if\(!session\)\{ alert\('লগইন সেশন পাওয়া যাচ্ছে না/.test(html));
  check('auth session missing error is explained in Bengali', /\/auth session missing\//.test(html) && /লগইন সেশন পাওয়া যাচ্ছে না — একবার Logout করে/.test(html));
  // v1.54: invalid RP ID error is explained in Bengali (Dashboard fix)
  check('invalid RP ID error points to the Dashboard RP ID setting', /\/rp id\/\.test\(m\) && \/invalid\/\.test\(m\)/.test(html) && /Relying Party ID-তে bulbulsafayth-cmyk\.github\.io বসান/.test(html));
  // v1.55: due-collection popup has Bank/Card account dropdowns like the sale form
  check('collect-due Bank account dropdown has the 7 accounts', (() => { const s = document.getElementById('payBankAccountSel'); return !!s && s.options.length === 7 && [...s.options].some(o => o.text === 'DBBL 1994'); })());
  check('collect-due Card account dropdown has the 6 POS accounts', (() => { const s = document.getElementById('payCardAccountSel'); return !!s && s.options.length === 6 && [...s.options].some(o => o.text === 'Ucbl Sheba Bs Cafe Pos'); })());
  check('collect-due account rows start hidden', !!document.getElementById('payBankRow')?.classList.contains('hidden') && !!document.getElementById('payCardRow')?.classList.contains('hidden'));
  check('collect-due save builds Bank/Card (account) payment text', /payMethodFull = payMethod === 'Bank' \? 'Bank \(' \+ document\.getElementById\('payBankAccountSel'\)\.value/.test(html) && /p_payment_method: payMethodFull/.test(html));
  // v1.56: short collection is blocked (no due sales) in split and single payment
  check('empty split save is blocked with its own message', /splitOn && paid === 0\) alert\('No split amounts entered\./.test(html));
  check('short collection is blocked, Admin-to-showroom exempt', /if\(!toShowroomId && paid < t\.total\)/.test(html) && /Collected amount is short by ' \+ money\(t\.total - paid\) \+ '\. Enter the remaining amount — due sales are not allowed\.'/.test(html));
  check('split info no longer promises due saving', /enter the remaining ' \+ money\(rest\)/.test(html) && !/will be saved as due/.test(html));
  // v1.57: Admin low-stock blocking alert (2 or less in any showroom)
  check('low-stock alert modal exists, hidden, with OK button', !!document.getElementById('lowStockAlertModal')?.classList.contains('hidden') && !!document.getElementById('lowStockAlertOk') && !!document.getElementById('lowStockAlertList'));
  check('low-stock alert is Admin-only, once per session, warehouse/hidden excluded', /if\(lowStockAlertShown \|\| !isAdmin\(\) \|\| !branchRows\.length\) return;/.test(html) && /b\.name !== WAREHOUSE_NAME && !HIDDEN_BRANCHES\.includes\(b\.name\)/.test(html));
  check('low-stock alert groups IMEI rows per model and alerts at 2 or less', /g\.qty \+= Number\(p\.quantity \|\| 0\)/.test(html) && /filter\(g => g\.qty <= 2\)/.test(html));
  // v1.58/v1.59: stock summary grouped by brand, model-wise, all branches
  check('brand-wise model-grouped summary for every branch', /brandStockSummary\(ps\)/.test(html) && !!document.getElementById('stockSummaryTitle'));
  check('brand summary has brand order, per-brand and grand totals', /const ORDER = \['Vivo','Oppo','Realme','Honor','Samsung','Nokia','Extra','HTC','ZTE'\]/.test(html) && /Total stock/.test(html) && /pcs · /.test(html));
  // v1.60: zero-stock leftover rows hidden from stock summary
  check('zero-stock models hidden from summary', /\[\.\.\.b\.models\.values\(\)\]\.filter\(m => m\.qty > 0\)/.test(html));
  // v1.61: low stock card counts models, not IMEI rows
  check('low stock card counts model groups 1-5', /const g = lowModels\.get\(k\) \|\| \{ qty: 0, cat: normCategory\(p\.category\) \}/.test(html) && /filter\(g => g\.qty > 0 && g\.qty <= 5\)\.length/.test(html) && /Low stock models \(5 or less\)/.test(html));
  // v1.62: Sales list date select (defaults to today, Today/All dates buttons)
  check('sales date select with today default and summary', !!document.getElementById('salesDate') && !!document.getElementById('salesTodayBtn') && !!document.getElementById('salesAllDatesBtn') && /getElementById\('salesDate'\)\.value = today\(\)/.test(html) && /if\(selDate\) list = list\.filter\(s => s\.date === selDate\)/.test(html));
  // v1.63: Sale date on New sale form (backdated entry, no future dates)
  check('sale date field defaults today, future blocked, backdate updates created_at', !!document.getElementById('saleDate') && /getElementById\('saleDate'\)\.max = today\(\)/.test(html) && /Sale date cannot be in the future/.test(html) && /created_at: saleDate \+ 'T12:00:00\+06:00'/.test(html));
  // v1.64: category-wise stock report + dashboard category split + clearer cards
  check('stock report brand-wise groups with grand total', /Stock Report — Brand Wise/.test(html) && /sr-grand/.test(html) && /function normCategory\(c\)/.test(html));
  check('dashboard cards show Mobile/Accessories split and chips', !!document.getElementById('stockUnitsSplit') && !!document.getElementById('lowStockSplit') && !!document.getElementById('stockCatChips'));
  check('dashboard card text clearer', /\.card \.label\{color:#334155;font-size:14px;font-weight:700\}/.test(html) && /\.card \.value\{font-size:30px;font-weight:800\}/.test(html));
  // v1.66: stock summary grouped by brand + category
  check('summary groups brand + category', /const key = \(raw\.toLowerCase\(\) \|\| 'other'\) \+ '\|' \+ cat;/.test(html) && /categoryRank\(a\.cat\) - categoryRank\(b\.cat\)/.test(html));
  // v1.67: brand colours in summary group headers
  check('brand colours in summary headers', /const BRAND_COLORS = \{/.test(html) && /class="bs-dot" style="background:' \+ color/.test(html));
  // v1.68: category icons in summary headers
  check('category icons in summary headers', /function categoryIcon\(cat\)/.test(html) && /class="bs-icon">' \+ categoryIcon\(b\.cat\)/.test(html));
  // v1.69: varient/color dropdowns with Other (type)
  check('varient/color dropdowns', /const VARIANT_OPTIONS = /.test(html) && /const COLOR_OPTIONS = /.test(html) && (html.match(/class="vc-select"/g) || []).length === 8 && /function setVcValue\(inputId, value\)/.test(html));
  // v1.70: brand-wise colours + Afia's exact varient list
  check('brand-wise colours + varient list', /const BRAND_COLOR_OPTIONS = \{/.test(html) && /'Plum Purple'/.test(html) && /const VARIANT_OPTIONS = \['2\/32','3\/64','4\/64','4\/128','6\/128','6\/256','8\/128','8\/256','12\/256','12\/512'\];/.test(html));
  // v1.70: low stock notice off (Afia, 2026-12-14)
  check('low stock notice off', /\/\/ maybeShowLowStockAlert\(\);/.test(html));
  // v1.73: POS IMEI scan for managers on mobile
  check('sale IMEI scan button + handler', !!document.getElementById('saleScanBtn') && /async function handleSaleScan\(code\)/.test(html) && /async function startImeiScan\(onCode\)/.test(html));
  // v1.74: Other payment renamed Installment with dropdown (all showrooms)
  check('installment payment option', !!document.querySelector('#payChips button[data-v="Installment"]') && !document.querySelector('#payChips button[data-v="Other"]') && [...document.querySelectorAll('#installmentSel option')].map(o => o.textContent).join('|') === 'Top Pay|Plam Pay|Sohoj Kisti|Hire Purchase|E-Rin|City Bank Plc|Brac Bank|Eastern Bank|Dutch Bangla Bank|Other' && /const INSTALLMENT_OPTIONS = /.test(html));
  // v1.75: sale Preview in Daily Sales Report
  check('sale preview modal + handler', !!document.getElementById('salePreviewModal') && /function openSalePreview\(key\)/.test(html) && /data-preview=/.test(html));
  check('card report builder exists in source', /function cardParts/.test(html) && /function loadCardReport/.test(html) && /function cardReportHtml/.test(html) && /function cardTransitFormHtml/.test(html));
  check('transit edit is Admin-only (form gated + save guard)', /isAdmin\(\) \? cardTransitFormHtml\(\)/.test(html) && /Only Admin can edit the card transit/.test(html));
  // v1.48: Card account dropdown (same pattern as Bank)
  check('Card has an account dropdown with the six POS accounts', !!document.getElementById('cardRow') && [...document.querySelectorAll('#cardAccountSel option')].map(o => o.textContent).join('|') === 'MTB Pos|City Bank Pos|Dutch Bangla Bank Pos|Ucbl Sheba Bs Cafe Pos|Brac Bank Pos|EBL Pos');
  check('Card account is saved with the sale', /const CARD_ACCOUNTS = \['MTB Pos', 'City Bank Pos', 'Dutch Bangla Bank Pos', 'Ucbl Sheba Bs Cafe Pos', 'Brac Bank Pos', 'EBL Pos'\]/.test(html) && /if\(v === 'Card'\) return 'Card \(' \+ \$id\('cardAccountSel'\)\.value \+ '\)'/.test(html));
  // v1.43: Add-products form order — IMEI (full width) first, then Brand,
  // Name, Variant, Color, Qty, Type, Price. v1.44: Type sits beside the
  // IMEI in the top row, so the IMEI line is shorter.
  const sellFields = [...document.querySelectorAll('#sellFormWrap .formgrid > *')];
  const sellFieldOrder = sellFields.map(el => el.id || el.querySelector('[id]')?.id).filter(Boolean);
  check('sell form order: IMEI + Type on top, then Brand, Name, Variant, Color, Qty, Price', sellFieldOrder.join(',') === 'sellImei,sellBrand,sellName,sellVariant,sellColor,sellQty,sellPurchasePrice,sellPrice' && !!sellFields[0].querySelector('#sellCategory') && /grid-column:1\/-1/.test(sellFields[0].getAttribute('style') || ''));
  document.body.classList.add('dark');
  check('dark mode toggles without JS errors', document.body.classList.contains('dark'));
  const bulkPanel = [...document.querySelectorAll('#products .panel')].find(p => /Bulk product entry/.test(p.textContent));
  check('bulk panel is open to managers (not adminOnly)', !!bulkPanel && !bulkPanel.classList.contains('adminOnly'));
  const js = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n');
  check('bulk save has no Admin-only guard', !/Only Admin can enter bulk entries/.test(js));
  check('import has no Admin-only guard', !/Only Admin can import products/.test(js));
  check('sell send maps items to product_id/quantity', /p_items: merged\.map\(c => \(\{\s*product_id: c\.productId, quantity: c\.qty/.test(js));
  check('receipt modal is in English', /Showroom delivery arrived/.test(html) && /Products have been sold for your branch/.test(js) && /Checked — Receive/.test(js));
  check('receipt modal shows Admin when sender branch is unknown', /fromLabel = from === '—' \? 'Admin' : from/.test(js));
  check('receive failure names the step', /Could not receive \(' \+ step \+ ' step\)/.test(js));
  check('receipts carry the received state (undoable)', /receivedAt: x\.received_at/.test(js) && /receivedDate: x\.received_at \? dateOf\(x\.received_at\) : ''/.test(js));
  check('manager modal excludes received receipts', /r\.to === br\.id && !r\.receivedAt/.test(js));
  check('received deliveries show an Undo button', /Undo delivery/.test(js) && /onclick="undoDelivery/.test(js));
  check('undo purchase lookup does not filter by supplier', !/\.eq\('supplier_name'/.test(js));
  check('receive records supplier as Admin when branch is unknown', /supplierName = fromName === '—' \? 'Admin' : fromName/.test(js));

  const tabs = ['dashboard', 'products', 'sales', 'dues', 'transfers', 'sellshowroom', 'reports'];
  for (const t of tabs) {
    const btn = document.querySelector(`[data-tab="${t}"]`);
    if (!btn) { check(`tab ${t} exists`, false); continue; }
    btn.click();
    const panel = document.getElementById(t);
    check(`tab ${t} switches`, btn.classList.contains('active') && panel && !panel.classList.contains('hidden'));
  }

  // Sales tab: split payment builds method rows
  document.querySelector('[data-tab="sales"]').click();
  const splitBtn = document.getElementById('splitToggle');
  if (splitBtn) {
    splitBtn.click();
    const rows = document.querySelectorAll('#splitBox .sp-row').length;
    check('split payment builds 7 method rows', rows === 7, `got ${rows}`);
    splitBtn.click();
  } else check('split toggle found', false);

  // Products tab: Download sample button present next to Import
  document.querySelector('[data-tab="products"]').click();
  check('Download sample button present', !!document.getElementById('downloadSampleBtn'));
  check('Import button still present', !!document.getElementById('importExcelBtn'));
  check('Bulk delete button removed', !document.getElementById('deleteAllProductsBtn'));
  // NOTE: the bulk-delete feature was removed in v1.25; test_bulkdelete.js retired with it.
  check('single product form has Varient + Color inputs', !!document.querySelector('#productForm [name=variant]') && !!document.querySelector('#productForm [name=color]'));
  check('edit product form has Varient + Color inputs', !!document.querySelector('#editForm [name=variant]') && !!document.querySelector('#editForm [name=color]'));
  check('bulk table header has Varient + Color', /Varient/.test(document.querySelector('.bulk-table thead')?.textContent || '') && /Color/.test(document.querySelector('.bulk-table thead')?.textContent || ''));
  // (the product table only renders after login + data load, which jsdom
  // cannot do — so check the header definition in the source instead)
  check('product list headers include Varient + Color', /'Varient','Color'/.test(html));

  // v1.31: the Report tab is the paper Daily Account Status sheet.
  // (No login in jsdom, so the sheet body cannot render — check the date
  // bar DOM and the sheet structure in the source instead.)
  check('report has a daily date bar', !!document.getElementById('repDate') && !!document.getElementById('repPrevDay') && !!document.getElementById('repNextDay') && !!document.getElementById('repToday'));
  check('report date defaults to today', /^\d{4}-\d{2}-\d{2}$/.test(document.getElementById('repDate')?.value || ''));
  check('daily sheet headings in source', /Daily Sale Status/.test(html) && /Daily Expend Status/.test(html) && /Cash Status/.test(html) && /Daily Stock Receiving Status/.test(html) && /Daily Stock Return Status/.test(html));
  check('memo number input on sale form', !!document.getElementById('saleMemo'));
  check('report print button present', !!document.getElementById('printBtn'));
  // v1.37: Report has two tabs — Daily Sales Report + Daily Sales Sheet
  check('report has two sub-tabs and two views', !!document.getElementById('repTabReport') && !!document.getElementById('repTabSheet') && !!document.getElementById('dailyReportWrap') && !!document.getElementById('dailySheetWrap'));
  check('report defaults to the Daily Sales Report tab', document.getElementById('printBtn')?.textContent === 'Print daily report' && document.getElementById('dailySheetWrap').classList.contains('hidden'));
  check('daily sales report builder exists in source', /function dailyReportHtml/.test(html) && /function setReportTab/.test(html));
  // v4.25: Daily Sales Report Remarks auto-shows Installment (provider)
  check('daily report installment remarks', /function installmentRemarks/.test(html) && /'Payment', 'Remarks'/.test(html) && /installmentRemarks\(\[g\.payment/.test(html));
  // v1.39: Stock + Purchase report tabs (for the selected branch)
  check('report has Stock tab with its view, Purchase tab removed', !!document.getElementById('repTabStock') && !document.getElementById('repTabPurchase') && !!document.getElementById('dailyStockWrap'));
  check('Stock tab is for everyone', !document.getElementById('repTabStock').classList.contains('managerOnly'));
  check('stock + purchase report builders exist in source', /function stockReportHtml/.test(html) && /function purchaseReportHtml/.test(html));
  // v1.40: Sales Report tab (Admin only — how many pcs each showroom sold)
  check('report has an Admin-only Sales tab with its view', !!document.getElementById('repTabSales') && document.getElementById('repTabSales').classList.contains('adminOnly') && !!document.getElementById('dailySalesWrap'));
  check('sales report builder exists in source', /function salesReportHtml/.test(html) && /function loadSalesReport/.test(html));
  // v1.41: Sales Report shows discount + expense per showroom
  check('sales report has Promo Discount Profit columns', /'Sales Quantity', 'Sales Value', 'Total Promo', 'Total Discount', 'Total Profit'/.test(html));
  // v1.32: printable delivery challan (the physical document for the showroom)
  check('challan builder + printer exist in source', /function deliveryChallanHtml/.test(html) && /window\.printDeliveryChallan/.test(html) && /function printChallanHtml/.test(html));
  check('deliveries panel has a Challan button per delivery', /printDeliveryChallan\('\$\{esc\(did\)\}'\)/.test(html));
  check('success print button prints the challan, not the retail invoice', /sellPrintBtn/.test(html) && /printChallanHtml\(deliveryChallanHtml\(\{ \.\.\.lastSellChallan, copy \}\)\)/.test(html));
  // v1.33: demo Teal design ported into the challan
  check('challan has the demo Teal design (header pill, From/To, tickbox, words, 3 signatures, barcode)', /DELIVERY CHALLAN/.test(html) && /ch-pill/.test(html) && /ch-route/.test(html) && /ch-tick/.test(html) && /Amount in words/.test(html) && /Checked By/.test(html) && /ch-barcode/.test(html));
  check('challan amount-in-words + date + barcode helpers exist', /function amountInWords/.test(html) && /function challanDateStr/.test(html) && /function challanBarcodeHtml/.test(html));
  check('success view has the Office/Showroom copy select', !!document.getElementById('sellCopySel'));

  // v1.30: warehouse-only source for Sell to Showroom; Infinix hidden
  check('warehouse name is Sheba Warehouse', /WAREHOUSE_NAME = 'Sheba Warehouse'/.test(html));
  check('Infinix branch hidden from branch lists', /HIDDEN_BRANCHES = \['Infinix Brand Shop Ctg'\]/.test(html));
  check('branch options use listableBranches (Admin)', /let allowed = listableBranches\(\)\.map\(b => b\.name\);/.test(html));
  check('transfer To uses listableBranches', /to\.innerHTML = listableBranches\(\)\.filter/.test(html));
  check('POS showroom select uses listableBranches', /shEl\.innerHTML = '<option value="">— Walk-in customer —<\/option>' \+ listableBranches\(\)\.filter/.test(html));
  check('sell cards exclude Infinix + warehouse', /const list = listableBranches\(\)\.filter\(b => \(!cur \|\| b\.id !== cur\.id\) && b\.name !== WAREHOUSE_NAME\);/.test(html));
  check('tab switch runs the sell branch lock', /syncSellBranchLock\(btn\.dataset\.tab\);/.test(html));

  check('voice notice menu + badge + section exist', !!document.querySelector('[data-tab="voice"]') && !!document.getElementById('voiceNavBadge') && !!document.getElementById('voice') && !!document.getElementById('vnOut'));
  check('voice notice tab switches section', (() => { document.querySelector('[data-tab="voice"]').click(); return !document.getElementById('voice').classList.contains('hidden'); })());
  check('voice notice uses cafe table + bucket + 3min cap', /cafe_voice_notices/.test(html) && /cafe-voice-notices/.test(html) && /MAX_SEC=180/.test(html));
  check('voice badge auto-refresh 60s + block check', /setInterval\(\(\)=>\{if\(currentUser&&!isAdmin\(\)\)\{refreshVoiceBadge\(\);checkVoiceBlock\(\)\}\},60000\)/.test(html));
  check('blocking voice modal exists, hidden, OK disabled', !!document.getElementById('vnBlockModal') && document.getElementById('vnBlockModal').classList.contains('hidden') && document.getElementById('vnBlockOk').disabled && /OK — I Have Listened/.test(document.getElementById('vnBlockOk').textContent) && !!document.getElementById('vnBlockPlay') && !!document.getElementById('vnBlockAudio') && !document.getElementById('vnBlockAudio').hasAttribute('controls'));
  check('voice block: manager-only, login + full-play + OK marks read', /async function checkVoiceBlock\(\)\{\s*if\(!currentUser\|\|isAdmin\(\)/.test(html) && /checkVoiceBlock\(\);/.test(html) && /a\.addEventListener\('ended',vnBlockFinish\)/.test(html) && /if\(!_vnBlockDone\)return;[\s\S]{0,120}await vnMarkRead\(n\.id\)/.test(html) && /seeking/.test(html) && /ratechange/.test(html));
  check('voice list marks read on ended, not on play', !/addEventListener\('play',\(\)=>\{\s*if\(btn\)btn\.textContent='⏸';\s*if\(!admin\)\{vnMarkRead/.test(html));

  check('stock report brand chips with logos + counts', /sr-chips no-print/.test(html) && /sr-logo lg-/.test(html) && /\.lg-nokia\{/.test(html) && /\.lg-oppo\{/.test(html) && /\.lg-samsung\{/.test(html) && /\.lg-vivo\{/.test(html) && /\.lg-zte\{/.test(html) && /brandCounts/.test(html));
  check('stock chip tap filters, All resets, branch change resets', /window\.setStockBrand = key => \{ stockBrandFilter = key \|\| ''; renderReport\(\); \}/.test(html) && /stockBrandFilter \? allItems\.filter/.test(html) && /cart = \[\]; stockBrandFilter = ''; loadProductsOnline/.test(html));
  check('brand logo helper + Daily Sales Sheet Brand Name logos', /function brandLogoHtml\(brand\)/.test(html) && (html.match(/brandLogoHtml\(r\.brand\)/g) || []).length === 2 && /brandLogoHtml\(e\.brand\)/.test(html));
  check('SPC multi-brand all chips, single-brand showroom own chip only', /smartphone cafe\/i\.test\(branch\(\)\) \? '' : \(ORDER\.find/.test(html) && /chipEntries = \[\.\.\.brandCounts\.entries\(\)\]\.filter/.test(html));
  check('stock chips: mobile by brand, accessories separate qty', /allItems\.filter\(isMobile\)\.forEach/.test(html) && /const accessoriesQty = allItems\.filter\(p => !isMobile\(p\)\)/.test(html) && /sr-chip acc/.test(html) && /data-brand="__accessories"/.test(html) && /stockBrandFilter === '__accessories' \? !isMobile\(p\) : isMobile\(p\) && brandKey\(p\) === stockBrandFilter/.test(html));
  check('challan unit price is purchase price, all showrooms (reprint + fresh)', /price: r\.unitPrice > 0 \? r\.unitPrice/.test(html) && !/price: r\.salePrice/.test(html) && /price: l\.purchasePrice/.test(html));
  check('sell preview amount/total/due on purchase price', /const total = r2\(sellLines\.reduce\(\(a, l\) => a \+ l\.purchasePrice \* l\.qty, 0\)\);/.test(html) && /money\(r2\(l\.purchasePrice \* l\.qty\)\)/.test(html));
  check('stock chips only brands in stock, zero-qty excluded', /const allItems = currentProducts\(\)\.filter\(p => Number\(p\.qty \|\| 0\) > 0\)/.test(html));


  check('undo 2-step: modal step2 + type-UNDO input exist, hidden', !!document.getElementById('undoStep2') && document.getElementById('undoStep2').classList.contains('hidden') && !!document.getElementById('undoTypeInput'));
  check('undo 2-step: transfer request + approved transfer + delivery use it, settlement unchanged', (html.match(/askUndoTwoStep\(/g) || []).length === 4 && (html.match(/askUndoConfirm\(/g) || []).length === 3);
  check('undo 2-step: cancel at step 1 resolves false', await (async () => { const p = window.eval("askUndoTwoStep('test')"); document.getElementById('undoConfirmNo').click(); return (await p) === false && document.getElementById('undoConfirmModal').classList.contains('hidden'); })());
  check('undo 2-step: step 2 needs typed UNDO, cancel resolves false', await (async () => { const p = window.eval("askUndoTwoStep('test')"); document.getElementById('undoConfirmYes').click(); const shown = !document.getElementById('undoStep2').classList.contains('hidden'); const dis = document.getElementById('undoConfirmYes').disabled; const inp = document.getElementById('undoTypeInput'); inp.value = 'no'; inp.dispatchEvent(new window.Event('input')); const stillDis = document.getElementById('undoConfirmYes').disabled; document.getElementById('undoConfirmNo').click(); return shown && dis && stillDis && (await p) === false; })());
  check('undo 2-step: typing UNDO enables and resolves true', await (async () => { const p = window.eval("askUndoTwoStep('test')"); document.getElementById('undoConfirmYes').click(); const inp = document.getElementById('undoTypeInput'); inp.value = 'UNDO'; inp.dispatchEvent(new window.Event('input')); const en = !document.getElementById('undoConfirmYes').disabled; document.getElementById('undoConfirmYes').click(); return en && (await p) === true; })());


  check('undo PIN: Admin panel + PIN gate on transfer/delivery only', !!document.getElementById('undoPinNew') && !!document.getElementById('undoPinCurrent') && (html.match(/askUndoTwoStep\([\s\S]*?, true\)/g) || []).length === 2 && /cafe_undo_pin/.test(html));
  check('undo PIN: wrong PIN no undo, correct PIN proceeds', await (async () => {
    const hash = await window.eval("undoPinHash('1234')");
    window.__pinHash = hash;
    window.eval("sb = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { pin_hash: window.__pinHash }, error: null }) }) }), upsert: async () => ({ error: null }) }) }");
    const p = window.eval("askUndoTwoStep('test', true)");
    document.getElementById('undoConfirmYes').click();
    await new Promise(r => setTimeout(r, 100));
    const inp = document.getElementById('undoTypeInput');
    const isPin = inp.type === 'password' && /PIN/.test(document.getElementById('undoStep2Label').textContent);
    inp.value = '9999'; inp.dispatchEvent(new window.Event('input'));
    document.getElementById('undoConfirmYes').click();
    await new Promise(r => setTimeout(r, 100));
    const blocked = !document.getElementById('undoConfirmModal').classList.contains('hidden') && !document.getElementById('undoPinError').classList.contains('hidden');
    inp.value = '1234'; inp.dispatchEvent(new window.Event('input'));
    document.getElementById('undoConfirmYes').click();
    return isPin && blocked && (await p) === true;
  })());

  check('edit sale promo fields like new sale, no Promo discount type', !!document.getElementById('esPromoAmount') && !!document.getElementById('esPromoCompany') && ![...document.getElementById('esDiscountType').options].some(o => o.text === 'Promo'));
  check('edit sale moves legacy promo discount to promo, discount 0, payable 23999 after promo', (() => {
    window.eval("state.sales = [{ id:'legacy1', customer:'Afroza Sharmin', phone:'01777555809', date:'2026-12-19', name:'Galaxy A08', variant:'4/64GB', brand:'Samsung', imei:'', qty:1, unitPrice:27899, discount:3900, discountType:'Promo', promoAmount:0, promoCompany:'', payment:'Card (MTB Pos) \u09f323,999', total:23999, voided:false }]");
    window.editSale('legacy1');
    const ok = document.getElementById('esDiscount').value === '0' && document.getElementById('esPromoAmount').value === '3900' && document.getElementById('esPromoCompany').value === 'Samsung' && /23,999/.test(document.getElementById('esTotal').value) && !document.getElementById('editSaleModal').classList.contains('hidden');
    document.getElementById('editSaleModal').classList.add('hidden');
    return ok;
  })());
  check('edit sale save writes promo once + clears discount type', /promo_amount: promo, promo_company: promo > 0 \? promoCompany : null/.test(html) && /const dt = discount > 0 \? 'Reference \(' \+ get\('esReferenceName'\) \+ '\)' : null/.test(html));
  check('edit sale save: discount 0, promo 3900 Samsung, paid 23999 after promo', await (async () => {
    window.__updates = [];
    window.eval("sb = { from: () => ({ update: (u) => ({ eq: async () => { window.__updates.push(u); return { error: null }; } }) }) }; loadProductsOnline = async () => {}; alert = () => {};");
    window.editSale('legacy1');
    document.getElementById('esSaveBtn').click();
    await new Promise(r => setTimeout(r, 100));
    const u = window.__updates[0] || {};
    return u.discount === 0 && u.promo_amount === 3900 && u.promo_company === 'Samsung' && u.paid_amount === 23999 && window.__updates[1] && window.__updates[1].discount_type === null;
  })());
  check('edit sale separate payment fields: Cash 17999 prefilled, move to Bkash, save writes Bkash split', await (async () => {
    window.__updates = []; window.__alerts = [];
    window.eval("sb = { from: () => ({ update: (u) => ({ eq: async () => { window.__updates.push(u); return { error: null }; } }) }) }; loadProductsOnline = async () => {}; alert = m => window.__alerts.push(m);");
    window.eval("state.sales = [{ id:'vivo1', customer:'Mahul Alam', phone:'01870565957', date:'2026-12-22', name:'vivo Y05e', variant:'4/64GB', brand:'Vivo', imei:'867010088117396', qty:1, unitPrice:17999, discount:0, discountType:'', promoAmount:0, promoCompany:'', payment:'Cash \u09f317999', total:17999, voided:false }]");
    window.editSale('vivo1');
    const rows = [...document.querySelectorAll('#esPayBox .sp-row')];
    const byM = m => rows.find(r => r.dataset.m === m);
    const prefill = rows.length === 7 && byM('Cash').querySelector('input').value === '17999' && !document.getElementById('esPayment');
    // short amount must block save
    byM('Cash').querySelector('input').value = '10000';
    byM('Cash').querySelector('input').dispatchEvent(new window.Event('input'));
    document.getElementById('esSaveBtn').click();
    await new Promise(r => setTimeout(r, 50));
    const blocked = window.__updates.length === 0 && /short by/.test(window.__alerts.join(' '));
    // move full amount Cash -> Bkash (to One Bank)
    byM('Cash').querySelector('input').value = '';
    byM('Bkash').querySelector('input').value = '17999';
    byM('Bkash').querySelector('select').value = 'to One Bank';
    byM('Bkash').querySelector('input').dispatchEvent(new window.Event('input'));
    const infoOk = /fully paid/.test(document.getElementById('esPayInfo').textContent);
    document.getElementById('esSaveBtn').click();
    await new Promise(r => setTimeout(r, 100));
    const u = window.__updates[0] || {};
    return prefill && blocked && infoOk && u.payment_method === 'Bkash (to One Bank) \u09f317999' && u.paid_amount === 17999;
  })());
  check('promo deducted: cart total + RPC discount includes promo + no promo expense option', /total: r2\(gross - disc - promo \+ emi\)/.test(html) && /discount: r2\(c\.discount \+ \(c\.promo \|\| 0\)\)/.test(html) && !/<option>Promo<\/option>/.test(html));
  check('daily sales sheet has no promo expense row', !/Promo \(company will pay back\)/.test(html));
  // v3.82: Honor X5c Plus in model list (Honor showroom filter + SPC all)
  check('model list has Honor X5c Plus once', (html.match(/<option>Honor X5c Plus<\/option>/g) || []).length === 1);
  // v3.85: Promo in Daily Expend column; sale side MRP, Net = collected
  check('daily sheet MRP total 27899, Promo 3900 in expend, Net 24000 closing 0', (() => {
  check('daily sheet memo/qty center, amount right', /Memo No\.<\/th><th class="ctr">Sell/.test(html) && /class="ctr">\$\{esc\(memo\)\}/.test(html) && /class="ctr">\$\{s\.qty\}/.test(html) && /class="num">\$\{money\(mrpAmt\)\}/.test(html) && /\.sheet-sec td\.ctr,\.sheet-sec th\.ctr\{text-align:center/.test(html));
    window.eval(`
      document.getElementById('branch').innerHTML = '<option>Sheba Bs Cafe Samsung</option>';
      branchRows = [{ id: 'br-sam', name: 'Sheba Bs Cafe Samsung' }];
      document.getElementById('repDate').value = '2026-12-19';
      dailyKey = 'br-sam|2026-12-19'; dailyDirty = false; dailyMemo = { inv1: '5643' };
      state.sales = [{ id:'s1', branch:'Sheba Bs Cafe Samsung', name:'Galaxy A08', variant:'4/64GB', brand:'Samsung', qty:1, unitPrice:27899, discount:0, discountType:'', promoAmount:3900, promoCompany:'Samsung', total:23999, profit:0, date:'2026-12-19', createdAt:'2026-12-19T12:00:00+06:00', voided:false, invoiceId:'inv1' }];
      state.expenses = [{ id:'e1', particular:'Nasta', amount:85 }, { id:'e2', particular:'Promo (company will pay back)', amount:3900 }];
      state.dailyCash = { opening_balance: 86, office_deposit: 24000 };
      state.receipts = []; state.transfers = [];
      renderReport();
    `);
    const t = document.getElementById('reportSummary').textContent.replace(/\s+/g, ' ');
    const iSale = t.indexOf('Daily Sale Status'), iExp = t.indexOf('Daily Expend Status');
    const iPromo = t.indexOf('Promo (Samsung)');
    return iSale > -1 && iExp > iSale && iPromo > iExp && !t.includes('company will pay back') && !t.includes('\u2212 \u09f33,900') &&
      /Total Sale's Tk\s*1\s*\u09f327,899/.test(t) && /Nasta\s*\u09f385/.test(t) && /Promo \(Samsung\)\s*\u09f33,900/.test(t) &&
      /Total Expend Tk\s*\u09f33,985/.test(t) && /Total Sell's Amount:\s*\u09f327,899/.test(t) &&
      /Net Amount:\s*\u09f324,000/.test(t) && /Closing Cash:\s*\u09f30/.test(t);
  })(), document.getElementById('reportSummary').textContent.replace(/\s+/g, ' ').slice(0, 600));

  // v3.91: Discount in Daily Expend column like Promo; sale side MRP
  check('daily sheet vivo Y05 MRP 19499, Discount 499 in expend, Vivo totals net 94724 closing 724', (() => {
    window.eval(`
      document.getElementById('branch').innerHTML = '<option>Sheba Bs Cafe Vivo</option>';
      branchRows = [{ id: 'br-vivo', name: 'Sheba Bs Cafe Vivo' }];
      document.getElementById('repDate').value = '2026-12-19';
      dailyKey = 'br-vivo|2026-12-19'; dailyDirty = false; dailyMemo = { invA: '5243', invB: '5245', invC: '5244' };
      state.sales = [
        { id:'v1', branch:'Sheba Bs Cafe Vivo', name:'vivo Y500', variant:'6/128', brand:'Vivo', qty:1, unitPrice:39999, discount:0, discountType:'', promoAmount:0, promoCompany:'', total:39999, profit:0, date:'2026-12-19', createdAt:'2026-12-19T10:00:00+06:00', voided:false, invoiceId:'invA' },
        { id:'v2', branch:'Sheba Bs Cafe Vivo', name:'vivo Y05', variant:'4/64GB', brand:'Vivo', qty:1, unitPrice:19499, discount:499, discountType:'Reference (Rahim)', promoAmount:0, promoCompany:'', total:19000, profit:0, date:'2026-12-19', createdAt:'2026-12-19T11:00:00+06:00', voided:false, invoiceId:'invB' },
        { id:'v3', branch:'Sheba Bs Cafe Vivo', name:'vivo Y32', variant:'6/128', brand:'Vivo', qty:1, unitPrice:34999, discount:0, discountType:'', promoAmount:0, promoCompany:'', total:34999, profit:0, date:'2026-12-19', createdAt:'2026-12-19T12:00:00+06:00', voided:false, invoiceId:'invC' }
      ];
      state.expenses = [{ id:'e1', particular:'Nasta', amount:160 }, { id:'e2', particular:'Transport / Rickshaw', amount:80 }, { id:'e3', particular:'Discount', amount:499 }];
      state.dailyCash = { opening_balance: 966, office_deposit: 94000 };
      state.receipts = []; state.transfers = [];
      renderReport();
    `);
    const t = document.getElementById('reportSummary').textContent.replace(/\s+/g, ' ');
    const iExp = t.indexOf('Daily Expend Status');
    const iDisc = t.indexOf('Discount (Rahim)');
    const legacy = window.eval("dailySheetTotals([{ total:23999, discount:3900, discountType:'Promo', promoAmount:0, promoCompany:'', brand:'Samsung' }], [])");
    return /vivo Y05 4\/64GB\s*5245\s*1\s*\u09f319,499/.test(t) && iDisc > iExp &&
      /Total Sale's Tk\s*3\s*\u09f394,497/.test(t) && /Discount \(Rahim\)\s*\u09f3499/.test(t) &&
      (t.match(/Discount/g) || []).length === 1 &&
      /Total Expend Tk\s*\u09f3739/.test(t) && /Total Sell's Amount:\s*\u09f394,497/.test(t) &&
      /Net Amount:\s*\u09f394,724/.test(t) && /Closing Cash:\s*\u09f3724/.test(t) &&
      document.querySelectorAll('#reportSummary .sheet-sec .danger').length === 2 &&
      legacy.salesTotal === 27899 && legacy.promoTotal === 3900 && legacy.discountTotal === 0 && legacy.expTotal === 3900;
  })(), document.getElementById('reportSummary').textContent.replace(/\s+/g, ' ').slice(0, 600));

  // v3.92: manager Purchase History own showroom, from/product/qty, no price
  check('manager purchase history own showroom no purchase price', await (async () => {
    let call = 0;
    window.eval(`
      currentUser = { role:'manager', branchId:'br-vivo' };
      branchRows = [{id:'br-vivo',name:'Sheba Bs Cafe Vivo'},{id:'br-wh',name:'Sheba Warehouse'},{id:'br-sam',name:'Sheba Bs Cafe Samsung'}];
      document.getElementById('phModelInput').value = '';
      window.__phCall = 0;
      fetchAll = async () => { window.__phCall++;
        return window.__phCall === 1
          ? [{ from_branch_id:'br-wh', to_branch_id:'br-vivo', product_name:'vivo Y05', variant:'4/64GB', imei:'111', quantity:2, created_at:'2026-12-19T10:00:00+06:00', received_at:'2026-12-19T11:00:00+06:00' }]
          : [{ from_branch_id:'br-sam', to_branch_id:'br-vivo', product_name:'Samsung Charger', imei:'', quantity:3, created_at:'2026-12-18T10:00:00+06:00' }];
      };
    `);
    await window.eval('loadPurchaseReport()');
    const t = document.getElementById('phResult').textContent.replace(/\s+/g, ' ');
    const card = document.querySelector('[data-rep="purchasehistory"]');
    return /Purchase History/.test(card.textContent) && /Sheba Warehouse/.test(t) && /vivo Y05 4\/64GB/.test(t) &&
      /Sheba Bs Cafe Samsung/.test(t) && /Samsung Charger/.test(t) && /Total received: 5 pcs/.test(t) &&
      !/Purchase Price|unit_cost|\u09f3/.test(t) && /'purchasehistory'/.test(html) && html.includes("'expense','purchasehistory'");
  })(), document.getElementById('phResult').textContent.replace(/\s+/g, ' ').slice(0, 400));

  // v3.85: yesterday closing auto becomes today opening, even across a day with no saved cash
  check('prev closing chain across unsaved day + auto opening', (() => {
    const pc = window.eval(`computePrevClosing('2026-12-20',
      [{ cash_date:'2026-12-18', opening_balance:100, office_deposit:0 }],
      [{ expense_date:'2026-12-18', particular:'Nasta', amount:85 }, { expense_date:'2026-12-19', particular:'Transport', amount:100 }],
      [{ date:'2026-12-18', total:23999, promoAmount:3900, promoCompany:'Samsung', discount:0, discountType:'' },
       { date:'2026-12-19', total:5000, promoAmount:0, discount:0, discountType:'' }])`);
    window.eval(`
      document.getElementById('branch').innerHTML = '<option>Sheba Bs Cafe Samsung</option>';
      branchRows = [{ id: 'br-sam', name: 'Sheba Bs Cafe Samsung' }];
      document.getElementById('repDate').value = '2026-12-20';
      dailyKey = 'br-sam|2026-12-20'; dailyDirty = false; dailyMemo = {};
      state.sales = []; state.expenses = []; state.dailyCash = null; state.prevClosing = 28914;
      state.receipts = []; state.transfers = [];
      renderReport();
    `);
    const t = document.getElementById('reportSummary').textContent.replace(/\s+/g, ' ');
    return pc === 28914 && document.getElementById('cashOpening').value === '28914' &&
      t.includes("yesterday's closing, auto") && /Opening Balance:\s*\u09f328,914/.test(t);
  })());


  // v3.86: Accessories in Sell bulk + Variant/Colour Other free text
  check('sell bulk Accessories type + variant/colour Other add to list', (() => {
    window.eval(`currentUser = { role:'admin' }; branchRows = [{id:'br-spc',name:'Sheba Smartphone Cafe'}]; sellToId = 'br-spc'; sellLines = []; alert = () => {}; renderSellBulk(1);`);
    const row = document.querySelector('.sell-bulk-row');
    const nameSel = row.querySelector('.sb-name');
    if(![...nameSel.options].some(o => o.value === 'Accessories')) nameSel.add(new window.Option('Accessories','Accessories'));
    nameSel.value = 'Accessories'; nameSel.dispatchEvent(new window.Event('change'));
    const accShown = row.querySelector('.sb-acc-type').style.display === 'block';
    row.querySelector('.sb-acc-type').value = 'Samsung 25W Charger';
    const varSel = row.querySelector('.sb-variant');
    varSel.value = 'Other'; varSel.dispatchEvent(new window.Event('change'));
    const varShown = row.querySelector('.sb-variant-other').style.display === 'block';
    row.querySelector('.sb-variant-other').value = 'Charger';
    const colSel = row.querySelector('.sb-color');
    colSel.value = 'Other'; colSel.dispatchEvent(new window.Event('change'));
    const colShown = row.querySelector('.sb-color-other').style.display === 'block';
    row.querySelector('.sb-color-other').value = 'Matte Black';
    row.querySelector('.sb-purchase').value = '500';
    row.querySelector('.sb-sale').value = '800';
    row.querySelector('.sb-qty').value = '3';
    window.addAllSellBulk();
    const lines = window.eval('sellLines');
    return accShown && varShown && colShown && lines.length === 1 && lines[0].name === 'Samsung 25W Charger' &&
      lines[0].category === 'Accessory' && lines[0].variant === 'Charger' && lines[0].color === 'Matte Black' && lines[0].qty === 3;
  })());
  check('accessories option in model list + product-add guard English', /<option>Accessories<\/option>/.test(html) && /What accessory\? Type its name/.test(html) && /filtered\.includes\('Accessories'\)/.test(html));
  check('accessories dropdown options + Other type, variant Other type dropdown', (() => {
    window.eval(`renderSellBulk(1);`);
    const row = document.querySelector('.sell-bulk-row');
    const accOpts = [...row.querySelector('.sb-acc-type').options].map(o => o.text);
    const typeOpts = [...row.querySelector('.sb-variant-other').options].map(o => o.text);
    const nameSel = row.querySelector('.sb-name');
    if(![...nameSel.options].some(o => o.value === 'Accessories')) nameSel.add(new window.Option('Accessories','Accessories'));
    nameSel.value = 'Accessories'; nameSel.dispatchEvent(new window.Event('change'));
    const accSel = row.querySelector('.sb-acc-type');
    accSel.value = '__other'; accSel.dispatchEvent(new window.Event('change'));
    const accTypeShown = row.querySelector('.sb-acc-other').style.display === 'block';
    row.querySelector('.sb-acc-other').value = 'Custom Gadget';
    const varSel = row.querySelector('.sb-variant');
    varSel.value = 'Other'; varSel.dispatchEvent(new window.Event('change'));
    const typeSel = row.querySelector('.sb-variant-other');
    typeSel.value = '__other'; typeSel.dispatchEvent(new window.Event('change'));
    const varTypeShown = row.querySelector('.sb-variant-type').style.display === 'block';
    row.querySelector('.sb-variant-type').value = '45W';
    row.querySelector('.sb-purchase').value = '500'; row.querySelector('.sb-sale').value = '800'; row.querySelector('.sb-qty').value = '2';
    window.eval('sellLines = []; alert = () => {};');
    window.addAllSellBulk();
    const lines = window.eval('sellLines');
    return ['Samsung 25W Charger','Samsung 45W Charger','iPhone 17 Pro 35W Charger','Other (type)'].every(o => accOpts.includes(o))
      && ['Charger','Data Cable','Smart Watch','Neckband','TWS','Other (type)'].every(o => typeOpts.includes(o))
      && accTypeShown && varTypeShown && lines.length === 1 && lines[0].name === 'Custom Gadget' && lines[0].variant === '45W' && lines[0].category === 'Accessory';
  })());
  check('Bulk IMEI box removed, manual bulk entry remains', !document.getElementById('bulkImeiText') && typeof window.addBulkImeis !== 'function' && !!document.getElementById('sellBulkBox') && typeof window.addSellBulkRow === 'function' && typeof window.addAllSellBulk === 'function');

  check('card opening chain advances day by day regardless of settlement row', /Opening chain advances DAY BY DAY/.test(html) && /while\(cursor < date\)/.test(html));

  check('card charge alias: Bkash One Bank 4299 at 0.3% = 12.90, Nagad to-less too', (() => {
    const charge = window.eval("serverChargeRates = {'Bkash to One Bank': 0.3, 'Nagad to One Bank': 0.3}; autoChargeFor([{name:'Bkash One Bank', amount:4299}])");
    const nagad = window.eval("autoChargeFor([{name:'Nagad One Bank', amount:4299}])");
    return charge === 12.9 && nagad === 12.9 && Math.round((4299 - charge) * 100) / 100 === 4286.1;
  })());

  check('All Showroom Sales Amount MRP, Promo/Discount separate columns and totals', (() => {
    const htmlOut = window.eval(`branchRows = [{id:'sam',name:'Sheba Bs Cafe Samsung'},{id:'viv',name:'Sheba Bs Cafe Vivo'}];
      allShowroomRows = [
        {branch_id:'sam',product_name:'Galaxy A08',quantity:1,unit_price:27899,discount:3900,discount_type:'Promo',promo_amount:0},
        {branch_id:'viv',product_name:'vivo Y05',quantity:1,unit_price:19499,discount:499,discount_type:'Reference (MD)',promo_amount:0},
        {branch_id:'viv',product_name:'vivo Y32',quantity:1,unit_price:34999,discount:0,discount_type:'',promo_amount:1000,promo_company:'vivo'}
      ]; allShowroomHtml()`);
    return /<th>Promo<\/th><th>Discount<\/th>/.test(htmlOut)
      && !/Promo\/Discount/.test(htmlOut)
      && /Galaxy A08<\/td><td>1<\/td><td>27899<\/td><td>3900<\/td><td><\/td>/.test(htmlOut)
      && /vivo Y05<\/td><td>1<\/td><td>19499<\/td><td><\/td><td>499<\/td>/.test(htmlOut)
      && /<td>4900<\/td><td>499<\/td>/.test(htmlOut);
  })());

  check('Expense Report range rows: Expense/Promo/Discount separate, no double manual', (() => {
    const rows = window.eval(`branchRows = [{id:'sam',name:'Sheba Bs Cafe Samsung'},{id:'viv',name:'Sheba Bs Cafe Vivo'}];
      expenseReportRows(
        [{branch_id:'sam',particular:'Nasta',amount:85,expense_date:'2026-12-19'},
         {branch_id:'sam',particular:'Promo (Samsung)',amount:3900,expense_date:'2026-12-19'},
         {branch_id:'viv',particular:'Transport',amount:80,expense_date:'2026-12-19'},
         {branch_id:'viv',particular:'Discount',amount:499,expense_date:'2026-12-19'},
         {branch_id:'viv',particular:'Nasta',amount:160,expense_date:'2026-12-01'}],
        [{branch_id:'sam',discount:3900,discount_type:'Promo',promo_amount:0,created_at:'2026-12-19T12:00:00+06:00'},
         {branch_id:'viv',discount:499,discount_type:'Reference (MD)',promo_amount:0,created_at:'2026-12-19T12:00:00+06:00'}])`);
    const sam = rows.find(r => r.branchId === 'sam');
    const viv19 = rows.find(r => r.branchId === 'viv' && r.date === '2026-12-19');
    const viv01 = rows.find(r => r.branchId === 'viv' && r.date === '2026-12-01');
    return rows.length === 3 && sam.expense === 85 && sam.promo === 3900 && sam.discount === 0
      && viv19.expense === 80 && viv19.promo === 0 && viv19.discount === 499
      && viv01.expense === 160
      && /gte\('expense_date', fromDate\)\.lte\('expense_date', toDate\)/.test(html)
      && /'Date', 'Showroom', 'Expense', 'Promo', 'Discount'/.test(html);
  })());

  check('Expense Report Warehouse selected = all showrooms compiled, specific = that only, manager own', /Warehouse selected = all showrooms compiled/.test(html) && /allShowrooms = isAdmin\(\) && branch\(\) === 'Sheba Warehouse'/.test(html) && /branchName\(r\.branch_id\) === branch\(\)/.test(html) && /branchName\(r\.branch_id\) !== 'Sheba Warehouse'/.test(html) && /r\.branch_id === currentUser\.branchId/.test(html) && /All Showrooms/.test(html));

  // v3.98: Price Update bulk, Admin only, model+variant all showrooms
  check('Price Update bulk purchase+sale all showrooms, confirm + changed count', await (async () => {
    window.eval(`
      currentUser = { role:'admin' };
      window.__puUpdates = []; window.__puConfirm = '';
      confirm = msg => { window.__puConfirm = msg; return true; };
      alert = msg => { window.__puAlert = msg; };
      loadProductsOnline = async () => {};
      fetchAll = async () => ([
        { id:'p1', name:'Oppo A6x', brand:'Oppo', variant:'4/64', purchase_price:17000, selling_price:18999, quantity:2 },
        { id:'p2', name:'Oppo A6x', brand:'Oppo', variant:'4/64', purchase_price:17000, selling_price:18999, quantity:3 },
        { id:'p3', name:'Oppo A6', brand:'Oppo', variant:'8/128', purchase_price:29000, selling_price:31999, quantity:1 },
        { id:'p4', name:'vivo Y05', brand:'Vivo', variant:'4/64', purchase_price:18000, selling_price:19499, quantity:4 }
      ]);
      sb = { from: () => ({ update: patch => ({ in: async (col, ids) => { window.__puUpdates.push({ patch, ids }); return { error: null }; } }) }) };
    `);
    await window.eval('openPriceUpdate()');
    const box = document.getElementById('priceUpdateBox');
    const grouped = window._puGroups.length === 3 && /Oppo A6x 4\/64/.test(box.textContent) && /Stock 5 pcs/.test(box.textContent);
    window.eval(`puEdit(1, 'cost', '18500'); puEdit(1, 'price', '19999'); puEdit(0, 'cost', '30500'); puEdit(0, 'price', '32999');`);
    const changedShown = /2 model\(s\) changed/.test(document.getElementById('puChangedCount').textContent);
    await window.eval('savePriceUpdate()');
    const u = window.__puUpdates;
    const btn = [...document.querySelectorAll('button')].find(b => /Price Update/.test(b.textContent));
    return grouped && changedShown && u.length === 2
      && u[0].patch.purchase_price === 30500 && u[0].patch.selling_price === 32999 && u[0].ids.length === 1
      && u[1].patch.purchase_price === 18500 && u[1].patch.selling_price === 19999 && u[1].ids.length === 2
      && /Update price for 2 model/.test(window.__puConfirm)
      && /Price updated: 2 model\(s\), 3 row\(s\)/.test(window.__puAlert)
      && btn && btn.classList.contains('adminOnly')
      && /Only Admin can update prices/.test(html);
  })(), document.getElementById('priceUpdateBox').textContent.replace(/\s+/g, ' ').slice(0, 400));

  // v3.99: variant spellings (8/128 = 8/128GB = 8GB/128GB) merge into one Price Update row
  check('Price Update variant spellings merge, save updates all spellings, no rename', await (async () => {
    window.eval(`
      currentUser = { role:'admin' };
      window.__puUpdates = []; window.__puConfirm = '';
      confirm = msg => { window.__puConfirm = msg; return true; };
      alert = msg => { window.__puAlert = msg; };
      loadProductsOnline = async () => {};
      fetchAll = async () => ([
        { id:'a1', name:'Oppo A6', brand:'Oppo', variant:'8/128', purchase_price:29000, selling_price:31999, quantity:2 },
        { id:'a2', name:'Oppo A6', brand:'Oppo', variant:'8/128GB', purchase_price:29000, selling_price:31999, quantity:3 },
        { id:'a3', name:'Oppo A6', brand:'Oppo', variant:'8GB/128GB', purchase_price:29500, selling_price:31999, quantity:1 },
        { id:'a4', name:'Oppo A6', brand:'Oppo', variant:'8/256GB', purchase_price:34000, selling_price:36999, quantity:1 },
        { id:'h1', name:'Honor X5c Plus', brand:'Honor', variant:'4/128', purchase_price:15000, selling_price:16999, quantity:1 },
        { id:'h2', name:'Honor X5c Plus', brand:'Honor', variant:'4/128GB', purchase_price:15000, selling_price:16999, quantity:2 }
      ]);
      sb = { from: () => ({ update: patch => ({ in: async (col, ids) => { window.__puUpdates.push({ patch, ids }); return { error: null }; } }) }) };
    `);
    await window.eval('openPriceUpdate()');
    const box = document.getElementById('priceUpdateBox');
    const a6 = window._puGroups.find(g => g.name === 'Oppo A6' && g.variant === '8/128GB');
    const honor = window._puGroups.find(g => g.name === 'Honor X5c Plus');
    const grouped = window._puGroups.length === 3 && a6 && a6.ids.length === 3 && a6.qty === 6
      && honor && honor.ids.length === 2 && honor.qty === 3
      && /Oppo A6 8\/128GB/.test(box.textContent) && /Stock 6 pcs/.test(box.textContent);
    const idx = window._puGroups.indexOf(a6);
    window.eval(`puEdit(${idx}, 'cost', '30500'); puEdit(${idx}, 'price', '32999');`);
    await window.eval('savePriceUpdate()');
    const u = window.__puUpdates;
    return grouped && u.length === 1
      && u[0].patch.purchase_price === 30500 && u[0].patch.selling_price === 32999
      && u[0].ids.slice().sort().join(',') === 'a1,a2,a3'
      && !('name' in u[0].patch) && !('variant' in u[0].patch)
      && /Price updated: 1 model\(s\), 3 row\(s\)/.test(window.__puAlert);
  })(), document.getElementById('priceUpdateBox').textContent.replace(/\s+/g, ' ').slice(0, 400));


  // v4.00: Stock Count Check — counted vs app stock, short/excess, no data change
  check('Stock Count Check diff -1/0/+2, summary short/excess, manager own showroom', await (async () => {
    window.eval(`
      branchRows = [
        { id:'b-oppo', name:'Sheba Bs Cafe Oppo' },
        { id:'b-vivo', name:'Sheba Bs Cafe Vivo' }
      ];
      currentUser = { role:'admin', branch_id:'b-oppo' };
      document.getElementById('branch').innerHTML = '<option>Sheba Bs Cafe Oppo</option><option>Sheba Bs Cafe Vivo</option>';
      document.getElementById('branch').value = 'Sheba Bs Cafe Oppo';
      window.__scWrites = 0;
      fetchAll = async () => ([
        { name:'Oppo A6', brand:'Oppo', category:'Mobile', variant:'8/128', quantity:2 },
        { name:'Oppo A6', brand:'Oppo', category:'Mobile', variant:'8/128GB', quantity:3 },
        { name:'Oppo A6x', brand:'Oppo', category:'Mobile', variant:'4/64GB', quantity:3 },
        { name:'Oppo Reno', brand:'Oppo', category:'Mobile', variant:'8/256GB', quantity:1 },
        { name:'Oppo Zero', brand:'Oppo', category:'Mobile', variant:'4/64GB', quantity:0 }
      ]);
      sb = { from: () => ({ update: () => { window.__scWrites++; return {}; }, insert: () => { window.__scWrites++; return {}; } }) };
    `);
    await window.eval("loadStockCount('b-oppo')");
    const box = document.getElementById('dailyStockCountWrap');
    const inputs = box.querySelectorAll('input[type=number]');
    const grouped = inputs.length === 3 && /Oppo A6 8\/128GB/.test(box.textContent)
      && !/Oppo Zero/.test(box.textContent);
    const set = (i, v) => { inputs[i].value = v; inputs[i].dispatchEvent(new window.Event('input', { bubbles: true })); };
    // rows sorted: A6 (5), A6x (3), Reno (1)
    set(0, '4'); set(1, '3'); set(2, '3');
    const diffs = [0,1,2].map(i => document.getElementById('scDiff' + i).textContent).join(',');
    const sum = document.getElementById('scSummary').textContent;
    const adminOk = grouped && diffs === '-1,0,+2'
      && /Counted 3 \/ 3/.test(sum) && /Short 1 pcs/.test(sum) && /Excess 2 pcs/.test(sum)
      && /Matched 1/.test(sum) && window.__scWrites === 0
      && !!document.querySelector('[data-rep="stockcount"]');
    // manager: locked to own showroom even if another id is passed
    window.eval("currentUser = { role:'manager', branch_id:'b-vivo' };");
    await window.eval("loadStockCount('b-oppo')");
    const sel = box.querySelector('select');
    const mgrOk = sel.disabled && sel.options.length === 1 && /Vivo/.test(sel.textContent)
      && /Sheba Bs Cafe Vivo/.test(box.textContent);
    window.eval("currentUser = { role:'admin', branch_id:'b-oppo' };");
    return adminOk && mgrOk;
  })(), document.getElementById('dailyStockCountWrap').textContent.replace(/\s+/g, ' ').slice(0, 400));


  // v4.01: Price Change History — save logs old->new, history view + missing-table notice
  check('Price change logs old->new, history search, missing SQL graceful', await (async () => {
    window.eval(`
      currentUser = { role:'admin' };
      window.__pcLogs = []; window.__pcAlert = '';
      confirm = () => true;
      alert = msg => { window.__pcAlert = msg; };
      loadProductsOnline = async () => {};
      fetchAll = async () => ([
        { id:'p1', name:'Oppo A6', brand:'Oppo', variant:'8/128', purchase_price:29500, selling_price:31999, quantity:2 }
      ]);
      sb = { from: t => t === 'cafe_price_changes'
        ? { insert: async row => { window.__pcLogs.push(row); return { error: null }; } }
        : { update: patch => ({ in: async () => ({ error: null }) }) } };
    `);
    await window.eval('openPriceUpdate()');
    window.eval(`puEdit(0, 'cost', '30500'); puEdit(0, 'price', '32999');`);
    await window.eval('savePriceUpdate()');
    const log = window.__pcLogs[0] || {};
    const logged = window.__pcLogs.length === 1 && log.model_name === 'Oppo A6'
      && log.old_purchase === 29500 && log.new_purchase === 30500
      && log.old_sale === 31999 && log.new_sale === 32999 && log.rows_updated === 1;
    // history view
    window.eval(`
      fetchAll = async () => ([
        { brand:'Oppo', model_name:'Oppo A6', variant:'8/128GB', old_purchase:29500, new_purchase:30500, old_sale:31999, new_sale:32999, rows_updated:1, created_at:'2026-12-21T10:00:00+06:00' },
        { brand:'Vivo', model_name:'vivo Y05', variant:'4/64GB', old_purchase:18000, new_purchase:18500, old_sale:19499, new_sale:19999, rows_updated:3, created_at:'2026-12-20T10:00:00+06:00' }
      ]);
    `);
    document.getElementById('priceModel').value = '';
    await window.eval('loadPriceHistory()');
    const box = document.getElementById('priceResult');
    const allShown = /Oppo A6 8\/128GB/.test(box.textContent) && /vivo Y05/.test(box.textContent)
      && /29,500/.test(box.textContent) && /30,500/.test(box.textContent) && /2 price change/.test(box.textContent);
    document.getElementById('priceModel').value = 'a6 8/128';
    await window.eval('loadPriceHistory()');
    const searched = /Oppo A6/.test(box.textContent) && !/vivo Y05/.test(box.textContent);
    // missing table: setup notice, no crash
    window.eval(`fetchAll = async () => { throw new Error('relation cafe_price_changes does not exist'); };`);
    document.getElementById('priceModel').value = '';
    await window.eval('loadPriceHistory()');
    const graceful = /supabase-price-changes-v401\.sql/.test(box.textContent);
    return logged && allShown && searched && graceful
      && /Price Change History/.test(html)
      && !/managerReports = \[[^\]]*pricehistory/.test(html);
  })(), document.getElementById('priceResult').textContent.replace(/\s+/g, ' ').slice(0, 400));


  // v4.02: Tally Export — separate file per showroom, MRP/promo/discount, split payment
  check('Tally export vouchers balance, split/promo/discount, per-showroom files', await (async () => {
    const T = window.__tally;
    if(!T) return false;
    const rows = [
      // Samsung: Galaxy A08 MRP 27899, promo 3900 Samsung, paid Card MTB Pos 23999
      { id:'s1', branch_id:'b-sam', product_id:'p1', product_name:'Samsung Galaxy A08', product_imei:'111', quantity:1, unit_price:27899, discount:0, discount_type:'', promo_amount:3900, promo_company:'Samsung', paid_amount:23999, payment_method:'Card (MTB Pos)', customer_name:'', invoice_id:'inv1', memo_no:'5643', created_at:'2026-12-19T12:00:00+06:00' },
      // Vivo: Y05 MRP 19499 discount 499, split Cash 10000 + Bkash to One Bank 9000
      { id:'s2', branch_id:'b-vivo', product_id:'p2', product_name:'vivo Y05', product_imei:'222', quantity:1, unit_price:19499, discount:499, discount_type:'Reference (Rahim)', promo_amount:0, promo_company:'', paid_amount:19000, payment_method:'Cash ৳10000 + Bkash (to One Bank) ৳9000', customer_name:'Karim', invoice_id:'inv2', memo_no:'5245', created_at:'2026-12-19T13:00:00+06:00' },
      // Oppo: old promo-as-discount 1000, Bank DBBL 1994
      { id:'s3', branch_id:'b-oppo', product_id:'p3', product_name:'Oppo A6', product_imei:'333', quantity:2, unit_price:15000, discount:1000, discount_type:'Promo', promo_amount:0, promo_company:'', paid_amount:29000, payment_method:'Bank (DBBL 1994)', customer_name:'', invoice_id:'inv3', memo_no:'', created_at:'2026-12-20T12:00:00+06:00' }
    ];
    const prodById = new Map([['p1',{name:'Samsung Galaxy A08',variant:'4/128GB'}],['p2',{name:'vivo Y05',variant:'4/64GB'}],['p3',{name:'Oppo A6',variant:'8/128GB'}]]);
    const invNo = new Map([['inv1','1001'],['inv2','1002'],['inv3','1003']]);
    const vs = T.tallyBuildVouchers(rows, prodById, invNo);
    const balanced = vs.every(v => Math.abs(v.ledgers.reduce((a,l)=>a+l.amount,0)) < 0.005);
    const sam = vs.find(v=>v.branchId==='b-sam'), vivo = vs.find(v=>v.branchId==='b-vivo'), oppo = vs.find(v=>v.branchId==='b-oppo');
    const samOk = sam.mrp===27899 && sam.promo===3900 && sam.payable===23999
      && sam.ledgers.some(l=>l.name==='MTB Pos' && l.amount===-23999)
      && sam.ledgers.some(l=>l.name==='Samsung Promo Receivable' && l.amount===-3900)
      && sam.ledgers.some(l=>l.name==='Sales' && l.amount===27899);
    const vivoOk = vivo.discount===499 && vivo.payable===19000
      && vivo.ledgers.some(l=>l.name==='Cash' && l.amount===-10000)
      && vivo.ledgers.some(l=>l.name==='Bkash to One Bank' && l.amount===-9000)
      && vivo.ledgers.some(l=>l.name==='Discount Allowed' && l.amount===-499);
    const oppoOk = oppo.mrp===30000 && oppo.promo===1000 && oppo.discount===0
      && oppo.ledgers.some(l=>l.name==='DBBL 1994' && l.amount===-29000)
      && oppo.ledgers.some(l=>l.name==='Promo Receivable' && l.amount===-1000);
    const xmlSam = T.tallyXml([sam], 'Sheba Bs Cafe Samsung', '2026-12-01', '2026-12-20');
    const xmlOk = /<TALLYREQUEST>Import Data<\/TALLYREQUEST>/.test(xmlSam)
      && /<VOUCHERTYPENAME>Sales<\/VOUCHERTYPENAME>/.test(xmlSam)
      && /<STOCKITEMNAME>Samsung Galaxy A08 4\/128GB<\/STOCKITEMNAME>/.test(xmlSam)
      && /<RATE>27899<\/RATE>/.test(xmlSam) && /Import ONCE only/.test(xmlSam)
      && !/vivo Y05/.test(xmlSam); // separate per showroom, not combined
    const xls = T.tallyExcelHtml([vivo], 'Sheba Bs Cafe Vivo', '2026-12-01', '2026-12-20');
    const xlsOk = /Tally Export/.test(xls) && /Bkash to One Bank/.test(xls) && /Duplicate|ONCE only/.test(xls);
    // ZIP of separate files is a real zip
    const zip = T.tallyZipBlob([{name:'a.xml',content:xmlSam},{name:'b.xls',content:xls}]);
    const buf = new Uint8Array(await zip.arrayBuffer());
    const zipOk = buf[0]===0x50 && buf[1]===0x4b && zip.size > 500;
    // Admin-only: card exists, manager report list excludes tally
    const adminOnly = !!document.querySelector('[data-rep="tally"]')
      && !/managerReports = \[[^\]]*tally/.test(html);
    return balanced && samOk && vivoOk && oppoOk && xmlOk && xlsOk && zipOk && adminOnly;
  })(), 'tally fixture failed');

  // v4.03: Tally Name Mapping — Samsung defaults, XML/Excel use Tally name
  check('Tally name mapping defaults, editor, XML/Excel tally names', (() => {
    const T = window.__tally;
    if(!T || !T.tallyNameFor) return false;
    const defaultsOk = T.TALLY_DEFAULT_MAPPINGS.length === 23
      && T.tallyNameFor('Galaxy A17 5G 6/128GB') === 'Galaxy A17 6/128 Gb'
      && T.tallyNameFor('Galaxy A17 5G 6/128') === 'Galaxy A17 6/128 Gb'
      && T.tallyNameFor('Samsung A17 5G 6/128GB') === 'Galaxy A17 6/128 Gb'
      && T.tallyNameFor('Galaxy Tab 11 WiFi 4/64GB') === 'Galaxy Tab A11 Wifi 4/64 Gb'
      && T.tallyNameFor('Galaxy S26 12 /256GB') === 'Galaxy S26 12/256 Gb'
      && T.tallyNameFor('vivo Y05 4/64GB') === 'vivo Y05 4/64GB';
    const rows = [{ id:'m1', branch_id:'b-sam', product_id:'pm', product_name:'Galaxy A17 5G',
      product_imei:'999', quantity:1, unit_price:38000, discount:0, discount_type:'',
      promo_amount:0, promo_company:'', paid_amount:38000, payment_method:'Cash',
      customer_name:'', invoice_id:'invm', memo_no:'', created_at:'2026-12-20T12:00:00+06:00' }];
    const vs = T.tallyBuildVouchers(rows,
      new Map([['pm',{name:'Galaxy A17 5G',variant:'6/128GB'}]]), new Map([['invm','2001']]));
    const xml = T.tallyXml(vs, 'Sheba Bs Cafe Samsung', '2026-12-20', '2026-12-20');
    const xls = T.tallyExcelHtml(vs, 'Sheba Bs Cafe Samsung', '2026-12-20', '2026-12-20');
    const xmlOk = /<STOCKITEMNAME>Galaxy A17 6\/128 Gb<\/STOCKITEMNAME>/.test(xml)
      && !/<STOCKITEMNAME>Galaxy A17 5G/.test(xml);
    const xlsOk = /Model \(Tally Name\)/.test(xls) && /Galaxy A17 6\/128 Gb/.test(xls)
      && /Galaxy A17 5G 6\/128GB/.test(xls); // app model kept for checking
    const editor = T.tallyMappingEditorHtml([], new Map());
    const editorOk = /Tally Name Mapping/.test(editor) && /Save mapping/.test(editor)
      && /Galaxy A17 6\/128 Gb/.test(editor) && /Galaxy Tab A11 Wifi 4\/64 Gb/.test(editor)
      && !/S26 Ultra/.test(editor);
    return defaultsOk && xmlOk && xlsOk && editorOk
      && /cafe_tally_name_mappings/.test(html) && /Version 4.60/.test(html);
  })(), 'tally mapping fixture failed');

  // v4.04: Notice rename + Text Notice + server once-only receipt
  check('Notice menu, text tab, I Understand, server receipt', /📣<\/span>Notice/.test(html)
    && /data-ntab="voice"/.test(html) && /data-ntab="text"/.test(html)
    && /Send Text Notice/.test(html) && /I Understand/.test(html)
    && /cafe_notice_receipts/.test(html) && /notice_type:'text'/.test(html)
    && /Version 4.60/.test(html));

  // v4.06: Dashboard sales MRP
  check('Dashboard Today/Total sales MRP, profit unchanged', /saleMrpAmt\(s\).*MRP \(Afia/.test(html)
    && /mrpSalesTotal/.test(html) && /Version 4.60/.test(html));

  // v4.07: Colour Other + type everywhere
  check('Colour Other type in add/edit/manual/sell/bulk/bulk-edit', (() => {
    const vcOk = ['prodColor','manualColor','sellColor','editColor'].every(id => {
      const input = document.getElementById(id);
      const sel = input?.closest('.vc-wrap')?.querySelector('.vc-select');
      const other = sel && [...sel.options].find(o => o.value === '__other');
      return other && other.textContent === 'Other' && input.placeholder === 'Type colour name';
    });
    const brow = document.querySelector('#bulkBody tr');
    const bulkOk = !!brow?.querySelector('.bcolor-sel')
      && [...brow.querySelector('.bcolor-sel').options].some(o => o.value === '__other' && o.textContent === 'Other')
      && brow.querySelector('[name=bcolor]')?.placeholder === 'Type colour name';
    const sellOk = /sb-color-other" placeholder="Type colour name"/.test(html);
    return vcOk && bulkOk && sellOk && /beColorSel/.test(html) && /colourOtherBlank/.test(html);
  })());
  // v4.08: typed Other colour joins the list everywhere, dedupe case-insensitive
  check('Typed colour auto-adds to list, existing product colours included', (() => {
    if(typeof window.registerColour !== 'function' && !/function registerColour/.test(html)) return false;
    const reg = window.eval('registerColour');
    reg('Sunset Orange');
    reg('sunset orange');
    const prodSel = document.getElementById('prodColor')?.closest('.vc-wrap')?.querySelector('.vc-select');
    const inVc = [...prodSel.options].filter(o => o.textContent === 'Sunset Orange').length === 1;
    const brow = document.querySelector('#bulkBody tr .bcolor-sel');
    const inBulk = [...brow.options].filter(o => o.textContent === 'Sunset Orange').length === 1;
    const sb = document.querySelector('.sb-color');
    const inSell = [...sb.options].filter(o => o.textContent === 'Sunset Orange').length === 1;
    const stored = JSON.parse(window.localStorage.getItem('cafeCustomColours') || '[]')
      .filter(c => c.toLowerCase() === 'sunset orange').length === 1;
    return inVc && inBulk && inSell && stored && /cafe_custom_colours/.test(html) && /productColours\(\)/.test(html);
  })());

  // v4.09: manager mobile sale without IMEI blocked, accessory exempt
  check('Manager IMEI required: mobile blocked, accessory/Admin exempt', (() => {
    try {
      const block = window.eval('imeiRequiredBlock');
      window.eval("currentUser = { role: 'manager' }");
      const mgrMobile = block({ category:'Mobile', imei:'' }) === true;
      const mgrAcc = block({ category:'Accessory', imei:'' }) === false;
      const mgrAcc2 = block({ category:'Accessories', imei:'' }) === false;
      const mgrWithImei = block({ category:'Mobile', imei:'123456789012345' }) === false;
      window.eval("currentUser = { role: 'admin' }");
      const adminMobile = block({ category:'Mobile', imei:'' }) === false;
      window.eval("currentUser = null");
      const dBlock = window.eval('deliveryImeiBlock');
      const delMobile = dBlock({ category:'Mobile', imei:'' }) === true;
      const delAcc = dBlock({ category:'Accessory', imei:'' }) === false;
      const delWithImei = dBlock({ category:'Mobile', imei:'123456789012345' }) === false;
      return mgrMobile && mgrAcc && mgrAcc2 && mgrWithImei && adminMobile && delMobile && delAcc && delWithImei
        && /Mobile cannot be sent to showroom without IMEI/.test(html)
        && /Please enter IMEI first\. Sale cannot be saved without IMEI\./.test(html)
        && /Version 4.60/.test(html);
    } catch(e) { return false; }
  })());


  // v4.10: Samsung price list auto RP/MRP in Sell to Showroom
  check('Samsung price list 24 rows auto RP/MRP bulk+single, override editable', (() => {
    try {
      const list = window.eval('SAMSUNG_PRICE_LIST');
      if(!Array.isArray(list) || list.length !== 24) return false;
      const priceFor = window.eval('samsungPriceFor');
      const a08 = priceFor('Samsung A08', '4/64GB');
      const a57 = priceFor('Samsung A57 5G', '8/256GB');
      const s25 = priceFor('Samsung S25 FE', '8/256GB');
      const a26 = priceFor('Galaxy A26', '8/128');
      const none = priceFor('Samsung A08', '8/256GB');
      const vivo = priceFor('vivo Y05', '4/64GB');
      if(!(a08.rp === 26320 && a08.mrp === 27899)) return false;
      if(!(a57.rp === 75848 && a57.mrp === 80399)) return false;
      if(!(s25.rp === 94339 && s25.mrp === 99999)) return false;
      if(!(a26.rp === 37358 && a26.mrp === 39599)) return false;
      if(none !== null || !(vivo.rp===18490 && vivo.mrp===19499)) return false;
      // bulk row: model+variant select fills prices, still editable
      const row = document.querySelector('.sell-bulk-row');
      const nameSel = row.querySelector('.sb-name');
      if(![...nameSel.options].some(o => o.value === 'Samsung A08')) {
        // options are filled by fillModelSelects interval; add via sellName list check
        if(![...document.getElementById('sellName').options].some(o => o.value === 'Samsung S25 FE')) return false;
        nameSel.add(new window.Option('Samsung A08', 'Samsung A08'));
      }
      nameSel.value = 'Samsung A08';
      row.querySelector('.sb-variant').value = '4/64GB';
      window.applySellBulkPrice(nameSel);
      const bulkOk = row.querySelector('.sb-purchase').value === '26320'
        && row.querySelector('.sb-sale').value === '27899'
        && !row.querySelector('.sb-purchase').readOnly
        && !row.querySelector('.sb-sale').readOnly;
      // single form
      document.getElementById('sellName').value = 'Samsung A57 5G';
      document.getElementById('sellVariant').value = '12/256GB';
      window.eval('applySellSinglePrice()');
      const singleOk = document.getElementById('sellPurchasePrice').value === '83584'
        && document.getElementById('sellPrice').value === '88599';
      return bulkOk && singleOk && /Version 4.60/.test(html);
    } catch(e) { return false; }
  })());

  check('Oppo/vivo/ZTE price lists 15+21+11 rows auto RP/MRP', (() => {
    try {
      if(window.eval('OPPO_PRICE_LIST').length !== 18) return false;
      if(window.eval('VIVO_PRICE_LIST').length !== 21) return false;
      if(window.eval('ZTE_PRICE_LIST').length !== 11) return false;
      const f = window.eval('brandPriceFor');
      const cases = [
        ['OPPO A6 C','4/64GB',18900,19999],['OPPO A6','8/128GB',32550,34999],
        ['OPPO A6s pro','8/256GB',46500,49999],['OPPO Reno14 F','8/256GB',37190,39990],
        ['OPPO Reno15 F','8/256GB',55800,59999],
        ['vivo Y05e','4/64GB',17100,17999],['vivo Y31d','8/256GB',34780,36999],
        ['VIVO V70 FE','12/256GB',59850,62999],['VIVO V80','8/256GB',85500,89999],
        ['ZTE Blade A35e','2/64GB',11250,11999],['ZTE Nubia A57','4/128GB',17850,18999],
        ['ZTE Nubia V 80 Max','6/128GB',19750,20999],['ZTE Nubia NEO3 5G','8/256GB',24200,25999],
        ['ZTE Nubia Neo 5 GT','12/256GB',55500,59999]
      ];
      for(const [n,v,rp,mrp] of cases){ const r=f(n,v); if(!r || r.rp!==rp || r.mrp!==mrp) return false; }
      if(f('OPPO A6','4/64GB') !== null) return false;
      const opts=[...document.getElementById('sellName').options].map(o=>o.value);
      for(const m of ['OPPO A6s pro','vivo Y500','ZTE Blade A35e']) if(!opts.includes(m)) return false;
      const row=document.querySelector('.sell-bulk-row');
      const sel=row.querySelector('.sb-name');
      if(![...sel.options].some(o=>o.value==='OPPO A6')) sel.add(new window.Option('OPPO A6','OPPO A6'));
      sel.value='OPPO A6'; row.querySelector('.sb-variant').value='8/128GB';
      window.applySellBulkPrice(sel);
      return row.querySelector('.sb-purchase').value==='32550' && row.querySelector('.sb-sale').value==='34999'
        && !row.querySelector('.sb-purchase').readOnly;
    } catch(e){ return false; }
  })());

  check('Oppo accessories/pad midpoint DP-MRP RP nearest 10 auto price bulk+single', (() => {
    try {
      const acc = window.eval('OPPO_ACCESSORY_PRICE_LIST');
      if(!Array.isArray(acc) || acc.length !== 8) return false;
      const f = window.eval('brandPriceFor');
      const cases = [
        ['OPPO Screen Protection (12M)','',1150,1299],['Extended Warranty (12M)','',720,799],
        ['Accidental & Liquid Damage Protection (12M)','',2420,2599],
        ['Olike Wireless Earphones T114 Lite','',1080,1199],['Olike Wireless Earphones T302','',1800,1999],
        ['Olike Smart Watch FW3','',3870,4299],['Olike Smart Watch FM03','',4500,4999],
        ['OPPO Enco Buds3 Pro','',3380,3499],
        ['OPPO Pad SE','4/128GB',33860,34999],['OPPO Pad SE','6/128GB',36760,37999],
        ['OPPO Pad 3','8/256GB',58050,59999]
      ];
      for(const [n,v,rp,mrp] of cases){ const r=f(n,v); if(!r || r.rp!==rp || r.mrp!==mrp) return false; }
      const opts=[...document.getElementById('sellName').options].map(o=>o.value);
      if(!opts.includes('OPPO Pad SE') || !opts.includes('OPPO Pad 3')) return false;
      // bulk accessories row: Accessories -> Enco Buds3 Pro fills RP/MRP, editable
      const row=document.querySelector('.sell-bulk-row');
      const sel=row.querySelector('.sb-name');
      if(![...sel.options].some(o=>o.value==='Accessories')) sel.add(new window.Option('Accessories','Accessories'));
      sel.value='Accessories';
      const accSel=row.querySelector('.sb-acc-type');
      if(![...accSel.options].some(o=>o.value==='OPPO Enco Buds3 Pro')) return false;
      accSel.value='OPPO Enco Buds3 Pro';
      window.applySellBulkPrice(accSel);
      const bulkOk=row.querySelector('.sb-purchase').value==='3380'
        && row.querySelector('.sb-sale').value==='3499'
        && !row.querySelector('.sb-purchase').readOnly;
      // single form pad
      document.getElementById('sellName').value='OPPO Pad SE';
      document.getElementById('sellVariant').value='6/128GB';
      window.eval('applySellSinglePrice()');
      const singleOk=document.getElementById('sellPurchasePrice').value==='36760'
        && document.getElementById('sellPrice').value==='37999';
      return bulkOk && singleOk && /Version 4.60/.test(html);
    } catch(e){ return false; }
  })());


  check('Salextra Nokia/XTRA/HMD/HTC 23 rows auto RP/MRP bulk+single', (() => {
    try {
      if(window.eval('SALEXTRA_ACCESSORY_PRICE_LIST').length !== 6) return false;
      if(window.eval('SALEXTRA_PRICE_LIST').length !== 17) return false;
      const f = window.eval('brandPriceFor');
      const cases = [
        ['XTRA DA20 Adapter','',530,599],['XTRA DA30 Adapter','',710,799],
        ['XTRA Buds T10','',1085,1699],['XTRA Buds T15','',1575,1999],
        ['XTRA Active S5 Pro+','',1712,2200],['XTRA Active S6 Pro','',1925,2499],
        ['XTRA X40','',1450,1550],['XTRA X30','',1550,1699],['XTRA X20','',1700,1899],
        ['XTRA X1','',1940,2099],['XTRA X10','',1960,2299],['XTRA R24','',2275,2499],
        ['HMD 101','',1890,1999],['Nokia 105 DS 2026 New','',2250,2400],
        ['Nokia 108 DS 2025 New','',2360,2500],['Nokia 110 power 2026 New','',2775,2949],
        ['Nokia 130 Music','',3770,3999],['Nokia 130 DS 2023','',3730,3969],
        ['Nokia 150 DS 2023 New','',4240,4500],['Nokia 225 New','',5660,6000],
        ['Nokia 3210 New','',6570,6999],['HTC Wildfire E7 Life','',19630,20999],
        ['HTC Wildfire E5 Elite','',19600,20999]
      ];
      for(const [n,v,rp,mrp] of cases){ const r=f(n,v); if(!r || r.rp!==rp || r.mrp!==mrp) return false; }
      const opts=[...document.getElementById('sellName').options].map(o=>o.value);
      for(const m of ['XTRA R24','Nokia 130 Music','HTC Wildfire E5 Elite']) if(!opts.includes(m)) return false;
      const row=document.querySelector('.sell-bulk-row');
      const sel=row.querySelector('.sb-name');
      if(![...sel.options].some(o=>o.value==='Accessories')) sel.add(new window.Option('Accessories','Accessories'));
      sel.value='Accessories';
      const accSel=row.querySelector('.sb-acc-type');
      if(![...accSel.options].some(o=>o.value==='XTRA Buds T10')) return false;
      accSel.value='XTRA Buds T10'; window.applySellBulkPrice(accSel);
      const bulkOk=row.querySelector('.sb-purchase').value==='1085' && row.querySelector('.sb-sale').value==='1699' && !row.querySelector('.sb-purchase').readOnly;
      document.getElementById('sellName').value='Nokia 3210 New';
      document.getElementById('sellVariant').value='';
      window.eval('applySellSinglePrice()');
      const singleOk=document.getElementById('sellPurchasePrice').value==='6570' && document.getElementById('sellPrice').value==='6999';
      return bulkOk && singleOk && /Version 4.60/.test(html);
    } catch(e){ return false; }
  })());



  check('Honor 24 rows auto RP/MRP bulk+single', (() => {
    try {
      if(window.eval('HONOR_PRICE_LIST').length !== 24) return false;
      const f = window.eval('brandPriceFor');
      const cases = [
        ['Honor T10','4/64GB',14847,15599],['Honor X5c','4/64GB',17140,17999],
        ['Honor X5c','4/128GB',19525,20499],['Honor X6e','4/128GB',22860,23999],
        ['Honor X6c','6/128GB',21450,24999],['Honor X6d (5g)','4/128GB',18950,19999],
        ['Honor X7d','8/128GB',24760,25999],['Honor X7d','8/256GB',26665,27999],
        ['Honor X7e','6/128GB',26665,27999],['Honor 600 Lite','8/256GB',47150,49999],
        ['Honor 600','8/256GB',61300,64999],['Honor 600','12/256GB',66050,69999],
        ['Honor 600 Pro','12/256GB',94350,99999],['Honor X8d','8/256GB',36020,37999],
        ['Honor 600s','8/256GB',43805,45999],['Honor X9d','12/256GB',44750,46999],
        ['Honor 400','12/512GB',56603,59999],['Honor 400 Pro','12/512GB',75471,79999],
        ['Honor Pad X7 Wifi','4/64GB',13080,13999],['Honor Pad X7 Wifi','4/128GB',15990,16999],
        ['Honor Pad X7 LTE','4/128GB',21500,22999],['Honor Pad X8a Wifi','4/128GB',20560,21999],
        ['Honor Pad X8a LTE','4/128GB',25350,26999],['Honor Pad X9 LTE','4/128GB',27777,29999]
      ];
      for(const [n,v,rp,mrp] of cases){ const r=f(n,v); if(!r || r.rp!==rp || r.mrp!==mrp) return false; }
      const opts=[...document.getElementById('sellName').options].map(o=>o.value);
      for(const m of ['Honor T10','Honor 600 Pro','Honor Pad X9 LTE']) if(!opts.includes(m)) return false;
      const row=document.querySelector('.sell-bulk-row');
      const sel=row.querySelector('.sb-name');
      if(![...sel.options].some(o=>o.value==='Honor X7d')) sel.add(new window.Option('Honor X7d','Honor X7d'));
      sel.value='Honor X7d';
      row.querySelector('.sb-variant').value='8/256GB';
      window.applySellBulkPrice(sel);
      const bulkOk=row.querySelector('.sb-purchase').value==='26665' && row.querySelector('.sb-sale').value==='27999' && !row.querySelector('.sb-purchase').readOnly;
      document.getElementById('sellName').value='Honor 600 Pro';
      document.getElementById('sellVariant').value='12/256GB';
      window.eval('applySellSinglePrice()');
      const singleOk=document.getElementById('sellPurchasePrice').value==='94350' && document.getElementById('sellPrice').value==='99999';
      return bulkOk && singleOk && /Version 4.60/.test(html);
    } catch(e){ return false; }
  })());



  check('Realme 26 rows + variant auto/manual bulk+single', (() => {
    try {
      if(window.eval('REALME_PRICE_LIST').length !== 26) return false;
      const f = window.eval('brandPriceFor');
      const cases = [
        ['Realme Note 60x','',15100,15999],['Realme Note 80','',17060,17999],
        ['Realme Note 70','4/64GB',16050,16999],['Realme Note 70','4/128GB',17000,17999],
        ['realme C100i','4/64GB',18900,19999],['realme C100i','4/128GB',20780,21999],
        ['Realme C100','6/128GB',28250,29999],['Realme C100','8/128GB',31060,32999],
        ['Realme C71','4GB',17950,18899],['Realme C71','6GB',19800,20999],
        ['Realme C100x','4/128GB',23600,24999],['Realme C100x','6/128GB',26400,27999],
        ['Realme C85','6/128GB',20700,21999],['Realme C85','8/128GB',22600,23999],
        ['Realme C85pro','6/128GB',28000,29999],['Realme C85pro','8/128GB',31000,32999],
        ['Realme C85pro','8/256GB',28200,29999],['Realme C75x','6/128GB',16830,17999],
        ['Realme C75','8/128GB',18850,19999],['Realme C75','8/256GB',21650,22999],
        ['Realme 12','8/256GB',23500,24999],['Realme 14 T','',29860,31999],
        ['Realme 14','',38600,41999],['Realme 15T','',30800,32999],
        ['Realme 15','',41800,44999],['Realme 15pro','',55400,59999]
      ];
      for(const [n,v,rp,mrp] of cases){ const r=f(n,v); if(!r || r.rp!==rp || r.mrp!==mrp) return false; }
      const opts=[...document.getElementById('sellName').options].map(o=>o.value);
      for(const m of ['Realme C71','Realme C75','Realme 12']) if(!opts.includes(m)) return false;
      const row=document.querySelector('.sell-bulk-row');
      const sel=row.querySelector('.sb-name');
      if(![...sel.options].some(o=>o.value==='Realme C85pro')) sel.add(new window.Option('Realme C85pro','Realme C85pro'));
      sel.value='Realme C85pro'; sel.dispatchEvent(new window.Event('change',{bubbles:true}));
      const vsel=row.querySelector('.sb-variant');
      const multiOk = vsel.value==='' && [...vsel.options].map(o=>o.value).join(',')===',6/128GB,8/128GB,8/256GB,Other' && row.querySelector('.sb-purchase').value==='';
      vsel.value='8/256GB'; vsel.dispatchEvent(new window.Event('change',{bubbles:true}));
      const pickOk=row.querySelector('.sb-purchase').value==='28200' && row.querySelector('.sb-sale').value==='29999';
      if(![...sel.options].some(o=>o.value==='Realme 12')) sel.add(new window.Option('Realme 12','Realme 12'));
      sel.value='Realme 12'; sel.dispatchEvent(new window.Event('change',{bubbles:true}));
      const singleVarOk=vsel.value==='8/256GB' && row.querySelector('.sb-purchase').value==='23500';
      const sn=document.getElementById('sellName'); sn.value='Honor X7d';
      sn.dispatchEvent(new window.Event('change',{bubbles:true}));
      const ssel=document.querySelector('.vc-select[data-target="sellVariant"]');
      const singleMultiOk=ssel.value==='' && document.getElementById('sellVariant').value==='' && [...ssel.options].map(o=>o.value).join(',')===',8/128GB,8/256GB,__other';
      ssel.value='8/128GB'; ssel.dispatchEvent(new window.Event('change',{bubbles:true}));
      return multiOk && pickOk && singleVarOk && singleMultiOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());

  check('rain background canvas + time sky, no brand paint override', (() => {
    const cv=document.getElementById('rainBg');
    return !!cv && /rainBg/.test(html) && /Asia\/Dhaka/.test(html) && !/brandColours/.test(html) && /Version 4.60/.test(html) && /lineWidth=\.7/.test(html) && /rgba\(190,220,255,\.45\)/.test(html) && !/createRadialGradient\(10,9/.test(html);
  })());

  check('opening tone 2 chords', /\[392,587\],\[523,784\],\[659,988\],\[784,1175\]/.test(html) && /Opening tone/.test(html));
  check('dark mode bright clear contrast', /Dark mode bright\/clear/.test(html) && /body\.dark \.card \.value\{color:#fdba74/.test(html) && /body\.dark table th\{background:#4a1a3c!important;color:#ffffff/.test(html) && /body\.dark select,body\.dark input,body\.dark textarea\{background:#0b1529!important;color:#ffffff!important/.test(html) && /Version 4.60/.test(html));
  check('night mode day-clear islands: target card + showroom box dark text on white (v4.57)', (() => {
    try {
      const cssOk = /Night mode day-clear islands/.test(html) && /body\.dark \.day-island\{color:#172033\}/.test(html) && /@media screen\{\nbody\.dark \.day-island/.test(html);
      const wrap=document.createElement('div');
      wrap.innerHTML='<div id="tgtCardT" style="background:#fff"><div style="background:#eff6ff;padding:14px"><b>Brandshop:</b> Sheba</div><b>Sales Qty</b><b style="font-size:20px">3</b></div>'
        +'<div id="showBoxT" style="background:#fff"><label for="branch">Showroom</label><select><option>Sheba</option></select></div>'
        +'<div class="sheet-paper" id="sheetT"><table><tbody><tr><td>Cash</td></tr></tbody></table></div>'
        +'<div class="panel" id="panelT"><p>Dark panel stays dark</p></div>';
      document.body.appendChild(wrap);
      if(window.__tagDayIslands) window.__tagDayIslands(wrap);
      document.body.classList.add('dark');
      const col=id=>window.getComputedStyle(document.getElementById(id)).color;
      const ok = cssOk && document.getElementById('tgtCardT').classList.contains('day-island')
        && document.getElementById('showBoxT').classList.contains('day-island')
        && document.getElementById('sheetT').classList.contains('day-island')
        && !document.getElementById('panelT').classList.contains('day-island')
        && col('tgtCardT')==='rgb(23, 32, 51)' && col('showBoxT')==='rgb(23, 32, 51)';
      document.body.classList.remove('dark'); wrap.remove();
      return ok;
    } catch(e){ console.log(e); return false; }
  })());
  check('report middle alignment + all showroom model variant', (() => {
    try {
      const cssOk = /#reports th,#reports td\{text-align:center!important;vertical-align:middle!important/.test(html)
        && /#reports \.sheet-paper td\.num\{text-align:right!important\}/.test(html)
        && /td,th\{border:1px solid #94a3b8;padding:6px;text-align:center;vertical-align:middle\}/.test(html);
      const f = window.eval('allShowroomModel');
      const modelOk = f({product_name:'Galaxy A08',variant:'4/64GB'})==='Galaxy A08 4/64GB'
        && f({product_name:'Oppo A6 8/128',variant:'8/128GB'})==='Oppo A6 8/128'
        && f({product_name:'Nokia 105',variant:''})==='Nokia 105';
      const joinOk = /product_id,product_imei,product_name/.test(html) && /allShowroomModel\(r\)/.test(html);
      // computed alignment in the rendered reports section
      const wrap=document.getElementById('dailyAllShowroomWrap');
      wrap.innerHTML='<table><tr><th>Model Name</th></tr><tr><td>Galaxy A08 4/64GB</td></tr></table>';
      const td=wrap.querySelector('td');
      const alignOk = window.getComputedStyle(td).textAlign==='center' && window.getComputedStyle(td).verticalAlign==='middle';
      return cssOk && modelOk && joinOk && alignOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('weather theme mapping + pill + open-meteo', (() => {
    try {
      const f=window.__weatherTheme; if(!f) return false;
      const ok = f(61,25).kind==='rain' && f(95,25).kind==='thunder' && f(71,-1).kind==='snow'
        && f(45,20).kind==='fog' && f(0,30).kind==='clear' && f(3,28).kind==='cloudy'
        && f(2,12).kind==='snow' && f(2,26).kind==='cloudy';
      return ok && !!document.getElementById('weatherPill')
        && /api\.open-meteo\.com/.test(html) && /shebaWeather/.test(html)
        && /lineWidth=\.7/.test(html) && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('sheet installment remarks + report remarks kept', (() => {
    try {
      const f=window.eval('sheetInstallmentRemarks');
      const sales=[
        {name:'Realme C100i',variant:'4/128GB',payment:'Installment (Top Pay) ৳21999'},
        {name:'Realme C100i',variant:'4/128GB',payment:'Installment (Top Pay) ৳21999'},
        {name:'Galaxy A08',variant:'4/64GB',payment:'Cash ৳10000 + Installment (Sohoj Kisti) ৳17999'},
        {name:'Nokia 105',variant:'',payment:'Cash ৳1999'},
        {name:'Oppo A6',variant:'8/128GB',payment:'Bkash (01991-193948) ৳29999'}
      ];
      const out=f(sales);
      const ok=out.length===2 && out[0]==='Realme C100i 4/128GB — Installment (Top Pay)' && out[1]==='Galaxy A08 4/64GB — Installment (Sohoj Kisti)';
      const htmlOk=/sheet-remarks">Remarks\$\{sheetInstallmentRemarks\(sales\)/.test(html);
      const reportOk=/installmentRemarks\(\[g\.payment/.test(html) && /'Remarks'\]\)\}/.test(html);
      return ok && htmlOk && reportOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('receiving same model+color qty grouped, total same', (() => {
    try {
      const f=window.eval('groupReceivingRows');
      const rem='Received from Sheba Warehouse';
      const rows=[
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Black',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y500 6/256GB',color:'Blue',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Black',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y500 6/128GB',color:'White',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Black',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64',color:' black ',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Black',qty:1,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Blue',qty:2,remarks:rem},
        {brand:'vivo',model:'vivo Y05e 4/64GB',color:'Black',qty:3,remarks:'Received from Sheba Bs Cafe Samsung'}
      ];
      const out=f(rows);
      const ok=out.length===5 && out[0].qty===5 && out[1].qty===1 && out[2].qty===1
        && out[3].color==='Blue' && out[3].qty===2 && out[4].qty===3
        && out.reduce((a,r)=>a+r.qty,0)===rows.reduce((a,r)=>a+r.qty,0);
      const wired=/const recList = groupReceivingRows\(/.test(html);
      return ok && wired && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());

  check('winter theme toggle + snow caps + tab burst (v4.29)', (() => {
    try {
      const b=document.getElementById('winterBtn');
      const st=window.__winterState&&window.__winterState();
      const caps=/body\.winter header::before/.test(html)&&/body\.winter \.card::before/.test(html);
      const printClean=/@media print\{#snowBurst,#winterBtn\{display:none/.test(html);
      const burstOk=typeof window.__snowBurst==='function'&&/closest\('\.tabs button/.test(html)&&(!window.CanvasRenderingContext2D||window.__snowBurst(50,50)>0);
      const onOk=!!b&&st&&st.winter===true&&st.effective==='snow'&&document.body.classList.contains('winter');
      if(b) b.click();
      const st2=window.__winterState();
      const offOk=st2.winter===false&&st2.effective===st2.kind&&!document.body.classList.contains('winter')&&window.__snowBurst(50,50)===0;
      if(b) b.click();
      return onOk&&offOk&&caps&&printClean&&burstOk&&/shebaWinter/.test(html)&&/Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());

  check('EMI under Promo + Card Sale Settlement (v4.31)', (() => {
    try {
      const pct=window.eval('emiPctFromPayment'), amt=window.eval('emiAmountFor'),
            lab=window.eval('installmentLabel'), rem=window.eval('installmentRemarks'),
            sheet=window.eval('sheetInstallmentRemarks'), totals=window.eval('dailySheetTotals'),
            cardParts=window.eval('cardParts'), parseParts=window.eval('parseBreakdownParts');
      const pay='Installment (City Bank Plc EMI 5%) ৳29293.95';
      const helpersOk = pct(pay)===5 && amt(27899,5)===1394.95 && lab('Brac Bank',5)==='Brac Bank EMI 5%'
        && lab('Top Pay',0)==='Top Pay' && pct('Installment (Top Pay) ৳100')===0
        && rem(pay)==='Installment (City Bank Plc EMI 5%)'
        && sheet([{name:'Galaxy A08',variant:'4/64GB',payment:pay}])[0]==='Galaxy A08 4/64GB — Installment (City Bank Plc EMI 5%)';
      const sale={name:'Galaxy A08',variant:'4/64GB',payment:pay,total:29293.95,discount:0,promoAmount:0,discountType:''};
      const st=totals([sale],[]);
      const sheetOk = st.salesTotal===29293.95 && st.expTotal===0;
      // EMI field under Promo (New + Edit), bank dropdown, manual % after bank
      const banks=['City Bank Plc','Brac Bank','Eastern Bank','Dutch Bangla Bank'];
      const promo=document.getElementById('salePromoAmount'), emiBank=document.getElementById('saleEmiBank'), emiPct=document.getElementById('saleEmiPct');
      const esPromo=document.getElementById('esPromoAmount'), esBank=document.getElementById('esEmiBank'), esPct=document.getElementById('esEmiPct');
      const after=(a,b)=>!!(a&&b&&(a.compareDocumentPosition(b)&4));
      const opts=[...emiBank.options].map(o=>o.textContent);
      const esOpts=[...esBank.options].map(o=>o.textContent);
      const placeOk = after(promo,emiBank) && after(esPromo,esBank)
        && opts.join('|')==='No EMI|'+banks.join('|') && esOpts.join('|')==='No EMI|'+banks.join('|')
        && emiPct.disabled===true && esPct.disabled===true
        && !document.getElementById('installmentEmiPct')
        && !document.querySelector('#splitBox .sp-emi');
      // Select bank -> % enables, Step 3 provider syncs, payment label carries bank+%
      emiBank.value='City Bank Plc'; emiBank.dispatchEvent(new window.Event('change'));
      emiPct.value='5'; emiPct.dispatchEvent(new window.Event('input'));
      const splitRow=document.querySelector('#splitBox .sp-row[data-m="Installment"]');
      const splitSel=splitRow?splitRow.querySelector('select'):null;
      const syncOk = emiPct.disabled===false && splitSel && splitSel.value==='City Bank Plc'
        && window.eval('currentEmiPct()')===5 && window.eval('currentEmiBank()')==='City Bank Plc';
      const amtInput=splitRow?splitRow.querySelector('input'):null;
      if(amtInput){ amtInput.value='29293.95'; amtInput.dispatchEvent(new window.Event('input')); }
      const payOk = window.eval('getSalePaymentMethod()')==='Installment (City Bank Plc EMI 5%) ৳29293.95';
      // Card Sale: EMI counts like card, non-EMI installment stays out
      const cp=cardParts(pay,29293.95);
      const cpSplit=cardParts('Cash ৳5000 + Installment (Brac Bank EMI 3%) ৳20000',25000);
      const cardOk = cp.length===1 && cp[0].name==='EMI City Bank Plc' && cp[0].amount===29293.95
        && cpSplit.length===1 && cpSplit[0].name==='EMI Brac Bank' && cpSplit[0].amount===20000
        && cardParts('Installment (Top Pay) ৳21999',21999).length===0
        && cardParts('Installment (City Bank Plc) ৳21999',21999).length===0;
      // Settlement tick parsing + charge/credit for EMI entry
      const tick=parseParts('EMI City Bank Plc-29293.95 MTB Pos-23999');
      const charge=window.eval("serverChargeRates = {'EMI City Bank Plc': 2}; autoChargeFor([{name:'EMI City Bank Plc', amount:29293.95}])");
      const settleOk = tick.length===2 && tick[0].name==='EMI City Bank Plc' && tick[0].amount===29293.95
        && tick[1].name==='MTB Pos' && tick[1].amount===23999 && charge===585.88
        && /'EMI City Bank Plc','EMI Brac Bank','EMI Eastern Bank','EMI Dutch Bangla Bank'/.test(html)
        && /alert\('Auto Credit is off\. Use Settlement\.'\); return;/.test(html);
      const wired=/discount: r2\(c\.discount \+ \(c\.promo \|\| 0\)\)/.test(html)
        && /profit: r2\(total - emiAmount/.test(html) && /EMI Charge/.test(html)
        && /Version 4.60/.test(html);
      return helpersOk && sheetOk && placeOk && syncOk && payOk && cardOk && settleOk && wired;
    } catch(e){ console.log(e); return false; }
  })());

  check('EMI amount auto-fill Step 3 (v4.32)', (() => {
    try {
      const emiBank=document.getElementById('saleEmiBank'), emiPct=document.getElementById('saleEmiPct');
      const instRow=document.querySelector('#splitBox .sp-row[data-m="Installment"]');
      const instInp=instRow.querySelector('input');
      const cashInp=document.querySelector('#splitBox .sp-row[data-m="Cash"] input');
      window.eval("state.products=[{id:'emi-test',name:'vivo Test',price:20056.11,qty:5,branch:'x',category:'Mobile'}]; cart=[{productId:'emi-test',qty:1,discount:0,promo:0}];");
      instInp.value=''; cashInp.value='';
      emiBank.value='City Bank Plc'; emiBank.dispatchEvent(new window.Event('change'));
      emiPct.value='5'; emiPct.dispatchEvent(new window.Event('input'));
      const autoOk = instInp.value==='21058.92' && document.getElementById('salePaid').value==='21058.92'
        && window.eval('getSalePaymentMethod()')==='Installment (City Bank Plc EMI 5%) ৳21058.92';
      emiPct.value='10'; emiPct.dispatchEvent(new window.Event('input'));
      const pctOk = instInp.value==='22061.72';
      cashInp.value='2061.72'; cashInp.dispatchEvent(new window.Event('input'));
      const splitOk = instInp.value==='20000' && document.getElementById('salePaid').value==='22061.72';
      instInp.value='15000'; instInp.dispatchEvent(new window.Event('input'));
      window.eval("cart[0].discount=1000; updateSalePreview();");
      const manualOk = instInp.value==='15000';
      window.eval("cart[0].discount=0;");
      // Edit Sale: bank + % auto-fills, discount change follows, manual stays
      window.eval("state.sales=[{id:'es-emi',customer:'',phone:'',date:'2026-12-26',name:'vivo Test',variant:'4/64GB',imei:'',qty:1,unitPrice:20056.11,discount:0,discountType:'',promoAmount:0,promoCompany:'',payment:'Cash',total:20056.11,voided:false}]; editSale('es-emi');");
      const esBank=document.getElementById('esEmiBank'), esPct=document.getElementById('esEmiPct');
      esBank.value='City Bank Plc'; esBank.dispatchEvent(new window.Event('change'));
      esPct.value='5'; esPct.dispatchEvent(new window.Event('input'));
      const esInst=document.querySelector('#esPayBox .sp-row[data-m="Installment"] input');
      const esAutoOk = esInst.value==='21058.92';
      const esDisc=document.getElementById('esDiscount');
      esDisc.value='1058.92'; esDisc.dispatchEvent(new window.Event('input'));
      const esFollowOk = esInst.value==='20000';
      esInst.value='12000'; esInst.dispatchEvent(new window.Event('input'));
      const esPrice=document.getElementById('esPrice');
      esPrice.value='21056.11'; esPrice.dispatchEvent(new window.Event('input'));
      const esManualOk = esInst.value==='12000';
      return autoOk && pctOk && splitOk && manualOk && esAutoOk && esFollowOk && esManualOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());

  check('EMI months field + remarks, Card Sale exact (v4.32)', (() => {
    try {
      const lab=window.eval('installmentLabel'), mo=window.eval('emiMonthsFromPayment'),
            rem=window.eval('installmentRemarks'), cardParts=window.eval('cardParts'),
            tally=window.eval('tallyLedgerName'), parseParts=window.eval('parseBreakdownParts');
      const pay='Installment (City Bank Plc EMI 5%, 12 months) ৳21058.92';
      const helpersOk = lab('City Bank Plc',5,12)==='City Bank Plc EMI 5%, 12 months'
        && lab('City Bank Plc',5,0)==='City Bank Plc EMI 5%' && mo(pay)===12
        && rem(pay)==='Installment (City Bank Plc EMI 5%, 12 months)'
        && tally('Installment (City Bank Plc EMI 5%, 12 months)')==='City Bank Plc';
      const cp=cardParts(pay,21058.92);
      const tick=parseParts('EMI City Bank Plc-21058.92');
      const cardOk = cp.length===1 && cp[0].name==='EMI City Bank Plc' && cp[0].amount===21058.92
        && tick.length===1 && tick[0].name==='EMI City Bank Plc' && tick[0].amount===21058.92;
      const emiBank=document.getElementById('saleEmiBank'), emiPct=document.getElementById('saleEmiPct'),
            emiMo=document.getElementById('saleEmiMonths');
      const fieldsOk = !!emiMo && !!document.getElementById('esEmiMonths');
      emiBank.value='City Bank Plc'; emiBank.dispatchEvent(new window.Event('change'));
      emiMo.value='12'; emiPct.value='5'; emiPct.dispatchEvent(new window.Event('input'));
      const newOk = emiMo.disabled===false && /Installment \(City Bank Plc EMI 5%, 12 months\)/.test(window.eval('getSalePaymentMethod()'));
      window.eval("state.sales=[{id:'es-emi2',customer:'',phone:'',date:'2026-12-26',name:'vivo Test',variant:'4/64GB',imei:'',qty:1,unitPrice:20056.11,discount:-1002.81,discountType:'',promoAmount:0,promoCompany:'',payment:'Installment (City Bank Plc EMI 5%, 12 months) ৳21058.92',total:21058.92,voided:false}]; editSale('es-emi2');");
      const esMo=document.getElementById('esEmiMonths');
      const esOk = esMo.value==='12' && esMo.disabled===false
        && window.eval('esReadPay()')[0].m==='Installment (City Bank Plc EMI 5%, 12 months)';
      return helpersOk && cardOk && fieldsOk && newOk && esOk;
    } catch(e){ console.log(e); return false; }
  })());

  check('EMI save: extra is not discount (v4.33)', (() => {
    try {
      // Screenshot case: MRP 20056.11 + EMI 5% = payable 21058.92, discount 0.
      // Stored/RPC discount must stay 0 (real discount), never -1002.81.
      const noNegative = !/discount: r2\(c\.discount \+ \(c\.promo \|\| 0\) - emiAmountFor/.test(html)
        && !/discount: r2\(discount - emiAmount\)/.test(html)
        && !/Number\(x\.discount \|\| 0\) \+ \(legacyPromoType \? 0 : emiAmount\)/.test(html);
      const rpcOk = /p_items: cart\.map\(c => \(\{ product_id: c\.productId, quantity: c\.qty, discount: r2\(c\.discount \+ \(c\.promo \|\| 0\)\) \}\)\)/.test(html)
        && /p_paid_amount: t\.emi > 0 \? Math\.min\(paid, r2\(t\.gross - t\.disc - t\.promo\)\) : paid/.test(html)
        && /paid_amount: linePaid/.test(html);
      const editOk = /discount: r2\(discount\), promo_amount: promo/.test(html);
      const rowsFn = window.eval('expenseReportRows');
      const pay='Installment (City Bank Plc EMI 5%, 12 months) ৳21058.92';
      const r0=rowsFn([],[{branch_id:'b1',quantity:1,unit_price:20056.11,discount:0,discount_type:'',promo_amount:0,payment_method:pay,created_at:'2026-12-26T12:00:00+06:00'}]);
      const r1=rowsFn([],[{branch_id:'b1',quantity:1,unit_price:20056.11,discount:500,discount_type:'Reference (X)',promo_amount:0,payment_method:pay,created_at:'2026-12-26T12:00:00+06:00'}]);
      const expOk = r0.length===0 && r1.length===1 && r1[0].discount===500 && r1[0].promo===0;
      return noNegative && rpcOk && editOk && expOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());

  check('left sidebar Sanguine brand logo+name+version + shortcut icon (v4.57)', (() => {
    const sb=document.querySelector('.sidebar .side-brand');
    const ok = !!sb && !!sb.querySelector('.sidelogo')
      && /Sanguine Brandshop Cafe/.test(sb.textContent)
      && /Sales System/.test(sb.textContent)
      && /Version 4.60/.test(sb.textContent)
      && sb.compareDocumentPosition(document.querySelector('.sidebar .tabs')) & 4;
    const icons=[...document.querySelectorAll('link[rel~="icon"]')].map(l=>l.getAttribute('href')||'');
    const iconOk = icons.some(h=>h.includes('brandshop-icon.svg')) && !icons.some(h=>h.startsWith('data:'));
    const manOk = /manifest\.webmanifest\?v=4.60/.test(html) && /Sanguine Cafe/.test(html) && !/SeaWave/.test(html) && /sanguine-icon\.svg\?v=4.60/.test(html);
    return ok && iconOk && manOk;
  })());

  check('Sanguine splash white Tally-style big center logo exactly 2s PC+mobile + exact credit (v4.57)', (()=>{const m=html.match(/<div id="sanguineSplash"[\s\S]*?<\/div><\/div>/);const seg=m?m[0]:'';return /sp-logo[^>]*sanguine-icon\.svg\?v=4.60/.test(seg) && /Sanguine Brandshop Cafe/.test(seg) && /sp-bar/.test(seg) && seg.includes('<div class="sp-credit">Design by Safayth Hossen Bulbul</div>') && /@media print\{#sanguineSplash\{display:none/.test(html) && html.includes('var minMs=2000;') && html.includes('setTimeout(hide,2000);') && !html.includes('?2200:5500') && (html.match(/spAutoHide \.25s ease 2s forwards/g)||[]).length>=3 && /#sanguineSplash\{[^}]*background:#ffffff/.test(html) && /#sanguineSplash \.sp-logo\{width:min\(52vw,230px\);height:min\(52vw,230px\)/.test(html) && html.includes('hideAfterMin') && !html.includes('reduce?600:2200');})());

  check('category tabs Mobile/Accessories + price low-high (v4.37)', (() => {
    try {
      const branchEl=document.getElementById('branch');
      branchEl.innerHTML='<option>Sheba Smartphone Cafe</option><option>Sheba Warehouse</option>';
      branchEl.value='Sheba Smartphone Cafe';
      window.eval(`state.products=[
        {id:'m2',branch:'Sheba Smartphone Cafe',name:'Galaxy A08',brand:'Samsung',category:'Mobile',variant:'4/64GB',color:'',imei:'111',cost:26000,price:27899,qty:1},
        {id:'m1',branch:'Sheba Smartphone Cafe',name:'Nokia 105',brand:'Nokia',category:'Mobile',variant:'',color:'',imei:'222',cost:1500,price:1850,qty:1},
        {id:'a2',branch:'Sheba Smartphone Cafe',name:'Enco Buds3 Pro',brand:'Oppo',category:'Accessory',variant:'',color:'',imei:'',cost:3380,price:3499,qty:3},
        {id:'a1',branch:'Sheba Smartphone Cafe',name:'Samsung 25W Charger',brand:'Samsung',category:'Accessories',variant:'',color:'',imei:'',cost:900,price:1200,qty:5},
        {id:'o1',branch:'Sheba Smartphone Cafe',name:'Phone Cover',brand:'Other',category:'Other',variant:'',color:'',imei:'',cost:200,price:350,qty:2},
        {id:'w1',branch:'Sheba Warehouse',name:'vivo Y05e',brand:'Vivo',category:'Mobile',variant:'4/64GB',color:'',imei:'333',cost:16000,price:17999,qty:1}
      ]; saleCategoryTab='Mobile'; productCategoryTab='Mobile';`);
      window.eval('updateSelects(); renderProducts();');
      const saleOpts=[...document.getElementById('saleProduct').options].map(o=>o.value).filter(Boolean);
      const saleTabs=document.getElementById('saleCatTabs').textContent;
      const prodText1=document.getElementById('productsTable').textContent;
      const mobileOk = JSON.stringify(saleOpts)===JSON.stringify(['m1','m2'])
        && /Mobile/.test(saleTabs) && /Accessories/.test(saleTabs) && /2 pcs/.test(saleTabs) && /10 pcs/.test(saleTabs)
        && prodText1.indexOf('Nokia 105') < prodText1.indexOf('Galaxy A08')
        && !/Charger/.test(prodText1);
      window.eval("setSaleCategory('Accessories'); setProductCategory('Accessories');");
      const accOpts=[...document.getElementById('saleProduct').options].map(o=>o.value).filter(Boolean);
      const prodText2=document.getElementById('productsTable').textContent;
      const accOk = JSON.stringify(accOpts)===JSON.stringify(['o1','a1','a2'])
        && prodText2.indexOf('Phone Cover') < prodText2.indexOf('Samsung 25W Charger')
        && prodText2.indexOf('Samsung 25W Charger') < prodText2.indexOf('Enco Buds3 Pro')
        && !/Nokia 105/.test(prodText2);
      // search respects tab + price sort; hint when found in other tab
      window.eval("setSaleCategory('Mobile');");
      const search=document.getElementById('saleSearch');
      search.value='charger'; search.dispatchEvent(new window.Event('input'));
      const hintOk=/Nothing found in Mobile/.test(document.getElementById('saleSearchResults').textContent);
      search.value=''; search.dispatchEvent(new window.Event('input'));
      // warehouse branch also tabbed + sorted
      branchEl.value='Sheba Warehouse';
      window.eval('updateSelects();');
      const whOpts=[...document.getElementById('saleProduct').options].map(o=>o.value).filter(Boolean);
      const whOk=JSON.stringify(whOpts)===JSON.stringify(['w1']);
      branchEl.value='Sheba Smartphone Cafe';
      window.eval("saleCategoryTab='Mobile'; productCategoryTab='Mobile'; updateSelects(); renderProducts();");
      return mobileOk && accOk && hintOk && whOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('v4.39 Quantity niche 3 line Discount/Promo/EMI (New+Edit)', (() => {
    try {
      const lines=[...document.querySelectorAll('.dpe-lines')];
      if(lines.length!==2) return false;
      const labels=lines.map(g=>[...g.querySelectorAll('.dpe-line > .lbl')].map(e=>e.textContent.trim()));
      const orderOk=labels.every(l=>l.length===3 && /^Discount/.test(l[0]) && /^Promo/.test(l[1]) && /^EMI/.test(l[2]));
      const qty=document.getElementById('saleQty');
      const pos=qty.compareDocumentPosition(lines[0]);
      const qtyBefore=!!(pos & window.Node.DOCUMENT_POSITION_FOLLOWING);
      const ids=['saleDiscount','salePromoAmount','saleEmiBank','saleEmiPct','saleEmiMonths','esDiscount','esPromoAmount','esEmiBank','esEmiPct','esEmiMonths'];
      const once=ids.every(id=>document.querySelectorAll('#'+id).length===1);
      const emiBanks=[...document.getElementById('saleEmiBank').options].map(o=>o.textContent);
      return orderOk && qtyBefore && once && emiBanks.includes('City Bank Plc') && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('PWA installable: Install App button + beforeinstallprompt + versioned sw.js (v4.57)', !!document.getElementById('installAppBtn') && /beforeinstallprompt/.test(html) && /serviceWorker\.register\('sw\.js\?v=4\.60'\)/.test(html) && /Version 4.60/.test(html));
  check('icon white bg smaller padding logo bigger + manifest/favicon/apple/splash consistent (v4.57)', (()=>{try{const fs2=require('fs');const icon=fs2.readFileSync(__dirname+'/sanguine-icon.svg','utf8');const mask=fs2.readFileSync(__dirname+'/sanguine-icon-maskable.svg','utf8');const man=JSON.parse(fs2.readFileSync(__dirname+'/manifest.webmanifest','utf8'));return icon.includes('fill="#fff7ed"')&&mask.includes('fill="#fff7ed"')&&man.background_color==='#ffffff'&&man.theme_color==='#5b103f'&&man.display==='standalone'&&man.icons.every(i=>i.src.includes('?v=4.60'))&&man.icons.some(i=>i.purpose==='maskable')&&/rel="apple-touch-icon" href="brandshop-icon\.svg\?v=4.60"/.test(html)&&/name="theme-color" content="#5b103f"/.test(html);}catch(e){console.log(e);return false;}})());

  check('logo top-left ring artifact removed white everywhere splash/icon/header/login/sidebar (v4.57)', (()=>{try{const fs2=require('fs');const icon=fs2.readFileSync(__dirname+'/sanguine-icon.svg','utf8');const mask=fs2.readFileSync(__dirname+'/sanguine-icon-maskable.svg','utf8');const fav=fs2.readFileSync(__dirname+'/icon.svg','utf8');const surfaces=(html.match(/sanguine-icon\.svg\?v=4.60/g)||[]).length;return icon.includes('Brandshop logo Option 2')&&mask.includes('Brandshop logo Option 2 maskable')&&fav.includes('Brandshop logo Option 2')&&icon===fav&&surfaces>=5&&/sp-logo[^>]*sanguine-icon\.svg\?v=4.60/.test(html)&&/brandlogo[^>]*sanguine-icon\.svg\?v=4.60/.test(html)&&/loginlogo[^>]*sanguine-icon\.svg\?v=4.60/.test(html)&&/sidelogo[^>]*sanguine-icon\.svg\?v=4.60/.test(html)&&/#sanguineSplash \.sp-logo\{width:min\(52vw,230px\)/.test(html);}catch(e){console.log(e);return false;}})());
  check('force update: blocking New version available screen, Update Now only, unsaved-form warning + grace, offline no false block (v4.57)', (() => {
    try {
      const headerBtn=document.getElementById('checkUpdateBtn');
      const sideBtn=document.getElementById('checkUpdateBtnSide');
      const banner=document.getElementById('updateBanner');
      const title=document.getElementById('updateBannerTitle');
      const nowBtn=document.getElementById('updateNowBtn');
      const laterBtn=document.getElementById('updateLaterBtn');
      const inHeader=!!headerBtn && !!headerBtn.closest('header') && /Check for Update/.test(headerBtn.textContent);
      const inSidebar=!!sideBtn && !!sideBtn.closest('.sidebar') && /Check for Update/.test(sideBtn.textContent)
        && /Version 4.60/.test(document.querySelector('.sidebar .side-update')?.textContent||'');
      const bannerOk=!!banner && banner.classList.contains('hidden')
        && title.textContent.trim()==='New version available'
        && /Update Now/.test(nowBtn.textContent) && !!laterBtn
        && /saved data and login will stay/.test(banner.textContent);
      const logicOk=!!window.__cafeUpdate && window.__cafeUpdate.current==='4.60'
        && window.__cafeUpdate.isNewer('4.61','4.60')===true
        && window.__cafeUpdate.isNewer('4.60','4.60')===false
        && window.__cafeUpdate.isNewer('4.60','4.60')===false
        && window.__cafeUpdate.isNewer('5.0','4.60')===true;
      const codeOk=/reg\.update\(\)/.test(html) && /updatefound/.test(html)
        && /SKIP_WAITING/.test(html) && /controllerchange/.test(html)
        && /You are up to date/.test(html) && /Version 4.60/.test(html);
      // Close button hides the info banner (click works, no reload)
      banner.classList.remove('hidden'); laterBtn.click();
      const laterOk=banner.classList.contains('hidden') && /Close/.test(laterBtn.textContent);
      // v4.56 FORCE UPDATE: blocking screen, no Later/Close escape
      const force=document.getElementById('forceUpdate');
      const forceTitle=document.getElementById('forceUpdateTitle');
      const forceNow=document.getElementById('forceUpdateNowBtn');
      const forceSave=document.getElementById('forceSaveFirstBtn');
      const forceWarn=document.getElementById('forceUpdateWarn');
      const startsHidden=!!force && force.classList.contains('hidden')
        && forceTitle.textContent.trim()==='New version available'
        && /Update Now/.test(forceNow.textContent)
        && !/Later|Close/.test(force.textContent)
        && /Design by Safayth Hossen Bulbul/.test(force.textContent)
        && window.__cafeUpdate.isBlocked()===false;
      // Unsaved form -> warning + Save my work first shown, app blocked
      window.__cafeUpdate.setDirty(true);
      window.__cafeUpdate.showForce('4.58');
      const blockedOk=window.__cafeUpdate.isBlocked()===true
        && document.body.classList.contains('force-update-open')
        && /Version 4.58 is ready/.test(document.getElementById('forceUpdateSub').textContent)
        && /saved data and login will stay/.test(force.textContent)
        && !forceWarn.classList.contains('hidden') && /unsaved form/.test(forceWarn.textContent)
        && !forceSave.classList.contains('hidden');
      // Escape cannot dismiss the block
      document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      const escOk=window.__cafeUpdate.isBlocked()===true;
      // Save-my-work-first grace: block lifts, banner warns it returns
      forceSave.click();
      const graceOk=window.__cafeUpdate.isBlocked()===false
        && !banner.classList.contains('hidden')
        && /come back in 2 minutes/.test(banner.textContent);
      banner.classList.add('hidden');
      window.__cafeUpdate.setDirty(false);
      const forceCodeOk=/navigator\.onLine===false/.test(html) && /no false block/.test(html)
        && /2\*60\*1000/.test(html) && /force-update-open/.test(html)
        && /You are offline/.test(html);
      return inHeader && inSidebar && bannerOk && logicOk && codeOk && laterOk
        && startsHidden && blockedOk && escOk && graceOk && forceCodeOk;
    } catch(e){ console.log(e); return false; }
  })());
  check('Edit discount 499 not in payment total: Card=payable saves (v4.57)', (() => {
    try {
      // Afia screenshot 2026-12-27: MRP 15,599, discount 499, payable
      // 15,100, Card (EBL Pos) 15,100 — entered must be 15,100, not 15,599.
      window.eval(`state.sales=[{id:'es1',branch:'Sheba Smartphone Cafe',name:'Test Phone',variant:'',imei:'',qty:1,unitPrice:15599,discount:499,discountType:'Reference (X)',promoAmount:0,promoCompany:'',payment:'Cash ৳499 + Card (EBL Pos) ৳15100',customer:'',phone:'',date:'2026-12-27',voided:false,invoiceId:null,total:15100}];`);
      window.eval("editSale('es1');");
      const val=m=>{const r=document.querySelector('#esPayBox .sp-row[data-m="'+m+'"] input');return r?r.value:'?';};
      const info1=document.getElementById('esPayInfo').textContent;
      const openOk = (val('Cash')===''||val('Cash')==='0') && val('Card')==='15100'
        && /fully paid/.test(info1) && /Card \(EBL Pos\)/.test(info1)
        && document.getElementById('esTotal').value.includes('15,100');
      // Discount added inside Edit: start no discount, Cash 499 + Card
      // 15,100 = MRP 15,599 fully paid; typing discount 499 must drop
      // Cash to 0 and leave Card = payable 15,100 (save-ready).
      window.eval(`state.sales=[{id:'es2',branch:'Sheba Smartphone Cafe',name:'Test Phone',variant:'',imei:'',qty:1,unitPrice:15599,discount:0,discountType:'',promoAmount:0,promoCompany:'',payment:'Cash ৳499 + Card (EBL Pos) ৳15100',customer:'',phone:'',date:'2026-12-27',voided:false,invoiceId:null,total:15599}];`);
      window.eval("editSale('es2');");
      const beforeOk = val('Cash')==='499' && val('Card')==='15100';
      const disc=document.getElementById('esDiscount'); disc.value='499';
      disc.dispatchEvent(new window.Event('input'));
      const info2=document.getElementById('esPayInfo').textContent;
      const afterOk = (val('Cash')===''||val('Cash')==='0') && val('Card')==='15100'
        && /fully paid/.test(info2) && !/more than payable/.test(info2);
      // Single Card sale + discount in Edit: Card drops to payable.
      window.eval(`state.sales=[{id:'es3',branch:'Sheba Smartphone Cafe',name:'Test Phone',variant:'',imei:'',qty:1,unitPrice:15599,discount:0,discountType:'',promoAmount:0,promoCompany:'',payment:'Card (EBL Pos) ৳15599',customer:'',phone:'',date:'2026-12-27',voided:false,invoiceId:null,total:15599}];`);
      window.eval("editSale('es3');");
      disc.value='499'; disc.dispatchEvent(new window.Event('input'));
      const singleOk = val('Card')==='15100' && /fully paid/.test(document.getElementById('esPayInfo').textContent);
      // Genuine excess still warns with breakdown naming every amount.
      const cashInp=document.querySelector('#esPayBox .sp-row[data-m="Cash"] input');
      cashInp.value='499'; cashInp.dispatchEvent(new window.Event('input'));
      const warn=document.getElementById('esPayInfo').textContent;
      const warnOk=/Cash/.test(warn)&&/499/.test(warn)&&/more than payable/.test(warn)&&/discount is not collected money/.test(warn);
      document.getElementById('editSaleModal').classList.add('hidden');
      return openOk && beforeOk && afterOk && singleOk && warnOk && /Version 4.60/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('hang fix: splash hides heavy bg + CSS auto-hide, xlsx defer, intervals gated, update check delayed (v4.57)', (() => {
    try {
      const sw=require('fs').readFileSync(__dirname+'/sw.js','utf8');
      return /html\.splashing #bgArt/.test(html) && /spAutoHide/.test(html)
        && /classList\.add\('splashing'\)/.test(html)
        && /<script defer src="https:\/\/cdn\.jsdelivr\.net\/npm\/xlsx/.test(html)
        && /media="print" onload=/.test(html)
        && /_fillSig/.test(html) && /_filterSig/.test(html) && /_syncRepSig/.test(html)
        && /checkForUpdate\(false\); \},3000\)/.test(html)
        && /AbortController/.test(html)
        && /sanguine-shell-v4\.60/.test(sw) && /update-check/.test(sw) && /cache-first/.test(sw)
        && /Version 4\.60/.test(html) && !/Version 4\.59/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('PC-light hang fix: wide-screen canvas/blur/animation off, splash max, CDN after splash, versioned SW bypass (v4.57)', (() => {
    try {
      const sw=require('fs').readFileSync(__dirname+'/sw.js','utf8');
      const splashAt=html.indexOf('id="sanguineSplash"'), cdnAt=html.indexOf('supabase-js@2'), mainAt=html.indexOf('SUPABASE CONFIG');
      return /@media\(min-width:901px\)/.test(html)
        && /#bgArt,#bgNames,#rainBg,#snowBurst\{display:none!important\}/.test(html)
        && /header\{backdrop-filter:none!important/.test(html)
        && !/content-visibility:hidden/.test(html)
        && html.includes('setTimeout(hide,2000);')
        && splashAt>0 && splashAt<cdnAt && cdnAt<mainAt
        && /return; \/\/ v4\.55 mobile-light: no bubble\/bomb/.test(html)
        && /setInterval\(fillModelSelects, 6000\)/.test(html) && /pcLight\?\{childList:true,subtree:true\}/.test(html)
        && /serviceWorker\.register\('sw\.js\?v=4\.60'\)/.test(html)
        && /location\.replace\(location\.pathname\+'\?v='\+\(remoteVersion\|\|CURRENT_VERSION\)\+'-'\+Date\.now\(\)\)/.test(html)
        && /sanguine-shell-v4\.60/.test(sw) && /searchParams\.has\('v'\)/.test(sw)
        && /Version 4\.60/.test(html) && !/Version 4\.59/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('loading fix: timeouts+retry, render-first, update anti-loop, SW page timeout (v4.57)', (() => {
    try {
      const sw=require('fs').readFileSync(__dirname+'/sw.js','utf8');
      const retryBtn=document.getElementById('retryLoadBtn');
      return /function withTimeout/.test(html) && /queryWithTimeout/.test(html)
        && /abortSignal/.test(html) && /timed out — check your internet/.test(html)
        && !!retryBtn && /showRetryLoad/.test(html) && /Loading .* data/.test(html)
        && /render\(\); \/\/ stock\/sale form usable at once/.test(html)
        && /cafeUpdateAttempt/.test(html) && /cafeUpdateCleared/.test(html)
        && /unregister/.test(html) && /clearAndGo/.test(html)
        && !/content-visibility:hidden/.test(html)
        && /spAutoHide \.25s ease 2s forwards/.test(html)
        && /page fetch timeout/.test(sw) && /4500/.test(sw)
        && /sanguine-shell-v4\.60/.test(sw) && /Version 4\.60/.test(html) && !/Version 4\.59/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('mobile-light loading: no canvas/blur on phones, exactly 2s splash PC+mobile, slow intervals, fast timeouts (v4.57)', (() => {
    try {
      const sw=require('fs').readFileSync(__dirname+'/sw.js','utf8');
      return /@media\(max-width:900px\)\{[^}]*#bgArt,#bgNames,#rainBg,#snowBurst\{display:none!important\}/.test(html)
        && /var minMs=2000;/.test(html) && /setTimeout\(hide,2000\);/.test(html) && !/\?2200:5500/.test(html)
        && (html.match(/spAutoHide \.25s ease 2s forwards/g)||[]).length>=3
        && /var pcLight=true; \/\/ v4\.55 mobile-light/.test(html)
        && /window\.__snowBurst=function\(\)\{return 0;\}; return; \/\/ v4\.55 mobile-light/.test(html)
        && /setInterval\(fillModelSelects, 6000\)/.test(html)
        && /setInterval\(filterSellModels, 6000\)/.test(html)
        && /setInterval\(syncManagerReports, 10000\)/.test(html)
        && /history loading/.test(html)
        && /lifetime MRP total loads last/.test(html)
        && /checkForUpdate\(false\); \},3000\)/.test(html)
        && /page fetch timeout'\)\), 4500/.test(sw)
        && /sanguine-shell-v4\.60/.test(sw)
        && /Version 4\.60/.test(html) && !/Version 4\.59/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('phone Update Now tap: anchor link ?v=next, splash pointer-events none, banner/force above splash, big tap target, fallback link (v4.57)', (() => {
    try {
      const forceNow=document.getElementById('forceUpdateNowBtn');
      const bannerNow=document.getElementById('updateNowBtn');
      const fallback=document.getElementById('forceUpdateFallback');
      const anchorsOk=forceNow.tagName==='A' && bannerNow.tagName==='A' && !!fallback && fallback.tagName==='A'
        && /\?v=/.test(forceNow.getAttribute('href')||'')
        && /\?v=/.test(bannerNow.getAttribute('href')||'')
        && /Tap here if Update Now does not work/.test(fallback.textContent);
      // showForce points every link at the detected new version
      window.__cafeUpdate.setDirty(false);
      window.__cafeUpdate.showForce('4.58');
      const hrefOk=/\?v=4\.58-/.test(forceNow.getAttribute('href')||'')
        && /\?v=4\.58-/.test(fallback.getAttribute('href')||'')
        && window.__cafeUpdate.isBlocked()===true;
      const cssOk=/#sanguineSplash\{[^}]*pointer-events:none/.test(html)
        && /#updateBanner\{[^}]*z-index:100002/.test(html)
        && /#forceUpdate\{[^}]*z-index:100003[^}]*overflow-y:auto/.test(html)
        && /#forceUpdateNowBtn\{[^}]*min-height:60px[^}]*touch-action:manipulation/.test(html)
        && /#updateNowBtn\{[^}]*min-height:52px[^}]*touch-action:manipulation/.test(html)
        && /env\(safe-area-inset-bottom/.test(html);
      return anchorsOk && hrefOk && cssOk && /Version 4.60/.test(html) && !/Version 4.55/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('Brandshop logo Option 2 + orange/plum theme everywhere, 2s splash (v4.57)', (() => {
    try {
      const fs=require('fs');
      const icon=fs.readFileSync(__dirname+'/sanguine-icon.svg','utf8');
      const mask=fs.readFileSync(__dirname+'/sanguine-icon-maskable.svg','utf8');
      const man=fs.readFileSync(__dirname+'/manifest.webmanifest','utf8');
      return icon.includes('Brandshop logo Option 2 coffee bean phone signal')
        && mask.includes('Brandshop logo Option 2 maskable')
        && (html.match(/sanguine-icon\.svg\?v=4\.60/g)||[]).length>=5
        && html.includes('--plum:#701a4d') && html.includes('linear-gradient(135deg,#701a4d,#c2410c)')
        && html.includes('#260f20') && html.includes('body.dark .day-island')
        && /var minMs=2000;/.test(html) && /spAutoHide \.25s ease 2s forwards/.test(html)
        && man.includes('#5b103f') && man.includes('brandshop-icon.svg?v=4.60')
        && /Version 4\.60/.test(html) && !/Version 4\.59/.test(html);
    } catch(e){ console.log(e); return false; }
  })());
  check('phone update prompt: tiny version.json check at 3s + new icon URL + sw/manifest synced (v4.60)', (() => {
    try {
      const fs=require('fs');
      const sw=fs.readFileSync(__dirname+'/sw.js','utf8');
      const man=fs.readFileSync(__dirname+'/manifest.webmanifest','utf8');
      const ver=JSON.parse(fs.readFileSync(__dirname+'/version.json','utf8'));
      const icon=fs.readFileSync(__dirname+'/brandshop-icon.svg','utf8');
      return ver.version==='4.60'
        && html.includes("timed('version.json?update-check='")
        && (html.match(/checkForUpdate\(false\); \},3000\)/g)||[]).length>=2
        && html.includes("addEventListener('pageshow'")
        && html.includes('brandshop-icon.svg?v=4.60')
        && man.includes('brandshop-icon.svg?v=4.60') && man.includes('brandshop-icon-maskable.svg?v=4.60') && man.includes('"version": "4.60"')
        && sw.includes('sanguine-shell-v4.60') && sw.includes("endsWith('/version.json')")
        && icon.includes('Brandshop logo Option 2')
        && window.__cafeUpdate.current==='4.60' && window.__cafeUpdate.isNewer('4.61','4.60')===true;
    } catch(e){ console.log(e); return false; }
  })());
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('SMOKE CRASH:', e); process.exit(1); });
