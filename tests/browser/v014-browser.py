"""SiteBid v014 browser tests (headless Chrome via Playwright, phone width 390px).
Usage: python3 tests/browser/v014-browser.py <dist-url> <screenshot-dir>
Checks the trade-first pitch, note prompts, grouped preview, Client view, EN/ES/PT, signature removal,
loading an old saved job that has a signature, autosave and resume, custom-line labels, and update checks.
"""
import json, sys, time, re

def tall_shot(page, path):
    """Phone-width screenshot of the whole screen: the viewport grows to the page height so fixed bars stay at the bottom."""
    h = page.evaluate('() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)')
    page.set_viewport_size({'width': 390, 'height': min(max(h, 844), 6000)})
    page.evaluate('() => window.scrollTo(0, 0)')
    page.wait_for_timeout(200)
    page.screenshot(path=path)
    page.set_viewport_size({'width': 390, 'height': 844})
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4188/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(detail)) if detail and not cond else ''))

def room(i, base, label, qty):
    return {'instanceId': i, 'baseType': base, 'label': label, 'qty': {i + '::' + k: v for k, v in qty.items()},
            'priceOverride': {}, 'subOverride': {}, 'itemNotes': {}, 'itemInternalNotes': {}, 'custom': []}

kitchen = room('k1', 'kitchen', 'Kitchen', {'k-wire-interior': 1, 'k-move-plumbing-int': 1, 'k-drywall-100': 20, 'k-microwave': 1})
kitchen['itemNotes']['k1::k-wire-interior'] = 'Kitchen circuit trips when the microwave runs.'
kitchen['itemInternalNotes']['k1::k-wire-interior'] = 'INTERNAL-ONLY sub is Joe'
kitchen['subOverride']['k1::k-wire-interior'] = 123.45
kitchen['custom'] = [{'name': 'Install new A/C register', 'unit': 'each', 'cost': 90, 'sub': 40, 'material': False, 'group': 'Framing, Drywall, Mechanical & Doors'}]
kitchen['qty']['k1::custom::0'] = 1
bath = room('b1', 'bathroom', 'Bathroom', {'b-wire-interior': 1, 'b-toilet-connect': 1})
bath['itemNotes']['b1::b-toilet-connect'] = 'Toilet shutoff valve leaks.'
OLD_JOB = {
    'commissionPct': 10, 'client': {'name': 'Rosa Diaz', 'address': '9 Palm St', 'phone': '', 'email': '', 'date': '', 'consultant': ''},
    'mode': 'client', 'screen': 'review', 'jobId': 'quote_rosa_1', 'jobStatus': 'Quoted', 'discount': {'type': 'percent', 'value': 0},
    'discoveryAnswers': {}, 'discoveryStep': 0, 'landingSelection': {}, 'projectRooms': [kitchen, bath], 'activeInstanceId': 'k1',
    'wiz': {'queue': [], 'queueIndex': 0, 'stepIndex': 0, 'answers': {}}, 'project': {'schedule': [], 'invoices': [], 'payments': [], 'allowanceActuals': {}},
    'projectTab': 'schedule',
    'signatures': {'proposal': {'name': 'Signer Zed', 'total': 2000, 'at': '2026-12-01T10:00:00.000Z', 'image': 'data:image/png;base64,iVBORw0KGgo='}},
    'rev': 1, 'revisionLog': [{'rev': 1, 'reason': 'old', 'changes': []}], 'needsResign': True, 'sentAt': '2026-12-10T10:00:00.000Z',
}
INDEX = [{'id': 'quote_rosa_1', 'name': 'Rosa Diaz', 'address': '9 Palm St', 'total': 0, 'status': 'Quoted', 'savedAt': '2026-12-10T10:00:00.000Z'}]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto(URL)
    page.wait_for_selector('#mainArea')
    page.evaluate("""([idx, job]) => { localStorage.clear(); localStorage.setItem('quote-index', JSON.stringify(idx)); localStorage.setItem(job.jobId, JSON.stringify(job)); localStorage.setItem('sitebid-last-job', job.jobId); localStorage.setItem('sitebid-lang', 'en'); }""", [INDEX, OLD_JOB])
    page.reload()
    page.wait_for_selector('#pitchScreen', timeout=8000)

    # old signed job loads, unsigned, on the pitch
    check('old signed job opens on the Pitch view', page.locator('#btnPitchMode.active').count() == 1)
    check('no Sign or Revise button, no signed badge', page.locator('#btnSign, #btnRevision, #signedBadge').count() == 0)
    check('no nudge banner on an old sent job', page.locator('#nudgeBanner, .nudge-banner').count() == 0)
    check('no lock note and quantity controls are not disabled', page.locator('#lockNote, .is-locked').count() == 0)
    cards = page.locator('.trade-card')
    names = [cards.nth(i).locator('.trade-name').inner_text() for i in range(cards.count())]
    counts = [cards.nth(i).locator('.trade-count').inner_text() for i in range(cards.count())]
    check('trade grid shows trades with selected work in budget order', names == ['Drywall', 'Plumbing', 'Electrical', 'HVAC', 'Other'], names)
    check('problem counts per trade', counts == ['1 problem', '2 problems', '2 problems', '1 problem', '1 problem'], counts)
    check('Check for updates on the pitch', page.locator('#pitchCheckUpdates').is_visible())
    check('Share and Install controls still present', page.locator('#btnShare').count() == 1 and page.locator('#btnInstall').count() == 1)
    check('EN/ES/PT flag buttons present', page.locator('.lang-btn').count() == 3)
    page.screenshot(path=SHOTS + '/sitebid-v014-pitch-en.png')

    # trade detail with note prompts
    page.click('.trade-card[data-trade="Electrical"]')
    page.wait_for_selector('.problem-card')
    check('Electrical shows its problems across rooms', page.locator('.problem-card').count() == 2)
    metas = page.locator('.problem-meta').all_inner_texts()
    check('each problem shows room, quantity and unit, and line price', metas[0].startswith('Kitchen · 1 ') and '$' in metas[0] and metas[1].startswith('Bathroom · 1 '), metas)
    labels = page.locator('.problem-q').all_inner_texts()
    check('one prompt per trade on every line', labels == ['What is the electrical problem?'] * 2, labels)
    check('saved client note is prefilled', page.locator('.pitch-note').nth(0).input_value() == 'Kitchen circuit trips when the microwave runs.')
    check('internal note and sub cost hidden', 'INTERNAL-ONLY' not in page.content() and '123.45' not in page.locator('#pitchScreen').inner_text())
    page.locator('.pitch-note').nth(1).fill('No dedicated circuit for the bathroom heater.')
    page.locator('.pitch-note').nth(1).press('Enter')
    page.wait_for_timeout(1500)
    tall_shot(page, SHOTS + '/sitebid-v014-trade-detail-en.png')
    stored = page.evaluate("() => JSON.parse(localStorage.getItem('quote_rosa_1'))")
    check('note typed in the pitch autosaves as the client-visible line note', stored['projectRooms'][1]['itemNotes'].get('b1::b-wire-interior') == 'No dedicated circuit for the bathroom heater.')

    # grouped preview
    page.click('#pitchBack')
    page.click('#pitchPreviewBtn')
    page.wait_for_selector('.pv-trade')
    heads = page.locator('.pv-head span:first-child').all_inner_texts()
    check('preview grouped by trade in budget order', heads == ['Drywall', 'Plumbing', 'Electrical', 'HVAC', 'Other'], heads)
    pv = page.locator('#pitchScreen').inner_text()
    check('preview shows quoted notes', '“No dedicated circuit for the bathroom heater.”' in pv and '“Toilet shutoff valve leaks.”' in pv)
    check('preview shows trade subtotals', 'Electrical subtotal' in pv and 'Plumbing subtotal' in pv)
    grand = page.locator('#pitchGrand .pv-total span').nth(1).inner_text()
    bar = page.locator('#grandTotal').inner_text()
    check('preview grand total matches the quote grand total', grand == bar, (grand, bar))
    check('custom A/C register line placed under HVAC', 'Install new A/C register' in page.locator('.pv-trade[data-trade="HVAC"]').inner_text())
    check('no internal costs, margins or internal notes in preview', not re.search(r'INTERNAL-ONLY|123\.45|margin|commission|sub/unit', pv, re.I))
    check('preview says the quote is unsigned', 'Unsigned quote. No signature is collected.' in pv)
    check('signer name from the old signature is not shown', 'Signer Zed' not in page.content())
    tall_shot(page, SHOTS + '/sitebid-v014-preview-en.png')
    # photos at the end when Include photos is on
    page.evaluate("""() => { window.__sitebidPhotoCache = [{ id: 'ph-1', jobId: 'quote_rosa_1', lineKey: '', caption: 'Leaky valve', dataUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"60\"><rect width=\"120\" height=\"60\" fill=\"#B8431C\"/></svg>') }]; }""")
    page.check('#pitchIncludePhotos')
    page.wait_for_selector('#pitchPhotos')
    order_ok = page.evaluate("() => { const g = document.getElementById('pitchGrand'), ph = document.getElementById('pitchPhotos'); return !!(g && ph && (g.compareDocumentPosition(ph) & Node.DOCUMENT_POSITION_FOLLOWING)); }")
    check('photos appear at the end when Include photos is on', order_ok)
    page.uncheck('#pitchIncludePhotos')
    check('photos hidden when Include photos is off', page.locator('#pitchPhotos').count() == 0)
    proposal = page.evaluate('() => window.__sitebidProposalHtml()')
    check('room-by-room proposal still builds and carries no saved signature', 'Signer Zed' not in proposal and 'iVBORw0KGgo=' not in proposal and 'Kitchen' in proposal)

    # Client view beside Pitch, with note prompt on selected lines
    page.click('#btnClientMode')
    page.wait_for_selector('.item-row')
    check('Client view shows the room price list', page.locator('#catNav').is_visible() and page.locator('.item-row').count() > 5)
    btns = page.locator('.client-note-btn')
    check('selected lines have a note button in Client view', btns.count() >= 4, btns.count())
    msgs = []
    def on_dialog(d):
        msgs.append(d.message)
        d.accept('Outlet by the sink does not reset.')
    page.once('dialog', on_dialog)
    page.locator('.item-row.has-qty', has_text='Run wiring').locator('.client-note-btn').click()
    page.wait_for_timeout(300)
    check('Client view note uses the trade prompt', bool(msgs) and msgs[0].startswith('What is the electrical problem?'), msgs)
    check('Client view note saved and shown', 'Outlet by the sink does not reset.' in page.locator('#mainArea').inner_text())
    page.evaluate("() => { const r = [...document.querySelectorAll('.item-row.has-qty')].find(x => x.textContent.includes('Outlet by the sink')); const hdr = document.querySelector('header.brand').getBoundingClientRect().height; window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - hdr - 120); }")
    page.wait_for_timeout(200)
    page.screenshot(path=SHOTS + '/sitebid-v014-client-view-en.png')
    page.click('#btnInternalMode')
    check('Internal view still works', page.locator('.internal-meta').count() > 0)
    page.click('#btnPitchMode')
    check('Pitch reopens on the trade grid', page.locator('.trade-card').count() == 5)

    # Spanish and Portuguese
    page.click('.lang-btn[data-lang="es"]')
    page.wait_for_timeout(200)
    check('Spanish pitch', 'Qué hay que arreglar' in page.locator('#pitchScreen').inner_text() and page.locator('#btnPitchMode').inner_text() == 'Presentar')
    page.screenshot(path=SHOTS + '/sitebid-v014-pitch-es.png')
    page.click('.trade-card[data-trade="Plumbing"]')
    check('Spanish prompt', page.locator('.problem-q').first.inner_text() == '¿Cuál es el problema de plomería?')
    page.click('#pitchBack'); page.click('#pitchPreviewBtn')
    tall_shot(page, SHOTS + '/sitebid-v014-preview-es.png')
    page.click('.lang-btn[data-lang="pt"]')
    page.wait_for_timeout(200)
    check('Portuguese preview', 'Prévia da apresentação' in page.locator('#pitchScreen').inner_text() and 'Total geral' in page.locator('#pitchScreen').inner_text())
    tall_shot(page, SHOTS + '/sitebid-v014-preview-pt.png')
    page.click('#pitchBack')
    page.click('.trade-card[data-trade="Electrical"]')
    check('Portuguese prompt', page.locator('.problem-q').first.inner_text() == 'Qual é o problema elétrico?')
    tall_shot(page, SHOTS + '/sitebid-v014-trade-detail-pt.png')

    # custom-line form labels translated
    page.click('.lang-btn[data-lang="es"]')
    page.click('#btnClientMode')
    page.locator('.cx-open').first.click()
    form = page.locator('.cx-add').first.inner_text()
    check('custom-line form labels in Spanish', 'Partida' in form and 'Unidad' in form and 'Cant.' in form and 'Agregar línea' in form, form)
    page.click('.lang-btn[data-lang="pt"]')
    page.locator('.cx-open').first.click()
    form = page.locator('.cx-add').first.inner_text()
    check('custom-line form labels in Portuguese', 'Unidade' in form and 'Qtd.' in form and 'Adicionar linha' in form, form)
    page.click('.lang-btn[data-lang="en"]')
    page.click('#btnPitchMode')

    # resume after reload keeps the Pitch view and the notes
    page.wait_for_timeout(1200)
    page.reload()
    page.wait_for_selector('#pitchScreen')
    page.click('.trade-card[data-trade="Electrical"]')
    vals = [page.locator('.pitch-note').nth(i).input_value() for i in range(2)]
    check('resume after reload keeps notes and opens the Pitch', vals == ['Outlet by the sink does not reset.', 'No dedicated circuit for the bathroom heater.'], vals)
    saved = page.evaluate("() => JSON.parse(localStorage.getItem('quote_rosa_1'))")
    check('autosaved job is stamped v014 and keeps the Pitch view', saved.get('appVersion') == 'v014' and saved.get('mode') == 'pitch')

    # Duplicate drops the old signature
    page.evaluate('() => window.__sitebidDuplicate()')
    page.wait_for_timeout(800)
    dup = page.evaluate('() => window.__sitebidState()')
    check('Duplicate makes an unsigned draft', dup.get('signatures') is None and dup.get('jobStatus') == 'Draft' and len(dup['projectRooms']) == 2)

    # new job: price list, then Pitch empty state, then add a room switches to Client view
    page.evaluate("() => { localStorage.removeItem('sitebid-last-job'); }")
    page.goto(URL)
    page.wait_for_selector('#mainArea')
    page.evaluate("() => { const s = window.__sitebidState(); s.jobId = null; s.projectRooms = []; s.screen = 'landing'; s.mode = 'client'; s.client = {name:'',address:'',phone:'',email:'',date:'',consultant:''}; window.__sitebidRerender(); }")
    page.click('#btnPitchMode')
    check('Pitch with nothing selected says so', page.locator('#pitchEmpty').is_visible())
    page.click('#pitchGoClient')
    check('Open Client view returns to the price list', page.locator('#btnClientMode.active').count() == 1 and page.locator('#pitchScreen').count() == 0)

    # auto-update: on open and on return
    page.route('**/version.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'version': 'v999', 'sha': 'f' * 40, 'sha7': 'fffffff'})))
    page.evaluate("() => document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(500)
    check('update check on return shows Update now', page.locator('#updateBanner').is_visible() and page.locator('#btnUpdateNow').is_visible())
    page2 = ctx.new_page()
    page2.route('**/version.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'version': 'v999', 'sha': 'e' * 40})))
    page2.goto(URL)
    page2.wait_for_timeout(1200)
    check('update check on open shows the banner', page2.locator('#updateBanner').is_visible())
    page2.close()
    page.unroute('**/version.json')

    real = [e for e in errors if 'version.json' not in e and 'favicon' not in e]
    check('no page errors or console errors', not real, real[:5])
    browser.close()

passed = sum(1 for r in results if r[1]); failed = len(results) - passed
print('BROWSER RESULT: %d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
