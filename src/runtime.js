import { CATALOG } from './data/catalog.js';
import { DISCOVERY_QUESTIONS, PROJECT_TYPES, LANDING_SECTIONS, PHONE_TILE_LIMIT, sectionRows } from './data/questions.js';
import { loadedTypes } from './data/scopes/registry.js';
import { WIZARDS } from './data/wizards.js';
import { COMPANY, migrateBrand, contactSubHtml, wordmarkHtml } from './company.js';
import * as P from './pricing.js';
import { storageSet, storageGet, storageDelete, safeGet as storageSafeGet, keepMarginOn as storageKeepMargin, writeKeepMargin, decodeStored } from './storage.js';
import { fillCompanyChrome, applyContrast, storedContrast, injectPdfTheme } from './chrome.js';
import { t, phrase, withDocLang, docLangSelect, bindDocLang, selectedDocLang, applyDom, initLang, setLang, onLangChange, getLang } from './i18n/index.js';
import { buildShare, deliverShare } from './pwa-actions.js';
import { pricesLocked } from './signature.js';
import { dropBlanketFees } from './data/permit-overlap.js';
import { formatUsd } from './pricing.js';

/* =================================================================
   JOB STATUS LIFECYCLE
   Draft/Quoted -> Sold or Not Sold -> (once work starts) In Production
   -> Warranty -> Closed. "Won"/"Lost" are legacy values from before this
   lifecycle existed; migrateStatus() maps them forward on read so no
   saved job's status is ever lost or shown as broken.
================================================================= */
const JOB_STATUSES = ['Draft','Quoted','Sold','In Production','Warranty','Closed','Not Sold'];
const SOLD_BUCKET_STATUSES = ['Sold','In Production','Warranty','Closed'];
const PROJECT_UNLOCKED_STATUSES = ['In Production','Warranty','Closed'];

// Categories for money paid OUT to vendors/subs — mirrors how a job is priced
// (demo, framing, drywall, materials, etc.) so the payment log breaks down
// the same way the quote does.
const PAYMENT_CATEGORIES = [
  'Design & Permitting','Demo & Prep','Framing & Structural','Concrete',
  'Plumbing','Electrical','HVAC','Drywall','Cabinetry & Countertops',
  'Tile & Flooring','Painting & Finishes','Materials / Allowances','Other',
];
function migrateStatus(status){
  if(status==='Won') return 'Sold';
  if(status==='Lost') return 'Not Sold';
  return status || 'Draft';
}
function statusSlug(s){ return String(s||'Draft').replace(/\s+/g,''); }

/* =================================================================
   STATE
================================================================= */
function emptyProjectData(){
  return { schedule:[], invoices:[], payments:[], allowanceActuals:{} };
}
function ensureProjectData(){
  if(!state.project) state.project = emptyProjectData();
  if(!Array.isArray(state.project.schedule)) state.project.schedule = [];
  if(!Array.isArray(state.project.invoices)) state.project.invoices = [];
  if(!Array.isArray(state.project.payments)) state.project.payments = [];
  if(!state.project.allowanceActuals || typeof state.project.allowanceActuals!=='object') state.project.allowanceActuals = {};
}

let state = {
  commissionPct: 10,
  client:{name:"",address:"",phone:"",email:"",date:"",consultant:""},
  mode:"client",
  screen:"discovery", // jobs | discovery | landing | wizard | review | project
  jobId:null,
  jobStatus:"Draft",
  discount:{type:'percent', value:0},
  discoveryAnswers:{},
  discoveryStep:0,
  landingSelection:{}, // key -> count
  projectRooms:[], // [{instanceId, baseType, label, qty:{}, priceOverride:{}, subOverride:{}, itemNotes:{}, itemInternalNotes:{}, custom:[]}]
  activeInstanceId:null,
  wiz:{ queue:[], queueIndex:0, stepIndex:0, answers:{} },
  project: emptyProjectData(), // schedule/invoices/payments/allowanceActuals — unlocked once jobStatus === 'Sold'
  projectTab: 'schedule',
};

function fmt(n){ return formatUsd(n); }
function showName(value){ return phrase(value); }
function showRoom(label){
  const text = String(label||'');
  const m = text.match(/^(.*) #(\d+)$/);
  if(m) return showName(m[1])+' #'+m[2];
  return showName(text);
}
function findInstance(id){ return state.projectRooms.find(r=>r.instanceId===id); }
function findItemById(baseType, id){
  for(const g of CATALOG[baseType].groups){ for(const it of g.items){ if(it.id===id) return it; } }
  return null;
}

/* =================================================================
   LANDING SCREEN
================================================================= */
function visibleDiscoverySteps(){
  return DISCOVERY_QUESTIONS.filter(q=> !q.showIf || q.showIf(state.discoveryAnswers));
}

/* ---------- Questionnaire notes ---------- */
const openNoteKeys = new Set();
function noteBlock(noteKey, getVal, setVal){
  const val = getVal() || '';
  const open = openNoteKeys.has(noteKey) || !!val;
  const box = document.createElement('div');
  box.className = 'q-note';
  if(!open){
    const b = document.createElement('button');
    b.className = 'q-note-add'; b.type = 'button'; b.textContent = t('addNote');
    b.onclick = ()=>{ openNoteKeys.add(noteKey); const parent = box.parentNode; const fresh = noteBlock(noteKey, getVal, setVal); parent.replaceChild(fresh, box); fresh.querySelector('textarea').focus(); };
    box.appendChild(b);
    return box;
  }
  box.innerHTML = `<label class="q-note-label">${t('notes')}</label>`;
  const ta = document.createElement('textarea');
  ta.className = 'q-note-input'; ta.rows = 3; ta.placeholder = t('notePh'); ta.value = val;
  ta.addEventListener('input', (e)=> setVal(e.target.value));
  box.appendChild(ta);
  return box;
}
function questionNotesOpen(noteKey, getVal){ return openNoteKeys.has(noteKey) || !!(getVal()||'').trim(); }

function renderDiscovery(){
  document.getElementById('catNav').style.display='none';
  document.getElementById('summaryBar').style.display='none';
  const main = document.getElementById('mainArea');
  main.innerHTML = "";

  const steps = visibleDiscoverySteps();
  const stepIdx = Math.min(state.discoveryStep, steps.length-1);
  const step = steps[stepIdx];

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="wiz-progress">${t('questionOf')} ${stepIdx+1} ${t('of')} ${steps.length}</div>
    <div class="wiz-room">${t('skipHint')}</div>
    <div class="wiz-prompt">${showName(step.prompt)}</div>
  `;
  main.appendChild(wrap);

  if(step.type === 'choice'){
    const optWrap = document.createElement('div');
    optWrap.className = 'wiz-options';
    const chosen = state.discoveryAnswers[step.key];
    step.options.forEach((label, oi)=>{
      const b = document.createElement('button');
      b.className = 'wiz-option' + (chosen===oi ? ' selected':'');
      b.textContent = showName(label);
      b.onclick = ()=>{
        if(state._advancing) return;
        state._advancing = true;
        state.discoveryAnswers[step.key]=oi;
        renderDiscovery();
        if(questionNotesOpen('d::'+step.key, ()=> (state.discoveryNotes||{})[step.key])){ state._advancing = false; return; }
        setTimeout(()=>{ state._advancing = false; discoveryNext(); }, 160);
      };
      optWrap.appendChild(b);
    });
    main.appendChild(optWrap);
  } else if(step.type === 'text'){
    const input = document.createElement('input');
    input.className = 'wiz-text-input';
    input.type = 'text';
    input.placeholder = showName(step.placeholder || '');
    input.value = state.discoveryAnswers[step.key] || '';
    input.addEventListener('input', (e)=>{ state.discoveryAnswers[step.key] = e.target.value; });
    main.appendChild(input);
  } else if(step.type === 'client-text'){
    const input = document.createElement('input');
    input.className = 'wiz-text-input';
    input.type = 'text';
    input.placeholder = showName(step.placeholder || '');
    input.value = state.client[step.field] || '';
    input.addEventListener('input', (e)=>{
      state.client[step.field] = e.target.value;
      hydrateClientFields();
      renderClientPreview();
    });
    main.appendChild(input);
  }
  if(!state.discoveryNotes) state.discoveryNotes = {};
  main.appendChild(noteBlock('d::'+step.key, ()=> state.discoveryNotes[step.key], (v)=>{ if(v.trim()) state.discoveryNotes[step.key]=v; else delete state.discoveryNotes[step.key]; }));

  const navRow = document.createElement('div');
  navRow.className = 'wiz-nav';
  const backBtn = document.createElement('button'); backBtn.className='wiz-back'; backBtn.textContent=t('back');
  const nextBtn = document.createElement('button'); nextBtn.className='wiz-next';
  const isLast = stepIdx === steps.length-1;
  nextBtn.textContent = isLast ? t('continueScope') : t('next');
  backBtn.onclick = ()=> discoveryBack();
  nextBtn.onclick = ()=> discoveryNext();
  navRow.appendChild(backBtn); navRow.appendChild(nextBtn);
  main.appendChild(navRow);

  const skipRow = document.createElement('div');
  skipRow.className = 'wiz-skip';
  skipRow.innerHTML = `<button id="discoverySkip" class="btn-primary">${t('pickRooms')}</button>`;
  main.appendChild(skipRow);
  document.getElementById('discoverySkip').onclick = ()=>{
    state.screen = state.projectRooms.length>0 ? 'review' : 'landing';
    renderAll();
  };
}

function discoveryBack(){
  if(state.discoveryStep>0){ state.discoveryStep--; renderAll(); return; }
  state.screen = state.projectRooms.length>0 ? 'review' : 'jobs';
  renderAll();
}
function discoveryNext(){
  const steps = visibleDiscoverySteps();
  if(state.discoveryStep < steps.length-1){ state.discoveryStep++; renderAll(); return; }
  state.screen = state.projectRooms.length>0 ? 'review' : 'landing';
  renderAll();
}

function discoveryAnswerValue(q){
  if(q.type === 'client-text') return state.client[q.field] || '';
  return state.discoveryAnswers[q.key];
}
function discoverySummaryHtml(){
  const notes = state.discoveryNotes || {};
  const answered = DISCOVERY_QUESTIONS.filter(q=>{
    if(notes[q.key]) return true;
    if(q.type === 'client-text') return false; // already shown via the header's own fields
    const v = discoveryAnswerValue(q);
    return v!==undefined && v!==null && v!=='';
  });
  if(answered.length===0) return '';
  const rows = answered.map(q=>{
    const v = discoveryAnswerValue(q);
    const label = q.type==='choice' ? (q.options[v]||'') : (v||'');
    const noteHtml = notes[q.key] ? `<span class="dnote">📝 ${escapeHtml(notes[q.key])}</span>` : '';
    return `<div class="discovery-summary-row"><span class="dq">${q.prompt}</span><span class="da">${escapeHtml(label)}${noteHtml}</span></div>`;
  }).join('');
  return `<div class="discovery-summary">${rows}</div>
    <button class="discovery-edit-btn" id="editDiscoveryBtn">Edit client discovery answers</button>`;
}

function renderLanding(){
  document.getElementById('catNav').style.display='none';
  document.getElementById('summaryBar').style.display='none';
  const main = document.getElementById('mainArea');
  main.innerHTML = "";
  const byKey = Object.fromEntries(PROJECT_TYPES.map(pt=> [pt.key, pt]));

  const head = document.createElement('div');
  head.className = 'landing-head';
  head.innerHTML = `<h1>${t('landing.title')}</h1><p>${t('landing.intro')}</p>`;
  main.appendChild(head);

  LANDING_SECTIONS.forEach(section=>{
    const rows = sectionRows(section).map(row => ({ ...row, keys: loadedTypes(row.types) })).filter(row => row.keys.length);
    if(!rows.length) return;
    const block = document.createElement('section');
    block.className = 'landing-section';
    const headingId = 'landing-'+section.key;
    block.innerHTML = `<h2 id="${headingId}">${t('landing.'+section.key)}</h2>`;
    rows.forEach(row=>{
      const keys = row.keys;
      const wrap = document.createElement('div');
      wrap.className = 'landing-row' + (keys.length > PHONE_TILE_LIMIT ? ' has-more' : '');
      if(row.key){
        const sub = document.createElement('h3');
        sub.id = headingId+'-'+row.key;
        sub.textContent = t('landing.'+section.key+'.'+row.key);
        wrap.appendChild(sub);
      }
      const grid = document.createElement('div');
      grid.className = 'type-grid' + (keys.length === 1 ? ' cols-1' : '');
      keys.forEach(key=>{
      const pt = byKey[key];
      if(!pt) return;
      const selected = !!state.landingSelection[pt.key];
      const count = state.landingSelection[pt.key] || 1;
      const name = showName(pt.name);
      const card = document.createElement('div');
      card.className = 'type-card' + (selected ? ' selected' : '');
      const badge = pt.key === 'drywall' ? `<span class="type-new">${t('landing.new')}</span>` : '';
      card.innerHTML = `<button type="button" class="type-pick" aria-pressed="${selected ? 'true' : 'false'}"><span class="tname">${name}</span>${badge}</button>`
        + (pt.countable ? `<div class="counter countable"><button type="button" class="dec" aria-label="${t('landing.fewer')} ${name}">–</button><span>${count}</span><button type="button" class="inc" aria-label="${t('landing.more')} ${name}">+</button></div>` : '');
      card.querySelector('.type-pick').onclick = ()=>{
        if(state.landingSelection[pt.key]) delete state.landingSelection[pt.key];
        else state.landingSelection[pt.key] = 1;
        renderLanding();
      };
      const dec = card.querySelector('.dec'), inc = card.querySelector('.inc');
      if(dec) dec.onclick = ()=>{ if(!state.landingSelection[pt.key]) return; state.landingSelection[pt.key]=Math.max(1, state.landingSelection[pt.key]-1); renderLanding(); };
      if(inc) inc.onclick = ()=>{ if(!state.landingSelection[pt.key]) return; const cap = pt.max || 99; state.landingSelection[pt.key]=Math.min(cap, state.landingSelection[pt.key]+1); renderLanding(); };
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      if(keys.length > PHONE_TILE_LIMIT){
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'show-all';
        more.textContent = t('landing.showAll');
        more.setAttribute('aria-expanded', 'false');
        wrap.appendChild(more);
        more.onclick = ()=>{
          const open = wrap.classList.toggle('is-open');
          more.textContent = open ? t('landing.showLess') : t('landing.showAll');
          more.setAttribute('aria-expanded', open ? 'true' : 'false');
        };
      }
      block.appendChild(wrap);
    });
    main.appendChild(block);
  });

  const actions = document.createElement('div');
  actions.className = 'landing-actions';
  const hasSelection = Object.keys(state.landingSelection).length>0;
  actions.innerHTML = `
    <button class="btn-primary" id="btnStartWizard" ${hasSelection?'':'disabled'}>${t('landing.start')}</button>
    <button class="btn-secondary" id="btnSkipToList" ${hasSelection?'':'disabled'}>${t('landing.skip')}</button>
  `;
  main.appendChild(actions);
  if(hasSelection){
    document.getElementById('btnStartWizard').onclick = ()=> beginProject(true);
    document.getElementById('btnSkipToList').onclick = ()=> beginProject(false);
  }
}

function buildInstancesFromSelection(){
  const instances = [];
  PROJECT_TYPES.forEach(pt=>{
    const count = state.landingSelection[pt.key];
    if(!count) return;
    for(let i=1;i<=count;i++){
      const label = count>1 ? `${pt.name} #${i}` : pt.name;
      const instanceId = pt.key + '-' + i + '-' + Math.random().toString(36).slice(2,7);
      instances.push({ instanceId, baseType:pt.key, label, qty:{}, priceOverride:{}, subOverride:{}, itemNotes:{}, itemInternalNotes:{}, custom:[] });
    }
  });
  return instances;
}

function beginProject(useWizard){
  const instances = buildInstancesFromSelection();
  const appending = state.screen === 'landing-add';
  if(appending){ state.projectRooms = state.projectRooms.concat(instances); }
  else{ state.projectRooms = instances.slice(); } // separate copy: the engineering room below is added to both lists

  // Ask permits/engineering once for the whole project (not per room) unless
  // the person explicitly picked "Engineering Only" already, or this is an add-on.
  const customOnlySelection = Object.keys(state.landingSelection).every(key=> (CATALOG[key]||{}).customOnly);
  if(useWizard && !appending && !state.landingSelection['engineering'] && !customOnlySelection){
    const engInst = { instanceId:'engineering-auto', baseType:'engineering', label:'Engineering & Permitting', qty:{}, priceOverride:{}, subOverride:{}, itemNotes:{}, itemInternalNotes:{}, custom:[] };
    state.projectRooms.unshift(engInst);
    instances.unshift(engInst);
  }

  if(!useWizard || instances.every(i=>WIZARDS[i.baseType].length===0)){
    state.screen='review';
    state.activeInstanceId = instances[0] ? instances[0].instanceId : (state.projectRooms[0] ? state.projectRooms[0].instanceId : null);
    renderAll();
    return;
  }
  state.wiz = { queue: instances.map(i=>i.instanceId), queueIndex:0, stepIndex:0, answers:{} };
  // skip straight through instances whose baseType has no wizard steps
  while(state.wiz.queueIndex < state.wiz.queue.length){
    const inst = findInstance(state.wiz.queue[state.wiz.queueIndex]);
    if(WIZARDS[inst.baseType].length>0) break;
    state.wiz.queueIndex++;
  }
  if(state.wiz.queueIndex >= state.wiz.queue.length){
    state.screen='review'; state.activeInstanceId = instances[0].instanceId; renderAll(); return;
  }
  state.screen='wizard';
  renderAll();
}

/* =================================================================
   WIZARD SCREEN
================================================================= */
function visibleSteps(baseType, answers){
  return WIZARDS[baseType].filter(s=> !s.showIf || s.showIf(answers));
}

function renderWizard(){
  document.getElementById('catNav').style.display='none';
  document.getElementById('summaryBar').style.display='none';
  const main = document.getElementById('mainArea');
  main.innerHTML = "";

  const instanceId = state.wiz.queue[state.wiz.queueIndex];
  const inst = findInstance(instanceId);
  const steps = visibleSteps(inst.baseType, state.wiz.answers);
  const stepIdx = Math.min(state.wiz.stepIndex, steps.length-1);
  const step = steps[stepIdx];

  const overallRoomNum = state.wiz.queueIndex+1, overallRoomTotal = state.wiz.queue.length;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="wiz-progress">${t('questionOf')} ${stepIdx+1} ${t('of')} ${steps.length}</div>
    <div class="wiz-room">${showRoom(inst.label)} ${overallRoomTotal>1?`— ${t('wiz.roomOf').replaceAll('{n}', overallRoomNum).replaceAll('{m}', overallRoomTotal)}`:''}</div>
    <div class="wiz-prompt">${showName(step.prompt)}</div>
  `;
  main.appendChild(wrap);

  if(step.type === 'choice'){
    const optWrap = document.createElement('div');
    optWrap.className = 'wiz-options';
    const chosen = state.wiz.answers[step.key];
    step.options.forEach((opt, oi)=>{
      const b = document.createElement('button');
      b.className = 'wiz-option' + (chosen===oi ? ' selected':'');
      b.textContent = showName(opt.label);
      b.onclick = ()=>{
        if(state._advancing) return;
        state._advancing = true;
        state.wiz.answers[step.key]=oi;
        renderWizard();
        if(questionNotesOpen('w::'+inst.instanceId+'::'+step.key, ()=> (inst.wizardNotes||{})[step.key])){ state._advancing = false; return; }
        setTimeout(()=>{ state._advancing = false; wizardNext(); }, 160);
      };
      optWrap.appendChild(b);
    });
    main.appendChild(optWrap);
  } else if(step.type === 'tally'){
    if(!state.wiz.answers[step.key]) state.wiz.answers[step.key] = {};
    const tallyAns = state.wiz.answers[step.key];
    step.rows.forEach(row=>{
      const r = document.createElement('div');
      r.className = 'wiz-tally-row';
      const val = tallyAns[row.id]||0;
      r.innerHTML = `<div><div class="tname">${showName(row.label)}</div><span class="tunit">${showName(row.unit)}</span></div>
        <div class="wiz-qty"><button class="dec">–</button><input class="wiz-qty-input" inputmode="decimal" value="${val}"><button class="inc">+</button></div>`;
      const input = r.querySelector('.wiz-qty-input');
      r.querySelector('.dec').onclick = ()=>{ tallyAns[row.id]=Math.max(0,(tallyAns[row.id]||0)-1); renderWizard(); };
      r.querySelector('.inc').onclick = ()=>{ tallyAns[row.id]=(tallyAns[row.id]||0)+1; renderWizard(); };
      input.addEventListener('change', (e)=>{
        const v = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0;
        tallyAns[row.id] = Math.max(0, v);
        renderWizard();
      });
      main.appendChild(r);
    });
  }
  if(!inst.wizardNotes) inst.wizardNotes = {};
  main.appendChild(noteBlock('w::'+inst.instanceId+'::'+step.key, ()=> inst.wizardNotes[step.key], (v)=>{ if(v.trim()) inst.wizardNotes[step.key]=v; else delete inst.wizardNotes[step.key]; }));

  const navRow = document.createElement('div');
  navRow.className = 'wiz-nav';
  const backBtn = document.createElement('button'); backBtn.className='wiz-back'; backBtn.textContent=t('back');
  const nextBtn = document.createElement('button'); nextBtn.className='wiz-next';
  const isLastStepOfLastRoom = (stepIdx === steps.length-1) && (state.wiz.queueIndex === state.wiz.queue.length-1);
  nextBtn.textContent = isLastStepOfLastRoom ? t('seePricing') : t('next');
  backBtn.onclick = ()=> wizardBack();
  nextBtn.onclick = ()=> wizardNext();
  navRow.appendChild(backBtn); navRow.appendChild(nextBtn);
  main.appendChild(navRow);

  const skipRow = document.createElement('div');
  skipRow.className = 'wiz-skip';
  skipRow.innerHTML = `<button id="wizSkipRoom">${t('wiz.skipRoom').replaceAll('{name}', showRoom(inst.label))} →</button>`;
  main.appendChild(skipRow);
  document.getElementById('wizSkipRoom').onclick = ()=> finishInstanceWizard();
}

function wizardBack(){
  if(state.wiz.stepIndex>0){ state.wiz.stepIndex--; renderAll(); return; }
  if(state.wiz.queueIndex>0){
    state.wiz.queueIndex--;
    const prevInst = findInstance(state.wiz.queue[state.wiz.queueIndex]);
    state.wiz.answers = Object.assign({}, prevInst.wizardAnswers || {});
    state.wiz.stepIndex = Math.max(0, visibleSteps(prevInst.baseType, {}).length-1);
    renderAll(); return;
  }
  // first step of first room — go back to landing (or review, if this was an "add room" flow)
  const cameFromAdd = state.projectRooms.length > state.wiz.queue.length;
  state.screen = cameFromAdd ? 'review' : 'landing';
  if(cameFromAdd) state.activeInstanceId = state.projectRooms[0].instanceId;
  renderAll();
}

function wizardNext(){
  const instanceId = state.wiz.queue[state.wiz.queueIndex];
  const inst = findInstance(instanceId);
  const steps = visibleSteps(inst.baseType, state.wiz.answers);
  if(state.wiz.stepIndex < steps.length-1){ state.wiz.stepIndex++; renderAll(); return; }
  finishInstanceWizard();
}

function wizardDelta(baseType, answers){
  const delta = {};
  visibleSteps(baseType, answers).forEach(step=>{
    if(step.type==='choice'){
      const oi = answers[step.key];
      if(oi===undefined) return;
      const opt = step.options[oi];
      const effects = typeof opt.effects === 'function' ? opt.effects(answers) : opt.effects;
      (effects||[]).forEach(eff=>{ delta[eff.id] = (delta[eff.id]||0) + eff.qty; });
    } else if(step.type==='tally'){
      const tallyAns = answers[step.key] || {};
      Object.keys(tallyAns).forEach(id=>{ if(tallyAns[id]>0) delta[id] = (delta[id]||0) + tallyAns[id]; });
    }
  });
  return delta;
}
function applyAnswersToInstance(inst, answers){
  const prev = inst.wizardApplied || {};
  Object.entries(prev).forEach(([id,q])=>{
    const k = inst.instanceId+"::"+id;
    const next = (inst.qty[k]||0) - q;
    if(next>0) inst.qty[k] = next; else delete inst.qty[k];
  });
  const delta = wizardDelta(inst.baseType, answers);
  Object.entries(delta).forEach(([id,q])=>{
    const k = inst.instanceId+"::"+id;
    inst.qty[k] = (inst.qty[k]||0) + q;
  });
  inst.wizardApplied = delta;
  inst.wizardAnswers = Object.assign({}, answers);
  dropBlanketFees(state);
}

function finishInstanceWizard(){
  const instanceId = state.wiz.queue[state.wiz.queueIndex];
  const inst = findInstance(instanceId);
  applyAnswersToInstance(inst, state.wiz.answers);

  let nextIdx = state.wiz.queueIndex+1;
  while(nextIdx < state.wiz.queue.length && WIZARDS[findInstance(state.wiz.queue[nextIdx]).baseType].length===0){
    nextIdx++;
  }
  if(nextIdx >= state.wiz.queue.length){
    state.screen='review';
    state.activeInstanceId = instanceId;
    renderAll();
    return;
  }
  state.wiz.queueIndex = nextIdx;
  state.wiz.stepIndex = 0;
  state.wiz.answers = {};
  renderAll();
}

function redoWizardForInstance(instanceId){
  const inst = findInstance(instanceId);
  if(!confirm(`Redo the guided questions for ${inst.label}? This resets its quantities.`)) return;
  inst.qty = {};
  inst.wizardApplied = {};
  state.wiz = { queue:[instanceId], queueIndex:0, stepIndex:0, answers:{} };
  state.screen='wizard';
  renderAll();
}

function addRoomFlow(){
  state.landingSelection = {};
  state.screen='landing-add';
  renderAll();
}

/* =================================================================
   REVIEW SCREEN (nav + item list) — reused from v1, keyed by instance
================================================================= */
/* ---------- Keep-margin preference (per device) ---------- */
let keepMarginMem = true;
function keepMarginOn(){ return storageKeepMargin(keepMarginMem); }
function setKeepMargin(on){ keepMarginMem = on; writeKeepMargin(on); }

/* ---------- Default price book (shared across every quote) ---------- */
let priceBook = {};
function applyPriceBook(){
  Object.values(CATALOG).forEach(room=> room.groups.forEach(g=> g.items.forEach(it=>{
    const b = priceBook[it.id];
    if(b){ it.bookCost = b.cost; it.bookSub = b.sub; } else { delete it.bookCost; delete it.bookSub; }
  })));
}
async function loadPriceBook(){
  const res = await safeGet('price-book');
  try{ priceBook = res ? (JSON.parse(res.value)||{}) : {}; }catch(e){ priceBook = {}; }
  applyPriceBook();
}
async function makeDefaultPrice(it, price, sub){
  if(!confirm('Make these the default for "'+it.name+'"?\n\nPrice: '+fmt(price)+'   Sub cost: '+fmt(sub)+'\n\nNew quotes will start with these numbers. Quotes you already saved keep their prices.')) return;
  try{
    const latest = await safeGet('price-book');
    try{ priceBook = latest ? (JSON.parse(latest.value)||{}) : {}; }catch(e){ priceBook = {}; }
    priceBook[it.id] = { cost: price, sub: sub, updatedAt: new Date().toISOString() };
    await storageSet('price-book', JSON.stringify(priceBook));
    applyPriceBook();
    renderAll();
    showToast('Default price saved');
  }catch(err){ console.error(err); alert('Could not save the default price:\n\n'+err.message); }
}
/* Saved quotes keep the prices they were quoted at, even if a default changes later. */
function lockQuotedPrices(){
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType]; if(!room) return;
    if(!inst.priceOverride) inst.priceOverride = {};
    if(!inst.subOverride) inst.subOverride = {};
    room.groups.forEach(g=> g.items.forEach(it=>{
      const k = inst.instanceId+"::"+it.id; const qty = inst.qty[k]||0;
      if(qty<=0) return;
      if(it.tiers && it.bookCost===undefined) return; // keep auto-tiering live for square-foot items
      if(inst.priceOverride[k]===undefined) inst.priceOverride[k] = getBasePrice(inst, it, k, qty);
      if(inst.subOverride[k]===undefined) inst.subOverride[k] = getEffectiveSub(inst, it, k, qty);
    }));
  });
}


const STD_COMMISSION = P.STD_COMMISSION;
const TARGET_PROFIT = P.TARGET_PROFIT;
function getTierFor(it, qty){ return P.getTierFor(it, qty); }
function getEffectiveSub(inst, it, k, qty){ return P.getEffectiveSub(inst, it, k, qty); }
function defaultPriceFor(it, qty){ return P.defaultPriceFor(it, qty); }
function defaultSubFor(it, qty){ return P.defaultSubFor(it, qty); }
function getBasePrice(inst, it, k, qty){ return P.getBasePrice(inst, it, k, qty); }
function getEffectivePrice(inst, it, k, qty){ return P.getEffectivePrice(state, inst, it, k, qty); }
function customPrice(c){ return P.customPrice(state, c); }
function roomTotalFor(inst){ return P.roomTotalFor(state, CATALOG, inst); }
function computeDiscountAmount(subtotal){ return P.computeDiscountAmount(state, subtotal); }
function commissionPct(){ return P.commissionPct(state); }
function commissionFactor(){ return P.commissionFactor(state); }
function hasTargetProfit(){ return P.hasTargetProfit(state); }
function targetProfit(){ return P.targetProfit(state); }
function marginFactor(){ return P.marginFactor(state); }
function grossFactor(){ return P.grossFactor(state); }
function laborProfitPct(T){ return P.laborProfitPct(state, T); }
function solvePriceFactor(p){ return P.solvePriceFactor(state, CATALOG, p); }
function signedPct(f){ return P.signedPct(f); }
function grossPctLabel(){ return P.grossPctLabel(state); }
function priceAdjustNote(){
  const parts = [];
  if(marginFactor()!==1) parts.push(targetProfit()+'% profit margin');
  if(commissionFactor()!==1) parts.push(commissionPct()+'% commission');
  return parts.join(' + ');
}
function commissionRate(){ return P.commissionRate(state); }
function projectTotals(){
  dropBlanketFees(state);
  if(state.taxRate == null || !state.taxMode){
    try {
      const saved = JSON.parse(localStorage.getItem('sitebid-settings') || '{}');
      if(state.taxRate == null && saved.taxRate != null) state.taxRate = saved.taxRate;
      if(!state.taxMode && saved.taxMode) state.taxMode = saved.taxMode;
    } catch(e) {}
  }
  return P.projectTotals(state, CATALOG);
}


function renderNav(){
  const nav = document.getElementById('catNav');
  nav.style.display='flex';
  nav.innerHTML="";
  state.projectRooms.forEach(inst=>{
    const btn=document.createElement('button');
    btn.className='catbtn'+(inst.instanceId===state.activeInstanceId?' active':'');
    btn.textContent = showRoom(inst.label);
    if(roomTotalFor(inst).grand>0){ const dot=document.createElement('span'); dot.className='dot'; btn.appendChild(dot); }
    btn.onclick=()=>{ state.activeInstanceId=inst.instanceId; renderAll(); };
    nav.appendChild(btn);
  });
  const addBtn = document.createElement('button');
  addBtn.className='addroom'; addBtn.textContent=t('addRoom');
  addBtn.onclick = addRoomFlow;
  nav.appendChild(addBtn);
}

function renderReviewMain(){
  const main = document.getElementById('mainArea');
  main.innerHTML="";
  const inst = findInstance(state.activeInstanceId);
  if(!inst){ main.innerHTML = '<p style="color:var(--ink-dim);">'+t('noRoomsYet')+'</p>'; return; }
  const room = CATALOG[inst.baseType];
  const internal = state.mode==='internal';

  const head=document.createElement('div');
  head.className='room-head';
  const hasWizard = WIZARDS[inst.baseType] && WIZARDS[inst.baseType].length>0;
  head.innerHTML = `<div>
      <h1>${showRoom(inst.label)}</h1>
      <p>${showName(room.sub||"")}</p>
      <div class="room-total-chip"><span class="lbl">${t('roomTotal')}</span><span class="val">${fmt(roomTotalFor(inst).grand)}</span></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;">
      <button class="redo-btn" id="renameBtn">${t('rename')}</button>
      ${hasWizard ? `<button class="redo-btn" id="redoBtn">${t('redoQuestions')}</button>` : ''}
    </div>`;
  main.appendChild(head);
  document.getElementById('renameBtn').onclick = ()=>{
    const newName = prompt('Rename this room:', inst.label);
    if(newName && newName.trim()){ inst.label = newName.trim(); renderAll(); }
  };
  if(hasWizard) document.getElementById('redoBtn').onclick = ()=> redoWizardForInstance(inst.instanceId);

  const wNotes = inst.wizardNotes || {};
  const wKeys = Object.keys(wNotes).filter(k=> (wNotes[k]||'').trim());
  if(wKeys.length){
    const card = document.createElement('details');
    card.className = 'room-notes';
    const promptFor = (key)=>{ const st = (WIZARDS[inst.baseType]||[]).find(x=>x.key===key); return st ? st.prompt : key; };
    card.innerHTML = `<summary>Questionnaire notes (${wKeys.length}) <span class="caret">▾</span></summary>` +
      wKeys.map(k=> `<div class="room-note"><div class="rq">${escapeHtml(promptFor(k))}</div><div class="rn">${escapeHtml(wNotes[k])}</div></div>`).join('');
    main.appendChild(card);
  }

  if(internal){
    const km = document.createElement('label');
    km.className = 'keep-margin';
    km.innerHTML = `<input type="checkbox" ${keepMarginOn()?'checked':''}> When I change a sub cost, update the price to keep the same margin`;
    km.querySelector('input').onchange = (e)=>{ setKeepMargin(e.target.checked); showToast(e.target.checked ? 'Prices will follow sub cost changes' : 'Prices stay put when sub costs change'); };
    main.appendChild(km);
  }
  if(room.priceNote && (!room.priceNoteInternal || internal)){
    const note=document.createElement('div'); note.className='price-note';
    const text = room.priceNoteInternal ? room.priceNote : showName(room.priceNote);
    if (room.priceNoteInternal || text.includes('<')) note.innerHTML = text;
    else note.textContent = text;
    main.appendChild(note);
  }

  room.groups.forEach(g=>{
    let groupCost = g.items.reduce((sum,it)=>{
      const k=inst.instanceId+"::"+it.id; const qty=inst.qty[k]||0;
      return sum + (qty>0?getEffectivePrice(inst, it, k, qty)*qty:0);
    },0);
    (inst.custom||[]).forEach((c,ci)=>{ if(customGroupName(inst,c)===g.name) groupCost += customPrice(c)*(inst.qty[inst.instanceId+"::custom::"+ci]||0); });
    const sec=document.createElement('details'); sec.className='group'; sec.open=true;
    const summary=document.createElement('summary');
    summary.innerHTML = `<span>${showName(g.name)}</span><span class="right">${fmt(groupCost)} <span class="caret">▾</span></span>`;
    sec.appendChild(summary);
    g.items.forEach(it=> sec.appendChild(renderItemRow(inst, it, internal)));
    (inst.custom||[]).forEach((c,ci)=>{ if(customGroupName(inst,c)===g.name) sec.appendChild(renderCustomRow(inst, ci, c, internal)); });
    sec.appendChild(renderCustomAdd(inst, g.name, !room.customOnly));
    main.appendChild(sec);
  });
}

function renderItemRow(inst, it, internal){
  const k = inst.instanceId+"::"+it.id;
  const qty = inst.qty[k]||0;
  const price = getEffectivePrice(inst, it, k, qty);
  const basePrice = getBasePrice(inst, it, k, qty);
  const lineTotal = price*qty;
  const row=document.createElement('div'); row.className='item-row'+(qty>0?' has-qty':'')+(internal?'':' no-price');
  const nameCol=document.createElement('div');
  let tierNote = '';
  if(it.tiers && it.bookCost===undefined && qty>0 && (!inst.priceOverride || inst.priceOverride[k]===undefined)){
    const t = getTierFor(it, qty);
    const rangeLabel = t.max>=999999 ? `${it.tiers[it.tiers.indexOf(t)-1]?it.tiers[it.tiers.indexOf(t)-1].max+1:0}+` : `up to ${t.max}`;
    tierNote = ` <span style="color:var(--gold);font-size:9.5px;">(auto-tier: ${rangeLabel} SF)</span>`;
  }
  const note = (inst.itemNotes && inst.itemNotes[k]) || '';
  const internalNote = (inst.itemInternalNotes && inst.itemInternalNotes[k]) || '';
  let noteHtml = note ? `<span class="item-note">${escapeHtml(note)}</span>` : '';
  let internalNoteHtml = (internal && internalNote) ? `<span class="item-internal-note">🔒 ${escapeHtml(internalNote)}</span>` : '';
  nameCol.innerHTML = `<span class="name">${showName(it.name)}${it.material?' <span style="color:var(--gold);font-size:10px;">'+t('materialAllowance')+'</span>':''}${tierNote}</span><span class="unit">${showName(it.unit)}</span>${noteHtml}${internalNoteHtml}`;
  row.appendChild(nameCol);
  if(internal){
    const priceInput=document.createElement('input'); priceInput.className='price-input'; priceInput.value=price; priceInput.inputMode='decimal';
    priceInput.addEventListener('change',(e)=>{ if(pricesLocked(state)){ showToast(t('sign.locked')); return; } const typed = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0; inst.priceOverride[k] = it.material ? typed : Math.round(typed/grossFactor()*100)/100; renderAll(); });
    row.appendChild(priceInput);
  }
  const qtyWrap=document.createElement('div'); qtyWrap.className='qty-wrap';
  const minus=document.createElement('button'); minus.textContent='–';
  const qtyInput=document.createElement('input'); qtyInput.value=qty; qtyInput.inputMode='decimal';
  const plus=document.createElement('button'); plus.textContent='+';
  const blockEdit = ()=>{ if(pricesLocked(state)){ showToast(t('sign.locked')); return true; } return false; };
  minus.onclick=()=>{ if(blockEdit()) return; inst.qty[k]=Math.max(0,(inst.qty[k]||0)-1); renderAll(); };
  plus.onclick=()=>{ if(blockEdit()) return; inst.qty[k]=(inst.qty[k]||0)+1; renderAll(); };
  qtyInput.addEventListener('change',(e)=>{ if(blockEdit()) return; inst.qty[k]=parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0; renderAll(); });
  qtyWrap.appendChild(minus); qtyWrap.appendChild(qtyInput); qtyWrap.appendChild(plus);
  const cam=document.createElement('button'); cam.type='button'; cam.className='photo-line'; cam.textContent=t('photo.line');
  cam.onclick=()=>{ if(window.__sitebidAddPhoto) window.__sitebidAddPhoto(state.jobId || 'draft', k); };
  qtyWrap.appendChild(cam);
  row.appendChild(qtyWrap);
  if(internal){
    const meta=document.createElement('div'); meta.className='internal-meta';
    const effSub = getEffectiveSub(inst, it, k, qty);
    const subTotal = effSub*qty;
    const commission = (qty>0 && !it.material) ? (price*qty*commissionRate()) : 0;
    const profit = lineTotal - subTotal - commission;
    meta.innerHTML = `<span class="meta-sub-wrap">sub/unit: <input class="sub-input" inputmode="decimal" value="${effSub}"></span><span>commission: ${fmt(commission)}</span><span>your profit: ${fmt(profit)}</span><button class="note-btn" data-kind="note">${note?'Edit note':'+ Note'}</button><button class="note-btn internal-btn" data-kind="internal">${internalNote?'Edit internal':'+ Internal'}</button>`;
    const differs = Math.abs(basePrice - defaultPriceFor(it, qty))>0.004 || Math.abs(effSub - defaultSubFor(it, qty))>0.004;
    const bookTag = (it.bookCost!==undefined && !differs) ? '<span class="book-tag">your default</span>' : '';
    meta.insertAdjacentHTML('beforeend', differs ? '<button class="note-btn default-btn" data-kind="default">Make default</button>' : bookTag);
    if(!it.material && Math.abs(grossFactor()-1)>0.0005) meta.insertAdjacentHTML('beforeend', `<span class="gross-tag">${signedPct(grossFactor())}% for ${priceAdjustNote()}</span>`);
    const defBtn = meta.querySelector('[data-kind="default"]');
    if(defBtn) defBtn.addEventListener('click', ()=> makeDefaultPrice(it, basePrice, effSub));
    meta.querySelector('.sub-input').addEventListener('change', (e)=>{
      if(!inst.subOverride) inst.subOverride={};
      const newSub = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0;
      inst.subOverride[k] = newSub;
      if(keepMarginOn() && newSub>0 && Math.abs(newSub-effSub)>0.004){
        // same price-to-cost ratio as before; a line with no sub cost is priced to the 40% profit target
        const ratio = (effSub>0 && basePrice>0) ? basePrice/effSub : 1/(1 - STD_COMMISSION/100 - TARGET_PROFIT/100);
        const newBase = Math.round(newSub*ratio*100)/100;
        if(!inst.priceOverride) inst.priceOverride={};
        inst.priceOverride[k] = newBase;
        const newClient = it.material ? newBase : Math.round(newBase*grossFactor()*100)/100;
        showToast(`Price ${fmt(price)} → ${fmt(newClient)} · profit kept at ${Math.round((1 - 1/ratio - STD_COMMISSION/100)*1000)/10}%`);
      }
      renderAll();
    });
    meta.querySelector('[data-kind="note"]').addEventListener('click', ()=>{
      const val = prompt('Client-visible note for "'+it.name+'" (shown in Client View, proposal & scope of work):', note);
      if(val!==null){ if(!inst.itemNotes) inst.itemNotes={}; if(val.trim()) inst.itemNotes[k]=val.trim(); else delete inst.itemNotes[k]; renderAll(); }
    });
    meta.querySelector('[data-kind="internal"]').addEventListener('click', ()=>{
      const val = prompt('Internal-only note for "'+it.name+'" (never shown to client, never in exported documents):', internalNote);
      if(val!==null){ if(!inst.itemInternalNotes) inst.itemInternalNotes={}; if(val.trim()) inst.itemInternalNotes[k]=val.trim(); else delete inst.itemInternalNotes[k]; renderAll(); }
    });
    row.appendChild(meta);
  }
  return row;
}

/* Custom lines can live in any section of a room. Older lines (no section saved) belong to the first section. */
function customGroupName(inst, c){
  const room = CATALOG[inst.baseType];
  return (c.group && room.groups.some(g=> g.name===c.group)) ? c.group : room.groups[0].name;
}
function customsInGroup(inst, gname){
  if(CATALOG[inst.baseType].customOnly) return [];
  return (inst.custom||[]).map((c,ci)=> ({ c, ci, k: inst.instanceId+"::custom::"+ci }))
    .filter(x=> customGroupName(inst, x.c)===gname);
}
/* Removing a custom line shifts the ones after it, so move their quantities, notes and budgets with them. */
function removeCustomLine(inst, ci){
  const pre = inst.instanceId+"::custom::";
  const maps = [inst.qty, inst.itemNotes||{}, inst.itemInternalNotes||{}, (state.project&&state.project.costBudgets)||{}];
  const n = (inst.custom||[]).length;
  maps.forEach(m=>{
    delete m[pre+ci];
    for(let j=ci+1; j<n; j++){ if(m[pre+j]!==undefined){ m[pre+(j-1)] = m[pre+j]; } delete m[pre+j]; }
  });
  ((state.project&&state.project.invoices)||[]).forEach(b=>{
    const mt = b.lineKey && b.lineKey.startsWith(pre) ? parseInt(b.lineKey.slice(pre.length),10) : NaN;
    if(isFinite(mt) && mt>ci) b.lineKey = pre+(mt-1); else if(mt===ci) b.lineKey = '';
  });
  const shift = (obj)=>{ const na = {};
    Object.entries(obj).forEach(([k,v])=>{
      const mt = k.startsWith(pre) ? parseInt(k.slice(pre.length),10) : NaN;
      if(!isFinite(mt)) na[k] = v; else if(mt>ci) na[pre+(mt-1)] = v; // the removed line's share becomes untied
    }); return na; };
  ((state.project&&state.project.invoices)||[]).forEach(b=>{
    if(b.alloc) b.alloc = shift(b.alloc);
    (b.parts||[]).forEach(p=>{ if(p.alloc) p.alloc = shift(p.alloc); });
  });

  inst.custom.splice(ci,1);
}
function renderCustomRow(inst, ci, c, internal){
  const k = inst.instanceId+"::custom::"+ci;
  const qty = inst.qty[k]||0;
  const row=document.createElement('div'); row.className='item-row'+(qty>0?' has-qty':'')+(internal?'':' no-price');
  const nameCol=document.createElement('div');
  const note = (inst.itemNotes && inst.itemNotes[k]) || '';
  const internalNote = (inst.itemInternalNotes && inst.itemInternalNotes[k]) || '';
  let noteHtml = note ? `<span class="item-note">${escapeHtml(note)}</span>` : '';
  let internalNoteHtml = (internal && internalNote) ? `<span class="item-internal-note">🔒 ${escapeHtml(internalNote)}</span>` : '';
  nameCol.innerHTML = `<span class="name">${escapeHtml(c.name)}${c.material?'<span class="alw-tag">allowance</span>':''} <button class="remove-x" type="button">Remove</button></span><span class="unit">${escapeHtml(c.unit||'unit(s)')}</span>${noteHtml}${internalNoteHtml}`;
  nameCol.querySelector('.remove-x').onclick=()=>{ removeCustomLine(inst, ci); renderAll(); };
  row.appendChild(nameCol);
  if(internal){
    const priceInput=document.createElement('input'); priceInput.className='price-input'; priceInput.value=customPrice(c); priceInput.inputMode='decimal';
    priceInput.addEventListener('change',(e)=>{ const typed = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0; c.cost = c.material ? typed : Math.round(typed/grossFactor()*100)/100; renderAll(); });
    row.appendChild(priceInput);
  }
  const qtyWrap=document.createElement('div'); qtyWrap.className='qty-wrap';
  const minus=document.createElement('button'); minus.textContent='–';
  const qtyInput=document.createElement('input'); qtyInput.value=qty; qtyInput.inputMode='decimal';
  const plus=document.createElement('button'); plus.textContent='+';
  minus.onclick=()=>{ inst.qty[k]=Math.max(0,(inst.qty[k]||0)-1); renderAll(); };
  plus.onclick=()=>{ inst.qty[k]=(inst.qty[k]||0)+1; renderAll(); };
  qtyInput.addEventListener('change',(e)=>{ inst.qty[k]=parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0; renderAll(); });
  qtyWrap.appendChild(minus); qtyWrap.appendChild(qtyInput); qtyWrap.appendChild(plus);
  row.appendChild(qtyWrap);
  if(internal){
    const meta=document.createElement('div'); meta.className='internal-meta';
    const csub = parseFloat(c.sub)||0, cprice = customPrice(c);
    const ccomm = c.material ? 0 : cprice*qty*commissionRate();
    meta.innerHTML = (c.material ? `<span>allowance — billed at cost</span>` :
      `<span class="meta-sub-wrap">sub/unit: <input class="sub-input" inputmode="decimal" value="${csub}"></span><span>commission: ${fmt(ccomm)}</span><span>your profit: ${fmt(cprice*qty - csub*qty - ccomm)}</span>`) +
      `<button class="note-btn" data-kind="note">${note?'Edit note':'+ Note'}</button><button class="note-btn internal-btn" data-kind="internal">${internalNote?'Edit internal':'+ Internal'}</button>`;
    const si = meta.querySelector('.sub-input');
    if(si) si.addEventListener('change', (e)=>{
      const newSub = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0;
      if(keepMarginOn() && newSub>0 && Math.abs(newSub-csub)>0.004){
        const ratio = (csub>0 && c.cost>0) ? c.cost/csub : CUSTOM_MARKUP;
        c.cost = Math.round(newSub*ratio*100)/100;
      }
      c.sub = newSub; renderAll();
    });
    meta.querySelector('[data-kind="note"]').addEventListener('click', ()=>{
      const val = prompt('Client-visible note for "'+c.name+'":', note);
      if(val!==null){ if(!inst.itemNotes) inst.itemNotes={}; if(val.trim()) inst.itemNotes[k]=val.trim(); else delete inst.itemNotes[k]; renderAll(); }
    });
    meta.querySelector('[data-kind="internal"]').addEventListener('click', ()=>{
      const val = prompt('Internal-only note for "'+c.name+'":', internalNote);
      if(val!==null){ if(!inst.itemInternalNotes) inst.itemInternalNotes={}; if(val.trim()) inst.itemInternalNotes[k]=val.trim(); else delete inst.itemInternalNotes[k]; renderAll(); }
    });
    row.appendChild(meta);
  }
  return row;
}

const CUSTOM_MARKUP = 2.22; // same price-to-sub ratio as the standard price list
const CUSTOM_UNITS = ['1 time fee','each','unit(s)','per LF','Sq. Ft.','per hour','per day'];
function renderCustomAdd(inst, groupName, collapsed){
  const room = CATALOG[inst.baseType];
  groupName = groupName || room.groups[0].name;
  const internal = state.mode==='internal';
  if(collapsed){
    const btn = document.createElement('button'); btn.className = 'cx-open'; btn.textContent = t('addCustomTo') + ' ' + showName(groupName);
    btn.onclick = ()=>{ const form = renderCustomAdd(inst, groupName, false); btn.replaceWith(form); const n = form.querySelector('.cx-name'); if(n) n.focus(); };
    return btn;
  }
  const wrap=document.createElement('div'); wrap.className='cx-add';
  const starters = (room.starters||[]);
  wrap.innerHTML = `
    ${room.customOnly ? `<button class="cx-book">＋ Add from price list</button>` : ''}
    ${starters.length ? `<div class="cx-starters">${starters.map((st,i)=>`<button data-i="${i}" class="${st.material?'alw':''}">${escapeHtml(st.name)}</button>`).join('')}</div>` : ''}
    <label>Line item<input class="cx-name" placeholder="+ Add custom line item"></label>
    <div class="cx-row">
      <label>Unit<select class="cx-unit">${CUSTOM_UNITS.map(u=>`<option>${u}</option>`).join('')}</select></label>
      <label>Qty<input class="cx-qty mono" inputmode="decimal" value="1"></label>
    </div>
    <div class="cx-row">
      ${internal ? `<label>Your cost / unit (sub)<input class="cx-sub mono" inputmode="decimal" placeholder="$0"></label>` : ''}
      <label>Client price / unit<input class="cx-price mono" inputmode="decimal" placeholder="${internal?'auto':'$0'}"></label>
    </div>
    ${room.customOnly ? `<label>Category (for the budget)<select class="cx-cat"><option value="">Pick automatically</option>${CX_CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></label>` : ''}
    <label class="cx-check"><input type="checkbox" class="cx-alw"> Material allowance (billed at cost, no markup)</label>
    <div class="cx-hint"></div>
    <button class="cx-go">Add line</button>`;
  const $ = (q)=> wrap.querySelector(q);
  const num = (el)=> el ? parseFloat(String(el.value).replace(/[^0-9.]/g,'')) : NaN;
  if($('.cx-book')) $('.cx-book').onclick = ()=> openPriceListPicker(inst);
  const hint = ()=>{
    const sub = num($('.cx-sub')), pr = num($('.cx-price')), alw = $('.cx-alw').checked;
    let t = '';
    if(internal && isFinite(sub) && sub>0 && !(isFinite(pr) && pr>0)) t = alw ? `Client pays ${fmt(sub)} / unit (at cost).` : `Price will be ${fmt(Math.round(sub*CUSTOM_MARKUP*grossFactor()*100)/100)} / unit (your usual markup).`;
    $('.cx-hint').textContent = t;
  };
  ['.cx-sub','.cx-price','.cx-alw'].forEach(q=>{ const el=$(q); if(el){ el.addEventListener('input', hint); el.addEventListener('change', hint); } });
  wrap.querySelectorAll('.cx-starters button').forEach(b=> b.onclick = ()=>{
    const st = starters[+b.dataset.i];
    $('.cx-name').value = st.name;
    const u = $('.cx-unit'); if(![...u.options].some(o=>o.value===st.unit)) u.insertAdjacentHTML('beforeend', `<option>${escapeHtml(st.unit)}</option>`); u.value = st.unit;
    $('.cx-alw').checked = !!st.material; hint();
    ($('.cx-sub')||$('.cx-price')).focus();
  });
  $('.cx-go').onclick = ()=>{
    const name = $('.cx-name').value.trim(); if(!name){ $('.cx-name').focus(); return; }
    const alw = $('.cx-alw').checked;
    const sub = num($('.cx-sub')); const typed = num($('.cx-price'));
    let base;
    if(isFinite(typed) && typed>0) base = alw ? typed : Math.round(typed/grossFactor()*100)/100;
    else if(isFinite(sub) && sub>0) base = alw ? sub : Math.round(sub*CUSTOM_MARKUP*100)/100;
    else base = 0;
    if(!inst.custom) inst.custom=[];
    const line = { name, unit: $('.cx-unit').value, cost: base, material: alw, group: groupName };
    if($('.cx-cat') && $('.cx-cat').value) line.cat = $('.cx-cat').value;
    if(!alw) line.sub = (isFinite(sub) && sub>0) ? sub : 0;
    inst.custom.push(line);
    const q = num($('.cx-qty')); inst.qty[inst.instanceId+"::custom::"+(inst.custom.length-1)] = isFinite(q) && q>0 ? q : 1;
    renderAll(); showToast('Added: '+name);
  };
  return wrap;
}
/* Pick any item from the standard price list (all room types) into a custom-build room.
   It's copied in as a line with today's default price and sub cost, which you can still edit. */
function priceListEntries(){
  const seen = new Set(), out = [];
  PROJECT_TYPES.forEach(pt=>{
    const room = CATALOG[pt.key]; if(!room || room.customOnly) return;
    room.groups.forEach(g=> g.items.forEach(it=>{
      const sig = (it.name+'|'+it.unit+'|'+defaultPriceFor(it,1)).toLowerCase();
      if(seen.has(sig)) return; seen.add(sig);
      out.push({ it, area: pt.name, group: g.name, hay: (it.name+' '+g.name+' '+pt.name).toLowerCase() });
    }));
  });
  return out;
}
function openPriceListPicker(inst){
  const internal = state.mode==='internal';
  const all = priceListEntries();
  const areas = [...new Set(all.map(e=> e.area))];
  let area = 'All', added = 0;
  openSheet('Add from price list', `
    <p class="f-help">Search every item on your price list and add it to <b>${escapeHtml(inst.label)}</b>. It comes in at today's price${internal?' and sub cost':''} — you can still change it after.</p>
    <input class="pl-search" type="search" placeholder="Search — e.g. outlet, shelves, tile, paint">
    <div class="pl-chips">${['All',...areas].map(a=>`<button data-a="${escapeHtml(a)}" class="${a==='All'?'on':''}">${escapeHtml(a)}</button>`).join('')}</div>
    <div class="pl-list"></div>
    <div class="sheet-actions"><button class="sheet-save pl-done">Done</button></div>`, (wrap)=>{
    const list = wrap.querySelector('.pl-list'), search = wrap.querySelector('.pl-search');
    const draw = ()=>{
      const q = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const hits = all.filter(e=> (area==='All' || e.area===area) && q.every(w=> e.hay.includes(w)));
      const shown = hits.slice(0, 120);
      let lastHead = '';
      list.innerHTML = shown.map((e,i)=>{
        const head = e.area+' · '+e.group;
        const h = head!==lastHead ? `<div class="pl-head">${escapeHtml(head)}</div>` : ''; lastHead = head;
        const price = e.it.material ? defaultPriceFor(e.it,1) : Math.round(defaultPriceFor(e.it,1)*grossFactor()*100)/100;
        return `${h}<div class="pl-row" data-i="${all.indexOf(e)}">
          <div class="pl-name">${escapeHtml(showName(e.it.name))}${e.it.material?'<span class="alw-tag">'+t('allowanceTag')+'</span>':''}<small>${escapeHtml(showName(e.it.unit))}${internal?` · ${fmt(price)}${e.it.material?'':` · sub ${fmt(defaultSubFor(e.it,1))}`}`:''}</small></div>
          <input class="pl-qty" inputmode="decimal" value="1" aria-label="Quantity">
          <button class="pl-add">Add</button></div>`;
      }).join('') + (hits.length>shown.length ? `<p class="f-help small">Showing ${shown.length} of ${hits.length} — type more to narrow it down.</p>` : '') + (!hits.length ? `<p class="f-help">Nothing matches. Try another word, or add it as a custom line.</p>` : '');
      list.querySelectorAll('.pl-row').forEach(r=>{
        r.querySelector('.pl-add').onclick = ()=>{
          const e = all[+r.dataset.i], it = e.it;
          const q = parseFloat(String(r.querySelector('.pl-qty').value).replace(/[^0-9.]/g,'')); const qty = isFinite(q) && q>0 ? q : 1;
          if(!inst.custom) inst.custom = [];
          const line = { name: it.name, unit: it.unit, cost: defaultPriceFor(it, qty), material: !!it.material, fromList: it.id, group: CATALOG[inst.baseType].groups[0].name };
          if(!it.material) line.sub = defaultSubFor(it, qty);
          inst.custom.push(line);
          inst.qty[inst.instanceId+"::custom::"+(inst.custom.length-1)] = qty;
          added++;
          const b = r.querySelector('.pl-add'); b.textContent = 'Added ✓'; b.classList.add('done');
          setTimeout(()=>{ b.textContent = 'Add'; b.classList.remove('done'); }, 1400);
          wrap.querySelector('.pl-done').textContent = `Done — ${added} added`;
        };
      });
    };
    search.addEventListener('input', draw);
    wrap.querySelectorAll('.pl-chips button').forEach(b=> b.onclick = ()=>{ area = b.dataset.a; wrap.querySelectorAll('.pl-chips button').forEach(x=> x.classList.toggle('on', x===b)); draw(); });
    wrap.querySelector('.pl-done').onclick = ()=>{ closeSheet(); renderAll(); if(added) showToast(`${added} item${added>1?'s':''} added from the price list`); };
    draw();
  });
  // closing with ✕ or tapping outside should still show what was added
  const x = document.querySelector('#sheetWrap .sheet-x'); if(x) x.addEventListener('click', ()=> renderAll());
  const w = document.getElementById('sheetWrap'); if(w) w.addEventListener('click', (e)=>{ if(e.target===w) renderAll(); });
}
function renderCustomAddOld(inst){
  const wrap=document.createElement('div'); wrap.className='custom-add';
  const nameInput=document.createElement('input'); nameInput.placeholder='+ Add custom line item';
  const priceInput=document.createElement('input'); priceInput.className='price'; priceInput.placeholder='$0'; priceInput.inputMode='decimal';
  const btn=document.createElement('button'); btn.textContent='Add';
  btn.onclick=()=>{
    if(!nameInput.value.trim()) return;
    if(!inst.custom) inst.custom=[];
    inst.custom.push({name:nameInput.value.trim(), unit:'unit(s)', cost:parseFloat(priceInput.value)||0});
    renderAll();
  };
  wrap.appendChild(nameInput); wrap.appendChild(priceInput); wrap.appendChild(btn);
  return wrap;
}

function renderSummary(){
  document.getElementById('summaryBar').style.display='block';
  const totals = projectTotals();
  document.getElementById('grandTotal').textContent = fmt(totals.tax > 0 ? totals.amountDue : totals.grand);
  document.getElementById('sumLabor').textContent = fmt(totals.labor);
  document.getElementById('sumMaterial').textContent = fmt(totals.material);
  document.getElementById('sumSubtotal').textContent = fmt(totals.subtotal);
  document.getElementById('sumDiscount').textContent = '-'+fmt(totals.discountAmount);
  document.getElementById('sumGrand').textContent = fmt(totals.grand);
  const taxRow = document.getElementById('taxRow');
  const dueRow = document.getElementById('dueRow');
  if(taxRow){ taxRow.hidden = !(totals.tax > 0); document.getElementById('sumTax').textContent = fmt(totals.tax||0); }
  if(dueRow){ dueRow.hidden = !(totals.tax > 0); dueRow.querySelector('.lbl').textContent = t('tax.due'); document.getElementById('sumDue').textContent = fmt(totals.amountDue||totals.grand); }
  const badge = document.getElementById('signedBadge');
  if(badge) badge.hidden = !pricesLocked(state);
  document.getElementById('drawRowsBox').innerHTML = drawRowsHtml('sum-row', totals.grand);

  document.getElementById('discountType').value = (state.discount&&state.discount.type)||'percent';
  const dValInput = document.getElementById('discountValue');
  if(document.activeElement !== dValInput){ dValInput.value = (state.discount&&state.discount.value)||0; }

  document.getElementById('showRoomPrices').checked = !!state.showRoomPrices;
  const marginBox = document.getElementById('marginDashboard');
  if(state.mode==='internal'){
    marginBox.style.display='block';
    document.getElementById('sumSubCost').textContent = fmt(totals.subCost);
    document.getElementById('sumCommission').textContent = fmt(totals.commission);
    const cIn = document.getElementById('commissionValue');
    if(document.activeElement !== cIn) cIn.value = commissionPct();
    const cp = commissionPct();
    document.getElementById('commissionNote').innerHTML = cp > STD_COMMISSION
      ? `Labor prices raised <b>${grossPctLabel()}%</b> to cover the extra ${Math.round((cp-STD_COMMISSION)*10)/10}% commission. Your profit stays the same.`
      : `Your prices already include up to ${STD_COMMISSION}% commission. Anything above ${STD_COMMISSION}% is added to the client's price.`;
    const lp = laborProfitPct(totals);
    const pIn = document.getElementById('profitValue');
    if(document.activeElement !== pIn) pIn.value = hasTargetProfit() ? targetProfit() : Math.round(lp*10)/10;
    const mf = marginFactor();
    const drift = hasTargetProfit() && Math.abs(lp - targetProfit()) >= 0.1;
    document.getElementById('profitNote').innerHTML = !hasTargetProfit()
      ? `Standard prices — this job is at <b>${Math.round(lp*10)/10}%</b> of labor. Type a margin (or tap − / +) to reprice every labor line to it. Allowances don't change.`
      : `Labor prices ${mf>=1?'raised':'lowered'} <b>${Math.abs(Math.round((mf-1)*1000)/10)}%</b> from standard for a ${targetProfit()}% margin.${drift ? ` Now at ${Math.round(lp*10)/10}% after your edits — <button class="pm-reset" id="profitResolve">re-apply ${targetProfit()}%</button>.` : ''} <button class="pm-reset" id="profitReset">Back to standard prices</button>`;
    const pr = document.getElementById('profitReset'); if(pr) pr.onclick = ()=>{ state.profitPct = null; state.priceFactor = null; renderAll(); showToast('Back to standard prices'); };
    const prs = document.getElementById('profitResolve'); if(prs) prs.onclick = ()=> setProfitPct(targetProfit());
    const pPct = totals.grand>0 ? totals.profit/totals.grand*100 : 0;
    const pEl = document.getElementById('sumProfit');
    pEl.innerHTML = `${fmt(totals.profit)} <small class="${lp+0.05 >= targetProfit() ? 'ok' : 'bad'}">${Math.round(lp*10)/10}% of labor · ${Math.round(pPct*10)/10}% of contract${totals.discountAmount>0?' (after discount)':''}</small>`;

  } else {
    marginBox.style.display='none';
  }

  const roomsDiv = document.getElementById('summaryRooms'); roomsDiv.innerHTML="";
  state.projectRooms.forEach(inst=>{
    const t=totals.perRoom[inst.instanceId];
    if(!t || t.grand<=0) return;
    const row=document.createElement('div'); row.className='sum-row';
    row.innerHTML = `<span class="lbl">${inst.label}</span><span>${fmt(t.grand)}</span>`;
    roomsDiv.appendChild(row);
  });
  if(!roomsDiv.innerHTML){ roomsDiv.innerHTML = `<div class="sum-row"><span class="lbl">No line items yet</span><span>—</span></div>`; }
}

document.getElementById('discountType').addEventListener('change', (e)=>{
  if(!state.discount) state.discount={type:'percent',value:0};
  state.discount.type = e.target.value;
  renderSummary();
});
document.getElementById('commissionValue').addEventListener('change', (e)=>{
  const v = parseFloat(String(e.target.value).replace(/[^0-9.]/g,''));
  state.commissionPct = isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;
  renderAll();
});
function setProfitPct(v){
  if(!isFinite(v)){ renderAll(); return; }
  v = Math.min(70, Math.max(0, Math.round(v*10)/10));
  const f = solvePriceFactor(v);
  if(f===null){ alert(state.projectRooms.some(i=> roomTotalFor(i).subCost>0) ? 'That margin is too high with the current commission.' : 'Add some line items with sub costs first.'); renderAll(); return; }
  state.profitPct = v; state.priceFactor = Math.round(f*1e6)/1e6;
  renderAll();
}
document.getElementById('profitValue').addEventListener('change', (e)=> setProfitPct(parseFloat(String(e.target.value).replace(/[^0-9.]/g,''))));
const profitShown = ()=> parseFloat(document.getElementById('profitValue').value)||TARGET_PROFIT;
document.getElementById('profitDown').addEventListener('click', ()=> setProfitPct(Math.ceil(profitShown())-1));
document.getElementById('profitUp').addEventListener('click', ()=> setProfitPct(Math.floor(profitShown())+1));
document.getElementById('discountValue').addEventListener('change', (e)=>{
  if(!state.discount) state.discount={type:'percent',value:0};
  state.discount.value = parseFloat(e.target.value.replace(/[^0-9.]/g,''))||0;
  renderSummary();
});

function renderClientPreview(){
  document.getElementById('namePreview').textContent = state.client.name.trim() || t('newQuote');
  const slot = document.getElementById('discoverySummarySlot');
  slot.innerHTML = discoverySummaryHtml();
  const editBtn = document.getElementById('editDiscoveryBtn');
  if(editBtn){
    editBtn.onclick = ()=>{ state.screen='discovery'; state.discoveryStep=0; renderAll(); };
  }
}

/* =================================================================
   PROJECT AREA — unlocked once a job's status is "Sold".
   Schedule, invoices (record only), budget & allowance actual-cost
   tracking, payments received, and the two post-sale PDF exports.
================================================================= */
function uid(){ return 'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8); }

function paymentsTotal(){ return (state.project.payments||[]).filter(p=> p.status!=='open').reduce((s,p)=> s+(parseFloat(p.amount)||0), 0); }
function invoicesTotal(){ return (state.project.invoices||[]).reduce((s,p)=> s+(parseFloat(p.amount)||0), 0); }

function collectAllowanceItems(){
  ensureProjectData();
  const rows = [];
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType];
    if(!room) return;
    room.groups.forEach(g=>{
      g.items.forEach(it=>{
        if(!it.material) return;
        const k = inst.instanceId+"::"+it.id;
        const qty = inst.qty[k]||0;
        if(qty<=0) return;
        const price = getEffectivePrice(inst, it, k, qty);
        const charged = price*qty;
        const rec = state.project.allowanceActuals[k] || {};
        const hasActual = rec.actualCost!==undefined && rec.actualCost!==null && rec.actualCost!=='';
        rows.push({
          key:k, roomId:inst.instanceId, roomLabel:inst.label, cat: room.customOnly ? 'Allowances' : g.name, name:it.name, unit:it.unit, qty, charged,
          actualCost: hasActual ? parseFloat(rec.actualCost) : null,
          vendor: rec.vendor||'', notes: rec.notes||'',
        });
      });
    });
    (inst.custom||[]).forEach((c,ci)=>{
      if(!c.material) return;
      const k = inst.instanceId+"::custom::"+ci, qty = inst.qty[k]||0; if(qty<=0) return;
      const rec = state.project.allowanceActuals[k] || {};
      const hasActual = rec.actualCost!==undefined && rec.actualCost!==null && rec.actualCost!=='';
      rows.push({ key:k, roomId:inst.instanceId, roomLabel:inst.label, cat: room.customOnly ? (c.cat || (c.fromList && catalogGroupOfItem(c.fromList) ? categoryForGroup(catalogGroupOfItem(c.fromList)) : inferCategoryFromName(c.name))) : customGroupName(inst,c),
        name:c.name, unit:c.unit||'unit(s)', qty, charged: customPrice(c)*qty,
        actualCost: hasActual ? parseFloat(rec.actualCost) : null, vendor: rec.vendor||'', notes: rec.notes||'' });
    });
  });
  return rows;
}
function allowanceTotals(){
  const rows = collectAllowanceItems();
  let charged=0, actual=0, actualCount=0;
  rows.forEach(r=>{ charged+=r.charged; if(r.actualCost!==null){ actual+=r.actualCost; actualCount++; } });
  return { rows, charged, actual, actualCount, variance: charged-actual };
}

function renderProjectScreen(){
  ensureProjectData();
  document.getElementById('catNav').style.display='none';
  document.getElementById('summaryBar').style.display='none';
  const main = document.getElementById('mainArea');
  main.innerHTML = '';

  const totals = projectTotals();
  const paid = paymentsTotal();
  const contract = contractTotal();
  const balance = contract - paid;

  const head = document.createElement('div');
  head.className = 'project-head';
  head.innerHTML = `
    <div class="project-head-top">
      <button class="redo-btn" id="projBackBtn">← ${t('allJobs')}</button>
      <div class="project-title">
        <h1>${escapeHtml(state.client.name)||t('proj.untitled')}</h1>
        <p>${escapeHtml(state.client.address)||''}</p>
      </div>
    </div>
    <div class="project-stats">
      <div class="pstat"><span class="lbl">${t('proj.contract')}</span><span class="val">${fmt(contract)}</span></div>
      <div class="pstat"><span class="lbl">${t('pdf.paidToDate')}</span><span class="val">${fmt(paid)}</span></div>
      <div class="pstat"><span class="lbl">${t('proj.balance')}</span><span class="val${balance>0?' due':''}">${fmt(balance)}</span></div>
    </div>
    ${brandPickerHtml()}
  `;
  main.appendChild(head);
  wireBrandPicker(head);
  document.getElementById('projBackBtn').onclick = ()=> renderJobsScreen();

  const tabs = document.createElement('div');
  tabs.className = 'project-tabs';
  const tabDefs = [
    {key:'schedule', label:t('proj.schedule')},
    {key:'changeorders', label:t('proj.changeOrders')},
    {key:'payments', label:t('proj.invoices')},
    {key:'invoices', label:t('proj.subs')},
    {key:'budget', label:t('proj.budget')},
    {key:'export', label:t('proj.print')},
  ];
  tabDefs.forEach(t=>{
    const b = document.createElement('button');
    b.className = 'project-tab' + (state.projectTab===t.key ? ' active':'');
    b.textContent = t.label;
    b.onclick = ()=>{ state.projectTab = t.key; renderProjectScreen(); };
    tabs.appendChild(b);
  });
  main.appendChild(tabs);

  const body = document.createElement('div');
  body.className = 'project-body';
  main.appendChild(body);

  scheduleProjectAutosave();
  if(state.projectTab==='invoices') renderProjectInvoices(body);
  else if(state.projectTab==='budget') renderProjectBudget(body);
  else if(state.projectTab==='payments') renderProjectPayments(body);
  else if(state.projectTab==='changeorders') renderProjectChangeOrders(body);
  else if(state.projectTab==='export') renderProjectExport(body);
  else renderProjectSchedule(body);
}

/* =================================================================
   PRODUCTION SCHEDULE — Gantt + list, workday durations, linked tasks
   (finish-to-start with lag), drag to move / resize, auto-shift.
================================================================= */
const SCHED_PHASES = [
  {name:'Pre-Con',     color:'#1F2F4A'},
  {name:'Permits',     color:'#1E3A8A'},
  {name:'Demo',        color:'#B91C1C'},
  {name:'Rough-In',    color:'#B45309'},
  {name:'Inspections', color:'#6B21A8'},
  {name:'Drywall',     color:'#44403C'},
  {name:'Tile',        color:'#0F766E'},
  {name:'Cabinets',    color:'#9A3412'},
  {name:'Countertops', color:'#1D4ED8'},
  {name:'Flooring',    color:'#92400E'},
  {name:'Paint',       color:'#854D0E'},
  {name:'Finish',      color:'#15803D'},
  {name:'Close-Out',   color:'#115E59'},
  {name:'Other',       color:'#3F3F46'},
];
function phaseColor(p){ const f = SCHED_PHASES.find(x=>x.name===p); return f ? f.color : '#7f877a'; }

/* ---- date helpers (all dates are 'YYYY-MM-DD', handled in UTC so DST never shifts a day) ---- */
function dParse(s){ const [y,m,d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m-1, d)); }
function dFmt(dt){ return dt.toISOString().slice(0,10); }
function dAdd(s, n){ const dt = dParse(s); dt.setUTCDate(dt.getUTCDate()+n); return dFmt(dt); }
function dDiff(a, b){ return Math.round((dParse(b)-dParse(a))/86400000); } // b - a in calendar days
function todayStr(){ const t = new Date(); return dFmt(new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()))); }
function schedSettings(){ ensureProjectData(); if(!state.project.scheduleSettings) state.project.scheduleSettings = {workSat:false, view:'month', zoom:'day'}; return state.project.scheduleSettings; }
function isWorkday(s){ const dow = dParse(s).getUTCDay(); return (dow>=1 && dow<=5) || (dow===6 && schedSettings().workSat); }
function nextWorkday(s){ let d = s; for(let i=0;i<14 && !isWorkday(d);i++) d = dAdd(d,1); return d; }
function prevWorkday(s){ let d = s; for(let i=0;i<14 && !isWorkday(d);i++) d = dAdd(d,-1); return d; }
function addWorkdays(s, n){ // move n workdays from workday s (n may be negative)
  let d = s, step = n<0 ? -1 : 1, left = Math.abs(n);
  while(left>0){ d = dAdd(d, step); if(isWorkday(d)) left--; }
  return d;
}
function workdaysBetween(a, b){ // workdays strictly after a, up to and including b (b>=a); negative if b<a
  if(a===b) return 0;
  const sign = b>a ? 1 : -1; let d = a, n = 0;
  for(let i=0;i<4000 && d!==b;i++){ d = dAdd(d, sign); if(isWorkday(d)) n += sign; }
  return n;
}
function dateLocale(){ return getLang()==='es' ? 'es-419' : 'en-US'; }
function prettyDate(s, withDow){ if(!s) return '—'; return dParse(s).toLocaleDateString(dateLocale(), Object.assign({month:'short', day:'numeric', timeZone:'UTC'}, withDow?{weekday:'short'}:{})); }

/* ---- task model ---- */
function normalizeTask(t){
  if(t.start===undefined){ t.start = t.date || ''; delete t.date; }
  if(!(t.duration>=1)) t.duration = 1;
  t.duration = Math.round(t.duration);
  if(t.pred===undefined) t.pred = '';
  if(!(typeof t.lag==='number')) t.lag = 0;
  if(t.assignee===undefined) t.assignee = '';
  if(!t.phase) t.phase = 'Other';
  if(typeof t.progress!=='number') t.progress = t.done ? 100 : 0;
  t.done = t.progress>=100;
  if(t.notes===undefined) t.notes = '';
  return t;
}
function schedTasks(){ ensureProjectData(); state.project.schedule.forEach(normalizeTask); return state.project.schedule; }
function taskById(id){ return state.project.schedule.find(t=>t.id===id); }
function taskEnd(t){ if(!t.start) return ''; return addWorkdays(nextWorkday(t.start), t.duration-1); }
function descendantsOf(id){
  const out = new Set(), stack = [id];
  while(stack.length){ const cur = stack.pop(); state.project.schedule.forEach(t=>{ if(t.pred===cur && !out.has(t.id)){ out.add(t.id); stack.push(t.id); } }); }
  return out;
}
/* Linked tasks always start the next workday after their predecessor finishes (+ lag). */
function recomputeSchedule(){
  const tasks = schedTasks();
  tasks.forEach(t=>{ if(t.pred && !taskById(t.pred)) t.pred = ''; if(t.start) t.start = nextWorkday(t.start); });
  for(let pass=0; pass<tasks.length+1; pass++){
    let changed = false;
    tasks.forEach(t=>{
      if(!t.pred) return;
      const p = taskById(t.pred); if(!p || !p.start) return;
      const want = addWorkdays(taskEnd(p), 1 + (t.lag||0));
      const ns = nextWorkday(want);
      if(t.start!==ns){ t.start = ns; changed = true; }
    });
    if(!changed) break;
  }
  tasks.sort((a,b)=> (a.start||'9999').localeCompare(b.start||'9999') || (a.order||0)-(b.order||0));
}
function scheduleStats(){
  const tasks = schedTasks().filter(t=>t.start);
  if(!tasks.length) return null;
  const start = tasks.reduce((m,t)=> t.start<m ? t.start : m, tasks[0].start);
  const finish = tasks.reduce((m,t)=>{ const e = taskEnd(t); return e>m ? e : m; }, taskEnd(tasks[0]));
  const totalDur = tasks.reduce((s,t)=> s+t.duration, 0);
  const doneDur = tasks.reduce((s,t)=> s + t.duration*(t.progress/100), 0);
  const today = todayStr();
  const overdue = tasks.filter(t=> !t.done && taskEnd(t) < today).length;
  return { start, finish, workdays: workdaysBetween(prevWorkday(dAdd(start,-1)), finish), pct: totalDur ? Math.round(doneDur/totalDur*100) : 0, overdue };
}
function taskStatus(t){
  const today = todayStr();
  if(t.done) return {cls:'done', label:'Complete'};
  if(!t.start) return {cls:'nodate', label:'Not scheduled'};
  if(taskEnd(t) < today) return {cls:'late', label:'Overdue'};
  if(t.start <= today) return {cls:'active', label: t.progress ? `In progress · ${t.progress}%` : 'In progress'};
  return {cls:'upcoming', label:'Upcoming'};
}

/* ---- build from quote ---- */
const SCHED_TEMPLATE = [
  {key:'precon',  title:'Pre-construction meeting & selections', phase:'Pre-Con', dur:1, when:()=>true},
  {key:'permit',  title:'Permitting & approvals', phase:'Permits', dur:10, when:g=>/permit|engineering/i.test(g)},
  {key:'prep',    title:'Home prep & protection', phase:'Demo', dur:1, when:g=>/demo/i.test(g)},
  {key:'demo',    title:'Demolition & haul-off', phase:'Demo', dur:3, when:g=>/demo/i.test(g)},
  {key:'concrete',title:'Concrete & trenching', phase:'Rough-In', dur:2, when:g=>/concrete|trench/i.test(g)},
  {key:'framing', title:'Framing', phase:'Rough-In', dur:3, when:g=>/framing/i.test(g)},
  {key:'plumbR',  title:'Plumbing rough-in', phase:'Rough-In', dur:2, when:g=>/plumbing/i.test(g)},
  {key:'elecR',   title:'Electrical rough-in', phase:'Rough-In', dur:2, when:g=>/electrical/i.test(g)},
  {key:'roughI',  title:'Rough-in inspections', phase:'Inspections', dur:2, when:g=>/permit|engineering/i.test(g) && /plumbing|electrical|framing/i.test(g)},
  {key:'drywall', title:'Insulation & drywall', phase:'Drywall', dur:4, when:g=>/drywall/i.test(g)},
  {key:'wproof',  title:'Waterproofing & shower pan', phase:'Tile', dur:2, when:g=>/tile|shower|tub/i.test(g)},
  {key:'tile',    title:'Tile installation', phase:'Tile', dur:5, when:g=>/tile|shower|tub/i.test(g)},
  {key:'prime',   title:'Prime & first coat of paint', phase:'Paint', dur:2, when:g=>/paint/i.test(g)},
  {key:'cabs',    title:'Cabinet / vanity installation', phase:'Cabinets', dur:3, when:g=>/cabinet|vanity|closet/i.test(g)},
  {key:'ctT',     title:'Countertop template', phase:'Countertops', dur:1, when:g=>/countertop/i.test(g)},
  {key:'ctF',     title:'Countertop fabrication', phase:'Countertops', dur:7, when:g=>/countertop/i.test(g)},
  {key:'ctI',     title:'Countertop installation', phase:'Countertops', dur:1, when:g=>/countertop/i.test(g)},
  {key:'bsplash', title:'Backsplash tile', phase:'Tile', dur:2, when:g=>/backsplash/i.test(g)},
  {key:'floor',   title:'Flooring installation', phase:'Flooring', dur:4, when:g=>/floor/i.test(g)},
  {key:'plumbT',  title:'Plumbing trim-out & fixtures', phase:'Finish', dur:2, when:g=>/plumbing/i.test(g)},
  {key:'elecT',   title:'Electrical trim-out & fixtures', phase:'Finish', dur:1, when:g=>/electrical/i.test(g)},
  {key:'glass',   title:'Shower glass installation', phase:'Finish', dur:1, when:g=>/glass/i.test(g)},
  {key:'appl',    title:'Appliance installation', phase:'Finish', dur:1, when:g=>/appliance/i.test(g)},
  {key:'paintF',  title:'Final paint & touch-ups', phase:'Paint', dur:2, when:g=>/paint/i.test(g)},
  {key:'finalI',  title:'Final inspection', phase:'Inspections', dur:1, when:g=>/permit|engineering/i.test(g)},
  {key:'punch',   title:'Punch list', phase:'Close-Out', dur:2, when:()=>true},
  {key:'walk',    title:'Final walkthrough with client', phase:'Close-Out', dur:1, when:()=>true},
];
function activeQuoteGroups(){
  const names = [];
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType]; if(!room) return;
    room.groups.forEach(g=>{ if(g.items.some(it=> (inst.qty[inst.instanceId+"::"+it.id]||0)>0)) names.push(room.label+' '+g.name); });
    if((inst.custom||[]).length) names.push(room.label);
  });
  return names.join(' | ');
}
function buildScheduleFromQuote(startDate, replace){
  const g = activeQuoteGroups();
  if(replace) state.project.schedule = [];
  const list = state.project.schedule;
  // new tasks follow whichever existing task finishes last
  let prevId = '';
  list.filter(t=>t.start).forEach(t=>{ if(!prevId || taskEnd(t) > taskEnd(taskById(prevId))) prevId = t.id; });
  SCHED_TEMPLATE.filter(t=> t.when(g)).forEach(tpl=>{
    const t = normalizeTask({ id:uid(), title:tpl.title, phase:tpl.phase, duration:tpl.dur,
      start: prevId ? '' : nextWorkday(startDate || todayStr()), pred: prevId, lag:0, order:list.length });
    list.push(t); prevId = t.id;
  });
  recomputeSchedule();
}

/* ---- main render ---- */
function renderProjectSchedule(body){
  const S = schedSettings();
  recomputeSchedule();
  const tasks = schedTasks();
  const st = scheduleStats();
  body.innerHTML = `
    <div class="sched-summary">${st ? `
      <div><span class="lbl">${t('sched.start')}</span><span class="val">${prettyDate(st.start)}</span></div>
      <div><span class="lbl">${t('sched.finish')}</span><span class="val">${prettyDate(st.finish)}</span></div>
      <div><span class="lbl">${t('sched.workdays')}</span><span class="val">${st.workdays}</span></div>
      <div><span class="lbl">${t('sched.complete')}</span><span class="val">${st.pct}%</span></div>
      ${st.overdue ? `<div class="late"><span class="lbl">${t('sched.overdue')}</span><span class="val">${st.overdue}</span></div>` : ''}` :
      `<p class="sched-empty-lead">${t('sched.empty')}</p>`}
    </div>
    <div class="sched-toolbar">
      <button class="sched-btn primary" id="schedAdd">${t('sched.add')}</button>
      <button class="sched-btn" id="schedBuild">${tasks.length ? t('sched.addFromQuote') : t('sched.build')}</button>
      ${tasks.length ? `<button class="sched-btn" id="schedShift">${t('sched.shift')}</button><button class="sched-btn" id="schedPrint">${t('sched.print')}</button>` : ''}
    </div>
    <div class="sched-opts">
      <div class="sched-seg small" role="group" aria-label="View">
        <button data-view="month" class="${S.view==='month'?'on':''}">${t('sched.month')}</button>
        <button data-view="gantt" class="${S.view==='gantt'?'on':''}">${t('sched.gantt')}</button>
        <button data-view="list" class="${S.view==='list'?'on':''}">${t('sched.list')}</button>
      </div>
      ${S.view==='gantt' ? `<div class="sched-seg small" role="group" aria-label="Zoom">
        <button data-zoom="day" class="${S.zoom!=='week'?'on':''}">Days</button>
        <button data-zoom="week" class="${S.zoom==='week'?'on':''}">Weeks</button></div>` : ''}
      <label class="sched-sat"><input type="checkbox" id="schedSat" ${S.workSat?'checked':''}> Work Saturdays</label>
    </div>
    <div id="schedView"></div>
  `;
  document.getElementById('schedAdd').onclick = ()=> openTaskEditor(null);
  document.getElementById('schedBuild').onclick = ()=> openBuildSheet();
  const shiftBtn = document.getElementById('schedShift'); if(shiftBtn) shiftBtn.onclick = ()=> openShiftSheet();
  const printBtn = document.getElementById('schedPrint'); if(printBtn) printBtn.onclick = ()=> openPrintScheduleSheet();
  body.querySelectorAll('[data-view]').forEach(b=> b.onclick = ()=>{ S.view = b.dataset.view; renderProjectScreen(); });
  body.querySelectorAll('[data-zoom]').forEach(b=> b.onclick = ()=>{ S.zoom = b.dataset.zoom; renderProjectScreen(); });
  document.getElementById('schedSat').onchange = (e)=>{ S.workSat = e.target.checked; recomputeSchedule(); renderProjectScreen(); };

  const view = document.getElementById('schedView');
  if(S.view==='month'){ renderMonth(view, tasks); return; }
  if(!tasks.length){ view.innerHTML = ''; return; }
  if(S.view==='list') renderScheduleList(view, tasks); else renderGantt(view, tasks);
}

function renderScheduleList(view, tasks){
  let lastPhaseMonth = '';
  tasks.forEach(t=>{
    const month = t.start ? dParse(t.start).toLocaleDateString(dateLocale(),{month:'long', year:'numeric', timeZone:'UTC'}) : t('sched.notScheduled');
    if(month!==lastPhaseMonth){ const h = document.createElement('div'); h.className='sched-month'; h.textContent = month; view.appendChild(h); lastPhaseMonth = month; }
    const s = taskStatus(t);
    const pred = t.pred ? taskById(t.pred) : null;
    const row = document.createElement('div');
    row.className = 'sched-item ' + s.cls;
    row.style.setProperty('--phase', phaseColor(t.phase));
    row.innerHTML = `
      <label class="proj-check" title="Mark complete"><input type="checkbox" ${t.done?'checked':''} aria-label="Mark ${escapeHtml(t.title)} complete"></label>
      <div class="sched-item-main">
        <div class="sched-item-head"><div class="sched-item-title">${escapeHtml(t.title)}</div><span class="sched-status ${s.cls}">${s.label}</span></div>
        <div class="sched-item-sub">${t.start ? `${prettyDate(t.start,true)} → ${prettyDate(taskEnd(t),true)} · ${t.duration} day${t.duration>1?'s':''}` : 'No start date'}${t.assignee ? ' · '+escapeHtml(t.assignee) : ''}</div>
        <div class="sched-item-meta"><span class="phase-dot"></span>${escapeHtml(t.phase)}${pred ? ` · after ${escapeHtml(pred.title)}${t.lag? ` (${t.lag>0?'+':''}${t.lag}d)`:''}` : ''}</div>
        ${!t.done && t.progress>0 ? `<div class="sched-progress"><i style="width:${t.progress}%"></i></div>` : ''}
      </div>
      <button class="sched-edit" aria-label="Edit ${escapeHtml(t.title)}">›</button>`;
    row.querySelector('input').addEventListener('change', (e)=>{ t.progress = e.target.checked ? 100 : 0; t.done = e.target.checked; renderProjectScreen(); });
    row.querySelector('.sched-edit').onclick = ()=> openTaskEditor(t.id);
    row.querySelector('.sched-item-main').onclick = ()=> openTaskEditor(t.id);
    view.appendChild(row);
  });
}

/* =================================================================
   MONTH VIEW — full calendar like Buildertrend. Bars span the task's days,
   drag a bar to another day to move it, drag its right end to change the
   length, tap an empty day to add a task that starts there.
================================================================= */
function monthStartOf(s){ return s.slice(0,8)+'01'; }
function addMonths(first, n){ const d = dParse(first); d.setUTCMonth(d.getUTCMonth()+n); return dFmt(d).slice(0,8)+'01'; }
function monthCursor(){
  const S = schedSettings();
  if(!S.month || S.monthJob!==state.jobId){
    const today = todayStr(), st = scheduleStats();
    // open on this month while the job is running; otherwise on the month the job starts
    S.month = monthStartOf(st && (today < st.start || today > st.finish) ? st.start : today);
    S.monthJob = state.jobId;
  }
  return S.month;
}

function renderMonth(view, tasks){
  const S = schedSettings();
  const first = monthCursor();
  const today = todayStr();
  const firstDt = dParse(first);
  const gridStart = dAdd(first, -firstDt.getUTCDay());               // Sunday on/before the 1st
  const lastOfMonth = dAdd(addMonths(first,1), -1);
  const gridEnd = dAdd(lastOfMonth, 6 - dParse(lastOfMonth).getUTCDay()); // Saturday on/after the last
  const weeks = Math.round((dDiff(gridStart, gridEnd)+1)/7);
  const monthName = firstDt.toLocaleDateString(dateLocale(),{month:'long', year:'numeric', timeZone:'UTC'});
  const LANE_H = 22, TOP = 24;

  let weeksHtml = '';
  for(let w=0; w<weeks; w++){
    const ws = dAdd(gridStart, w*7), we = dAdd(ws, 6);
    // task segments that touch this week, packed into lanes
    const segs = tasks.filter(t=> t.start && t.start<=we && taskEnd(t)>=ws)
      .map(t=>{ const s = t.start<ws ? ws : t.start, e = taskEnd(t)>we ? we : taskEnd(t);
        return { t, s, e, c0: dDiff(ws,s), span: dDiff(s,e)+1, contL: t.start<ws, contR: taskEnd(t)>we }; })
      .sort((a,b)=> a.c0-b.c0 || b.span-a.span);
    const lanes = [];
    segs.forEach(sg=>{ let L = lanes.findIndex(endCol=> endCol < sg.c0); if(L<0){ L = lanes.length; lanes.push(-1); } lanes[L] = sg.c0+sg.span-1; sg.lane = L; });
    const h = Math.max(92, TOP + lanes.length*LANE_H + 8);
    let cells = '';
    for(let d=0; d<7; d++){
      const ds = dAdd(ws,d), dt = dParse(ds);
      const cls = ['m-cell', ds.slice(0,7)!==first.slice(0,7)?'out':'', !isWorkday(ds)?'off':'', ds===today?'today':''].join(' ');
      cells += `<div class="${cls}" data-date="${ds}"><span class="m-num">${dt.getUTCDate()===1 ? dt.toLocaleDateString(dateLocale(),{month:'short',timeZone:'UTC'})+' ' : ''}${dt.getUTCDate()}</span></div>`;
    }
    const bars = segs.map(sg=>{
      const s = taskStatus(sg.t);
      return `<div class="m-bar ${s.cls}${sg.contL?' cont-l':''}${sg.contR?' cont-r':''}" data-id="${sg.t.id}"
        style="left:calc(${sg.c0} * 100% / 7 + 2px);width:calc(${sg.span} * 100% / 7 - 4px);top:${TOP + sg.lane*LANE_H}px;--phase:${phaseColor(sg.t.phase)}"
        title="${escapeHtml(sg.t.title)} · ${prettyDate(sg.t.start)} → ${prettyDate(taskEnd(sg.t))}">
        <i class="m-fill" style="width:${sg.t.progress}%"></i><span class="m-lbl">${sg.t.done?'✓ ':''}${escapeHtml(sg.t.title)}</span>${sg.contR?'':'<span class="m-grip" aria-hidden="true"></span>'}</div>`;
    }).join('');
    weeksHtml += `<div class="m-week" style="height:${h}px"><div class="m-cells">${cells}</div>${bars}</div>`;
  }

  view.innerHTML = `
    <div class="m-nav">
      <button class="m-arrow" id="mPrev" aria-label="Previous month">‹</button>
      <div class="m-title">${monthName}</div>
      <button class="m-arrow" id="mNext" aria-label="Next month">›</button>
      <button class="sched-btn m-today" id="mToday">Today</button>
    </div>
    <p class="sched-hint">Drag a task to another day to move it. Drag its right end to change how long it takes. Tap an empty day to add a task there.</p>
    <div class="month">
      <div class="m-dow">${(getLang()==='es'?['dom','lun','mar','mié','jue','vie','sáb']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat']).map(d=>`<span>${d}</span>`).join('')}</div>
      ${weeksHtml}
    </div>`;
  view.querySelector('#mPrev').onclick = ()=>{ S.month = addMonths(first,-1); renderProjectScreen(); };
  view.querySelector('#mNext').onclick = ()=>{ S.month = addMonths(first,1); renderProjectScreen(); };
  view.querySelector('#mToday').onclick = ()=>{ S.month = monthStartOf(today); renderProjectScreen(); };
  // swipe left/right on the calendar to change months
  const cal = view.querySelector('.month'); let sx=null, sy=null;
  cal.addEventListener('touchstart', e=>{ if(e.target.closest('.m-bar')) return; sx=e.touches[0].clientX; sy=e.touches[0].clientY; }, {passive:true});
  cal.addEventListener('touchend', e=>{ if(sx===null) return; const dx=e.changedTouches[0].clientX-sx, dy=e.changedTouches[0].clientY-sy; sx=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.5){ S.month = addMonths(first, dx<0?1:-1); renderProjectScreen(); } }, {passive:true});
  view.querySelectorAll('.m-cell').forEach(c=> c.addEventListener('click', ()=> openTaskEditor(null, c.dataset.date)));
  view.querySelectorAll('.m-bar').forEach(bar=> attachMonthDrag(bar, view));
}

function cellAt(x, y){
  const els = document.elementsFromPoint(x, y);
  const c = els.find(el=> el.classList && el.classList.contains('m-cell'));
  return c ? c.dataset.date : null;
}
function attachMonthDrag(bar, view){
  const t = taskById(bar.dataset.id);
  let mode=null, moved=false, sx=0, sy=0, grabDate=null, ghost=null, target=null, pid=null;
  const clearHi = ()=> view.querySelectorAll('.m-cell.drop').forEach(c=> c.classList.remove('drop'));
  const hiRange = (a, b)=>{ clearHi(); if(!a||!b) return; const lo = a<b?a:b, hi = a<b?b:a;
    view.querySelectorAll('.m-cell').forEach(c=>{ if(c.dataset.date>=lo && c.dataset.date<=hi) c.classList.add('drop'); }); };
  bar.addEventListener('pointerdown', (e)=>{
    if(e.button!==undefined && e.button!==0) return;
    const r = bar.getBoundingClientRect();
    mode = (!bar.classList.contains('cont-r') && r.right - e.clientX < 14) ? 'resize' : 'move';
    sx = e.clientX; sy = e.clientY; moved = false; target = null;
    grabDate = cellAt(e.clientX, e.clientY);
    pid = e.pointerId; bar.setPointerCapture(pid); e.preventDefault();
  });
  bar.addEventListener('pointermove', (e)=>{
    if(!mode) return;
    if(!moved && Math.hypot(e.clientX-sx, e.clientY-sy) < 6) return;
    if(!moved){
      moved = true; bar.classList.add('dragging');
      if(mode==='move'){ ghost = bar.cloneNode(true); ghost.classList.add('m-ghost'); ghost.style.width = bar.offsetWidth+'px'; document.body.appendChild(ghost); }
    }
    if(ghost){ ghost.style.left = (e.clientX - 20)+'px'; ghost.style.top = (e.clientY - 11)+'px'; }
    target = cellAt(e.clientX, e.clientY);
    if(!target || !grabDate) { clearHi(); return; }
    if(mode==='move'){ const d = dDiff(grabDate, target); const ns = nextWorkday(dAdd(t.start, d)); hiRange(ns, addWorkdays(ns, t.duration-1)); }
    else hiRange(t.start, target < t.start ? t.start : target);
  });
  const end = ()=>{
    if(!mode) return;
    const m = mode; mode = null; bar.classList.remove('dragging'); clearHi();
    if(ghost){ ghost.remove(); ghost = null; }
    try{ bar.releasePointerCapture(pid); }catch(_){}
    if(!moved){ openTaskEditor(t.id); return; }
    if(!target || !grabDate){ return; }
    if(m==='move'){
      const d = dDiff(grabDate, target); if(!d) return;
      const ns = nextWorkday(dAdd(t.start, d));
      if(t.pred && taskById(t.pred)){ t.lag = workdaysBetween(taskEnd(taskById(t.pred)), ns) - 1; } else t.start = ns;
      recomputeSchedule(); renderProjectScreen(); showToast(`Moved to ${prettyDate(t.start,true)}${state.project.schedule.some(x=>x.pred===t.id)?' — linked tasks followed':''}`);
    } else {
      const newEnd = prevWorkday(target < t.start ? t.start : target);
      const dur = Math.max(1, workdaysBetween(t.start, newEnd) + 1);
      if(dur===t.duration) return;
      t.duration = dur; recomputeSchedule(); renderProjectScreen(); showToast(`${t.title}: ${dur} workday${dur>1?'s':''}`);
    }
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', ()=>{ mode=null; bar.classList.remove('dragging'); clearHi(); if(ghost){ ghost.remove(); ghost=null; } });
  bar.addEventListener('click', e=> e.stopPropagation()); // don't trigger the day's "add task"
}

/* =================================================================
   PRINTABLE SCHEDULE CALENDAR (client-facing) — one month per landscape page
================================================================= */
function monthGridData(first, tasks){
  const firstDt = dParse(first);
  const gridStart = dAdd(first, -firstDt.getUTCDay());
  const lastOfMonth = dAdd(addMonths(first,1), -1);
  const gridEnd = dAdd(lastOfMonth, 6 - dParse(lastOfMonth).getUTCDay());
  const weeks = [];
  for(let ws = gridStart; ws <= gridEnd; ws = dAdd(ws,7)){
    const we = dAdd(ws,6);
    const segs = tasks.filter(t=> t.start && t.start<=we && taskEnd(t)>=ws)
      .map(t=>{ const s = t.start<ws?ws:t.start, e = taskEnd(t)>we?we:taskEnd(t);
        return { t, c0:dDiff(ws,s), span:dDiff(s,e)+1, contL:t.start<ws, contR:taskEnd(t)>we }; })
      .sort((a,b)=> a.c0-b.c0 || b.span-a.span);
    const lanes = [];
    segs.forEach(sg=>{ let L = lanes.findIndex(c=> c < sg.c0); if(L<0){ L=lanes.length; lanes.push(-1); } lanes[L] = sg.c0+sg.span-1; sg.lane = L; });
    weeks.push({ ws, segs, lanes: lanes.length });
  }
  return weeks;
}

function buildScheduleCalendarDocHtml(opts){
  opts = opts || {};
  recomputeSchedule();
  const tasks = schedTasks().filter(t=> t.start);
  const st = scheduleStats();
  const c = state.client;
  const months = [];
  if(st){ for(let m = monthStartOf(st.start); m <= monthStartOf(st.finish); m = addMonths(m,1)) months.push(m); }
  const phasesUsed = SCHED_PHASES.filter(p=> tasks.some(t=> t.phase===p.name));
  const LANE = 19, TOP = 21;

  const headHtml = (sub)=> `
    <header class="cal-head">
      ${wordmarkHtml()}
      <div class="cal-head-mid"><div class="cal-kicker">Project Schedule</div><div class="cal-month">${sub}</div></div>
      <div class="cal-head-right"><b>${escapeHtml(c.name)||'—'}</b><span>${escapeHtml(c.address)||''}</span>
        <span>${st ? `${docDate(st.start)} – ${docDate(st.finish)}` : ''}</span></div>
    </header>`;
  const legendHtml = phasesUsed.length ? `<div class="cal-legend">${phasesUsed.map(p=>`<span><i style="--phase:${p.color}"></i>${p.name}</span>`).join('')}</div>` : '';

  const pages = months.map(first=>{
    const weeks = monthGridData(first, tasks);
    const label = dParse(first).toLocaleDateString(dateLocale(),{month:'long', year:'numeric', timeZone:'UTC'});
    const rows = weeks.map(w=>{
      const h = Math.max(weeks.length>5 ? 84 : 100, TOP + w.lanes*LANE + 6);
      let cells = '';
      for(let d=0; d<7; d++){
        const ds = dAdd(w.ws,d), dt = dParse(ds);
        cells += `<div class="cal-cell${ds.slice(0,7)!==first.slice(0,7)?' out':''}${!isWorkday(ds)?' off':''}"><span>${dt.getUTCDate()}</span></div>`;
      }
      const bars = w.segs.map(sg=> `<div class="cal-bar${sg.contL?' cl':''}${sg.contR?' cr':''}${sg.t.done?' done':''}" style="left:calc(${sg.c0} * 100% / 7 + 2px);width:calc(${sg.span} * 100% / 7 - 4px);top:${TOP+sg.lane*LANE}px;--phase:${phaseColor(sg.t.phase)}">${sg.t.done?'✓ ':''}${escapeHtml(sg.t.title)}${opts.assignees && sg.t.assignee && !sg.contL ? ` <em>· ${escapeHtml(sg.t.assignee)}</em>` : ''}</div>`).join('');
      return `<div class="cal-week" style="height:${h}px"><div class="cal-cells">${cells}</div>${bars}</div>`;
    }).join('');
    return `<section class="cal-page">${headHtml(label)}
      <div class="cal-grid"><div class="cal-dow">${(getLang()==='es'?['domingo','lunes','martes','miércoles','jueves','viernes','sábado']:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']).map(d=>`<span>${d}</span>`).join('')}</div>${rows}</div>
      ${legendHtml}
      <footer class="cal-foot">${COMPANY.legalName} · ${COMPANY.phone} · ${COMPANY.website}<span>Dates are estimates and may shift with inspections, deliveries and weather. We'll keep you updated.</span></footer>
    </section>`;
  }).join('');

  let listPage = '';
  if(opts.list && tasks.length){
    const rows = tasks.map(t=> `<tr><td>${prettyDate(t.start,true)}</td><td>${prettyDate(taskEnd(t),true)}</td><td class="n">${t.duration}</td>
      <td><i class="dot" style="--phase:${phaseColor(t.phase)}"></i>${escapeHtml(t.title)}</td>${opts.assignees?`<td>${escapeHtml(t.assignee)||'—'}</td>`:''}<td>${t.done?'Complete':(t.progress?t.progress+'%':'')}</td></tr>`).join('');
    listPage = `<section class="cal-page list">${headHtml('All tasks')}
      <table class="cal-table"><thead><tr><th>Start</th><th>Finish</th><th class="n">Workdays</th><th>Task</th>${opts.assignees?'<th>Assigned to</th>':''}<th>Status</th></tr></thead><tbody>${rows}</tbody></table>
      <footer class="cal-foot">${COMPANY.legalName} · ${COMPANY.phone} · ${COMPANY.website}<span>Dates are estimates and may shift with inspections, deliveries and weather.</span></footer>
    </section>`;
  }

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1100">
<title>Project Schedule — ${escapeHtml(c.name||'')}</title>
<style>
  @page{size:letter landscape;margin:0.35in;}
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{margin:0;background:#e9e6de;font-family:Arial,Helvetica,sans-serif;color:#22261c;}
  .pr-print-btn{display:block;width:280px;margin:22px auto;padding:13px;background:#404a2d;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;}
  body > .doc-bar{margin:0 0 22px;}
  .cal-page{width:10.3in;min-height:7.8in;margin:0 auto 24px;background:#fff;padding:0.3in 0.35in;box-shadow:0 2px 14px rgba(0,0,0,.12);display:flex;flex-direction:column;}
  .cal-head{display:flex;align-items:center;gap:18px;border-bottom:2.5px solid #a87640;padding-bottom:10px;margin-bottom:12px;}
  .cal-head img{height:46px;width:auto;}
  .cal-head-mid{flex:1;}
  .cal-kicker{font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:#8a5f30;font-weight:700;}
  .cal-month{font-size:24px;font-weight:700;color:#2f3721;margin-top:2px;}
  .cal-head-right{text-align:right;font-size:11px;color:#555;line-height:1.45;display:flex;flex-direction:column;}
  .cal-head-right b{font-size:13px;color:#22261c;}
  .cal-grid{border:1px solid #cfc9b8;border-radius:4px;overflow:hidden;}
  .cal-dow{display:grid;grid-template-columns:repeat(7,1fr);background:#404a2d;}
  .cal-dow span{color:#fff;font-size:10px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;text-align:center;padding:5px 0;}
  .cal-week{position:relative;border-top:1px solid #c9c2ae;break-inside:avoid;}
  .cal-week .cal-cells{z-index:0;} .cal-bar{z-index:1;}
  .cal-cells{position:absolute;inset:0;display:grid;grid-template-columns:repeat(7,1fr);}
  .cal-cell{border-right:1px solid #e4dfcf;padding:3px 5px;}
  .cal-cell:last-child{border-right:none;}
  .cal-cell span{font-size:11px;font-weight:700;color:#555;}
  .cal-cell.off{background:#f5f2ea;}
  .cal-cell.out span{color:#c3bda9;}
  .cal-bar{position:absolute;height:17px;line-height:15px;font-size:9.5px;font-weight:700;color:#22261c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 5px;border-radius:3px;
    background:color-mix(in srgb, var(--phase) 24%, #fff);border:1px solid color-mix(in srgb, var(--phase) 70%, #fff);border-left:4px solid var(--phase);}
  .cal-bar.cl{border-left-width:1px;border-left-style:dashed;border-top-left-radius:0;border-bottom-left-radius:0;}
  .cal-bar.cr{border-right-style:dashed;border-top-right-radius:0;border-bottom-right-radius:0;}
  .cal-bar.done{opacity:.6;}
  .cal-bar em{font-style:normal;font-weight:400;color:#555;}
  .cal-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:10px;color:#444;}
  .cal-legend i,.dot{display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--phase);margin-right:5px;vertical-align:-1px;}
  .cal-foot{margin-top:auto;padding-top:10px;font-size:9.5px;color:#777;display:flex;justify-content:space-between;gap:20px;}
  .cal-table{width:100%;border-collapse:collapse;font-size:11px;}
  .cal-table th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.5px;color:#8a5f30;border-bottom:2px solid #a87640;padding:5px 6px;}
  .cal-table td{padding:5px 6px;border-bottom:1px solid #eee;}
  .cal-table .n{text-align:center;}
  .cal-empty{padding:40px;text-align:center;color:#888;}
  @media print{
    body{background:#fff;}
    .pr-print-btn{display:none !important;}
    .cal-page{width:auto;min-height:7.75in;margin:0;padding:0;box-shadow:none;break-after:page;page-break-after:always;}
    .cal-page:last-child{break-after:auto;page-break-after:auto;}
  }
</style></head><body>
<button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>
${pages || '<section class="cal-page"><p class="cal-empty">No scheduled tasks yet.</p></section>'}${listPage}
</body></html>`;
}

function openPrintScheduleSheet(){
  const st = scheduleStats();
  if(!st){ alert('Add tasks with dates to the schedule first.'); return; }
  let months = 0; for(let m = monthStartOf(st.start); m <= monthStartOf(st.finish); m = addMonths(m,1)) months++;
  openSheet('Print schedule', `
    <p class="f-help">Makes a landscape calendar — ${months} month${months>1?'s':''}, ${docDate(st.start)} to ${docDate(st.finish)} — ready to print or save as a PDF for the client.</p>
    <label class="f-check"><input type="checkbox" id="pcList" checked> Add a page listing every task with its dates</label>
    <label class="f-check"><input type="checkbox" id="pcWho"> Show who's assigned to each task</label>
    ${brandPickerHtml()}
    <label class="doc-lang">${t('docLang')} <select data-doclang="schedule"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label>
    <div class="sheet-actions"><button class="sheet-save" id="pcGo">Create calendar</button></div>`, (wrap)=>{
    wireBrandPicker(wrap);
    bindDocLang(wrap);
    wrap.querySelector('#pcGo').onclick = ()=>{
      const html = withDocLang(selectedDocLang(wrap, 'schedule'), () => buildScheduleCalendarDocHtml({ list: wrap.querySelector('#pcList').checked, assignees: wrap.querySelector('#pcWho').checked }));
      closeSheet();
      openOrDownloadDocument(html, 'SiteBid-Schedule');
    };
  });
}

let ganttView = {};
function renderGantt(view, tasks){
  const S = schedSettings();
  const W = S.zoom==='week' ? 12 : 30;     // px per calendar day
  const ROW = 40, NAME_W = 132;
  const dated = tasks.filter(t=>t.start);
  const today = todayStr();
  let from = dated.length ? dated.reduce((m,t)=> t.start<m?t.start:m, dated[0].start) : today;
  let to = dated.length ? dated.reduce((m,t)=>{ const e=taskEnd(t); return e>m?e:m; }, taskEnd(dated[0])) : dAdd(today, 21);
  from = dAdd(from, -3); to = dAdd(to, 10);
  if(dDiff(from,to) < 35) to = dAdd(from, 35);
  // align start to a Monday for clean week headers
  const dow = dParse(from).getUTCDay(); from = dAdd(from, -((dow+6)%7));
  const days = dDiff(from, to) + 1;
  const width = days*W;

  // header: months + days (or week starts)
  let monthsHtml = '', daysHtml = '', d = from, i = 0;
  while(i < days){
    const dt = dParse(d), m = dt.getUTCMonth(), y = dt.getUTCFullYear();
    let span = 0, dd = d; while(i+span<days && dParse(dd).getUTCMonth()===m){ span++; dd = dAdd(dd,1); }
    monthsHtml += `<div class="g-month" style="left:${i*W}px;width:${span*W}px"><span>${dt.toLocaleDateString(dateLocale(),{month:'short', timeZone:'UTC'})} ${y}</span></div>`;
    i += span; d = dd;
  }
  for(let k=0;k<days;k++){
    const ds = dAdd(from,k), dt = dParse(ds);
    if(S.zoom==='week'){ if(dt.getUTCDay()===1) daysHtml += `<div class="g-day wk" style="left:${k*W}px;width:${7*W}px">${dt.getUTCDate()}</div>`; }
    else daysHtml += `<div class="g-day${isWorkday(ds)?'':' off'}${ds===today?' today':''}" style="left:${k*W}px;width:${W}px"><b>${'SMTWTFS'[dt.getUTCDay()]}</b>${dt.getUTCDate()}</div>`;
  }
  // background: non-workdays + today line
  let bgHtml = '';
  for(let k=0;k<days;k++){ const ds = dAdd(from,k); if(!isWorkday(ds)) bgHtml += `<div class="g-off" style="left:${k*W}px;width:${W}px"></div>`; }
  const todayIdx = dDiff(from, today);
  if(todayIdx>=0 && todayIdx<days) bgHtml += `<div class="g-today" style="left:${todayIdx*W + W/2}px"></div>`;

  const rowsHtml = tasks.map((t, idx)=>{
    const s = taskStatus(t);
    let bar = '';
    if(t.start){
      const left = dDiff(from, t.start)*W, w = (dDiff(t.start, taskEnd(t))+1)*W;
      bar = `<div class="g-bar ${s.cls}" data-id="${t.id}" style="left:${left}px;width:${w}px;--phase:${phaseColor(t.phase)}" title="${escapeHtml(t.title)}">
        <i class="g-fill" style="width:${t.progress}%"></i><span class="g-bar-lbl">${t.duration}d</span><span class="g-grip" aria-hidden="true"></span></div>`;
    }
    return `<div class="g-row">
      <button class="g-name ${s.cls}" data-edit="${t.id}"><span class="phase-dot" style="--phase:${phaseColor(t.phase)}"></span><span class="g-name-t">${escapeHtml(t.title)}</span>${s.cls==='late'?'<span class="g-flag">Late</span>':''}${t.done?'<span class="g-flag ok">✓</span>':''}</button>
      <div class="g-track" style="width:${width}px">${bar}</div></div>`;
  }).join('');

  // dependency arrows
  const pos = {}; tasks.forEach((t,idx)=>{ if(t.start) pos[t.id] = {idx, l: dDiff(from,t.start)*W, r:(dDiff(from,taskEnd(t))+1)*W}; });
  let arrows = '';
  tasks.forEach(t=>{
    if(!t.pred || !pos[t.id] || !pos[t.pred]) return;
    const a = pos[t.pred], b = pos[t.id];
    const y1 = a.idx*ROW + ROW/2, y2 = b.idx*ROW + ROW/2, x1 = a.r, x2 = b.l;
    const mx = x1 + 6;
    arrows += `<path d="M${x1} ${y1} H${mx} V${y2} H${x2-2}" /><path class="hd" d="M${x2-6} ${y2-4} L${x2} ${y2} L${x2-6} ${y2+4}" />`;
  });

  view.innerHTML = `
    <p class="sched-hint">Drag a bar to move it. Drag its right edge to change the length. Tap a task to edit. Linked tasks move with it.</p>
    <div class="gantt" style="--name-w:${NAME_W}px">
      <div class="g-scroll">
        <div class="g-inner" style="width:${NAME_W+width}px">
          <div class="g-head"><div class="g-corner">Task</div><div class="g-head-tl" style="width:${width}px"><div class="g-months">${monthsHtml}</div><div class="g-days">${daysHtml}</div></div></div>
          <div class="g-body" style="height:${tasks.length*ROW}px">
            <div class="g-bg" style="left:${NAME_W}px;width:${width}px">${bgHtml}</div>
            <svg class="g-links" style="left:${NAME_W}px" width="${width}" height="${tasks.length*ROW}" aria-hidden="true">${arrows}</svg>
            ${rowsHtml}
          </div>
        </div>
      </div>
    </div>`;

  const scroller = view.querySelector('.g-scroll');
  if(ganttView.job===state.jobId && ganttView.zoom===S.zoom && ganttView.leftDate){
    scroller.scrollLeft = Math.max(0, dDiff(from, ganttView.leftDate)*W);
  } else { // first look: today (or the first task) near the left edge
    const firstStart = dated.length ? dated.reduce((m,t)=> t.start<m?t.start:m, dated[0].start) : today;
    const focusIdx = (today >= dAdd(firstStart,-1) && todayIdx>=0 && todayIdx<days) ? todayIdx : dDiff(from, firstStart);
    scroller.scrollLeft = Math.max(0, focusIdx*W - 3*W);
  }
  const remember = ()=>{ ganttView = {job: state.jobId, zoom: S.zoom, leftDate: dAdd(from, Math.round(scroller.scrollLeft/W))}; };
  remember(); scroller.addEventListener('scroll', remember, {passive:true});
  view.querySelectorAll('[data-edit]').forEach(b=> b.onclick = ()=> openTaskEditor(b.dataset.edit));
  view.querySelectorAll('.g-bar').forEach(bar=> attachBarDrag(bar, W));
}

function attachBarDrag(bar, W){
  const t = taskById(bar.dataset.id);
  let sx = 0, mode = null, moved = false, baseLeft = 0, baseW = 0, pid = null;
  bar.addEventListener('pointerdown', (e)=>{
    if(e.button!==undefined && e.button!==0) return;
    const rect = bar.getBoundingClientRect();
    mode = (rect.right - e.clientX) < 14 ? 'resize' : 'move';
    sx = e.clientX; moved = false; baseLeft = parseFloat(bar.style.left); baseW = parseFloat(bar.style.width);
    pid = e.pointerId; bar.setPointerCapture(pid); bar.classList.add('dragging');
    e.preventDefault();
  });
  bar.addEventListener('pointermove', (e)=>{
    if(!mode) return;
    const dx = e.clientX - sx;
    if(Math.abs(dx) > 4) moved = true;
    const snap = Math.round(dx / W) * W;
    if(mode==='move') bar.style.left = (baseLeft + snap)+'px';
    else bar.style.width = Math.max(W, baseW + snap)+'px';
  });
  const finish = (e)=>{
    if(!mode) return;
    const m = mode; mode = null; bar.classList.remove('dragging');
    try{ bar.releasePointerCapture(pid); }catch(_){}
    if(!moved){ openTaskEditor(t.id); return; }
    const dDays = Math.round((e.clientX - sx) / W);
    if(dDays===0){ renderProjectScreen(); return; }
    if(m==='move'){
      const newStart = nextWorkday(dAdd(t.start, dDays));
      if(t.pred && taskById(t.pred)){ // keep the link, change the gap
        const p = taskById(t.pred);
        t.lag = workdaysBetween(taskEnd(p), newStart) - 1;
      } else t.start = newStart;
    } else {
      const newEnd = prevWorkday(dAdd(taskEnd(t), dDays));
      t.duration = Math.max(1, workdaysBetween(t.start, newEnd < t.start ? t.start : newEnd) + 1);
    }
    recomputeSchedule();
    renderProjectScreen();
    showToast(m==='move' ? 'Task moved — linked tasks updated' : 'Duration updated');
  };
  bar.addEventListener('pointerup', finish);
  bar.addEventListener('pointercancel', ()=>{ mode = null; bar.classList.remove('dragging'); renderProjectScreen(); });
}

/* ---- bottom sheets ---- */
function openSheet(title, innerHtml, onMount){
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap'; wrap.id = 'sheetWrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="sheet-head"><h2>${escapeHtml(title)}</h2><button class="sheet-x" type="button">Close</button></div>
      <div class="sheet-body">${innerHtml}</div></div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e)=>{ if(e.target===wrap) closeSheet(); });
  wrap.querySelector('.sheet-x').onclick = closeSheet;
  document.addEventListener('keydown', sheetEsc);
  if(onMount) onMount(wrap);
  const first = wrap.querySelector('input,select,textarea'); if(first && !('ontouchstart' in window)) first.focus();
}
function sheetEsc(e){ if(e.key==='Escape') closeSheet(); }
function closeSheet(){ const w = document.getElementById('sheetWrap'); if(w) w.remove(); document.removeEventListener('keydown', sheetEsc); }

function openTaskEditor(id, presetStart){
  const t = id ? taskById(id) : null;
  const isNew = !t;
  const d = t ? Object.assign({}, t) : normalizeTask({ id:uid(), title:'', phase:'Other', duration:1, start: nextWorkday(todayStr()), pred:'' });
  if(isNew && presetStart){ d.start = nextWorkday(presetStart); }
  else if(isNew && state.project.schedule.length){ const last = state.project.schedule[state.project.schedule.length-1]; d.pred = last.id; d.phase = last.phase; }
  const blocked = t ? descendantsOf(t.id) : new Set();
  const predOpts = state.project.schedule.filter(x=> x.id!==d.id && !blocked.has(x.id))
    .map(x=> `<option value="${x.id}" ${x.id===d.pred?'selected':''}>${escapeHtml(x.title)}${x.start?` (ends ${prettyDate(taskEnd(x))})`:''}</option>`).join('');
  const people = Array.from(new Set(state.project.schedule.map(x=>x.assignee).concat((state.project.invoices||[]).map(i=>i.vendor)).filter(Boolean)));
  openSheet(isNew ? 'New task' : 'Edit task', `
    <label class="f"><span>Task</span><input id="tTitle" type="text" value="${escapeHtml(d.title)}" placeholder="e.g. Plumbing rough-in"></label>
    <div class="f2">
      <label class="f"><span>Phase</span><select id="tPhase">${SCHED_PHASES.map(p=>`<option ${p.name===d.phase?'selected':''}>${p.name}</option>`).join('')}</select></label>
      <label class="f"><span>Assigned to</span><input id="tWho" type="text" list="tWhoList" value="${escapeHtml(d.assignee)}" placeholder="Sub or crew"><datalist id="tWhoList">${people.map(p=>`<option value="${escapeHtml(p)}">`).join('')}</datalist></label>
    </div>
    <label class="f"><span>Starts after (linked task)</span><select id="tPred"><option value="">— Not linked: pick a start date —</option>${predOpts}</select></label>
    <div class="f2">
      <label class="f" id="tStartWrap"><span>Start date</span><input id="tStart" type="date" value="${d.start||''}"></label>
      <label class="f" id="tLagWrap"><span>Gap after it (workdays)</span><input id="tLag" type="number" step="1" value="${d.lag||0}"></label>
      <label class="f"><span>Duration (workdays)</span><input id="tDur" type="number" min="1" step="1" value="${d.duration}"></label>
    </div>
    <p class="f-calc" id="tCalc"></p>
    <label class="f"><span>Progress — <b id="tPctLbl">${d.progress}%</b></span><input id="tPct" type="range" min="0" max="100" step="10" value="${d.progress}"></label>
    <label class="f"><span>Notes</span><textarea id="tNotes" rows="3" placeholder="Materials, access, inspection #…">${escapeHtml(d.notes)}</textarea></label>
    <div class="sheet-actions">
      ${isNew ? '' : '<button class="sheet-del" id="tDel">Delete</button>'}
      <button class="sheet-save" id="tSave">${isNew ? 'Add task' : 'Save'}</button>
    </div>`, (wrap)=>{
    const $ = (sel)=> wrap.querySelector(sel);
    const preview = ()=>{
      const pred = $('#tPred').value;
      $('#tStartWrap').style.display = pred ? 'none' : '';
      $('#tLagWrap').style.display = pred ? '' : 'none';
      const dur = Math.max(1, parseInt($('#tDur').value,10)||1);
      let start = '';
      if(pred){ const p = taskById(pred); if(p && p.start) start = nextWorkday(addWorkdays(taskEnd(p), 1 + (parseInt($('#tLag').value,10)||0))); }
      else if($('#tStart').value) start = nextWorkday($('#tStart').value);
      $('#tCalc').textContent = start ? `${prettyDate(start,true)} → ${prettyDate(addWorkdays(start, dur-1),true)}` : 'Pick a start date to place it on the schedule.';
    };
    ['#tPred','#tStart','#tLag','#tDur'].forEach(s=> $(s).addEventListener('input', preview));
    $('#tPct').addEventListener('input', (e)=> $('#tPctLbl').textContent = e.target.value+'%');
    preview();
    $('#tSave').onclick = ()=>{
      const title = $('#tTitle').value.trim();
      if(!title){ $('#tTitle').focus(); $('#tTitle').classList.add('err'); return; }
      const rec = t || d;
      rec.title = title; rec.phase = $('#tPhase').value; rec.assignee = $('#tWho').value.trim();
      rec.pred = $('#tPred').value; rec.lag = parseInt($('#tLag').value,10)||0;
      rec.duration = Math.max(1, parseInt($('#tDur').value,10)||1);
      if(!rec.pred) rec.start = $('#tStart').value || '';
      rec.progress = parseInt($('#tPct').value,10)||0; rec.done = rec.progress>=100;
      rec.notes = $('#tNotes').value.trim();
      if(isNew){ rec.order = state.project.schedule.length; state.project.schedule.push(rec); }
      recomputeSchedule(); closeSheet(); renderProjectScreen();
    };
    const del = $('#tDel');
    if(del) del.onclick = ()=>{
      const kids = state.project.schedule.filter(x=> x.pred===t.id);
      if(!confirm(`Delete "${t.title}"?` + (kids.length ? `\n\n${kids.length} linked task(s) will be re-linked to what this one followed.` : ''))) return;
      kids.forEach(k=>{ k.pred = t.pred; if(!t.pred){ k.start = t.start; } });
      state.project.schedule = state.project.schedule.filter(x=> x.id!==t.id);
      recomputeSchedule(); closeSheet(); renderProjectScreen();
    };
  });
}

function openBuildSheet(){
  const g = activeQuoteGroups();
  const picks = SCHED_TEMPLATE.filter(t=> t.when(g));
  const has = state.project.schedule.length>0;
  const defStart = nextWorkday(dAdd(todayStr(), 7));
  openSheet(has ? 'Add tasks from the quote' : 'Build schedule from the quote', `
    <p class="f-help">Creates ${picks.length} linked tasks based on what's in this job's quote. Every duration and date can be changed after.</p>
    <ul class="build-list">${picks.map(p=>`<li><span class="phase-dot" style="--phase:${phaseColor(p.phase)}"></span>${escapeHtml(p.title)} <em>${p.dur}d</em></li>`).join('')}</ul>
    ${has ? '' : `<label class="f"><span>Job start date</span><input id="bStart" type="date" value="${defStart}"></label>`}
    ${has ? `<label class="f-check"><input type="checkbox" id="bReplace"> Replace the current schedule (otherwise these are added after the last task)</label>` : ''}
    <div class="sheet-actions"><button class="sheet-save" id="bGo">${has ? 'Add tasks' : 'Build schedule'}</button></div>`, (wrap)=>{
    wrap.querySelector('#bGo').onclick = ()=>{
      const replace = has && wrap.querySelector('#bReplace').checked;
      if(replace && !confirm('Replace every task on this schedule?')) return;
      let start = has ? '' : (wrap.querySelector('#bStart').value || defStart);
      if(replace){ const firstStart = (scheduleStats()||{}).start || defStart; start = firstStart; }
      buildScheduleFromQuote(start, replace || !has);
      closeSheet(); renderProjectScreen(); showToast('Schedule built — adjust anything as needed');
    };
  });
}

function openShiftSheet(){
  const tasks = schedTasks();
  const roots = tasks.filter(t=> !t.pred && !t.done && t.start);
  const notStarted = roots.filter(t=> t.start >= todayStr());
  openSheet('Shift schedule', `
    <p class="f-help">Rain day, late delivery, failed inspection? Push the remaining work by a number of workdays. Linked tasks follow automatically.</p>
    <div class="f2">
      <label class="f"><span>Workdays (use − to pull in)</span><input id="sDays" type="number" step="1" value="1"></label>
      <label class="f"><span>Which tasks</span><select id="sWhich"><option value="upcoming">Not started yet (${notStarted.length} unlinked)</option><option value="open">All unfinished (${roots.length} unlinked)</option></select></label>
    </div>
    <div class="sheet-actions"><button class="sheet-save" id="sGo">Shift</button></div>`, (wrap)=>{
    wrap.querySelector('#sGo').onclick = ()=>{
      const n = parseInt(wrap.querySelector('#sDays').value,10)||0;
      if(!n){ closeSheet(); return; }
      const list = wrap.querySelector('#sWhich').value==='open' ? roots : notStarted;
      list.forEach(t=>{ t.start = addWorkdays(nextWorkday(t.start), n); });
      recomputeSchedule(); closeSheet(); renderProjectScreen();
      showToast(`Shifted ${n>0?'+':''}${n} workday${Math.abs(n)>1?'s':''}`);
    };
  });
}

/* =================================================================
   COST BUDGET BY LINE ITEM — what you owe your subs on each line
   Budget = sub cost x qty from the quote (editable per job).
   Paid   = payments in the Payments tab tied to that line.
================================================================= */
function categoryForGroup(groupName){
  const g = String(groupName||'');
  const exact = PAYMENT_CATEGORIES.find(c=> c.toLowerCase()===g.toLowerCase()); if(exact) return exact;
  const rules = [[/permit|design|engineer/i,'Design & Permitting'],[/demo|prep/i,'Demo & Prep'],[/framing|structural/i,'Framing & Structural'],
    [/concrete|trench/i,'Concrete'],[/plumb|tub|shower|steam/i,'Plumbing'],[/electric/i,'Electrical'],[/hvac|mechanical/i,'HVAC'],
    [/drywall/i,'Drywall'],[/cabinet|countertop|vanity|closet/i,'Cabinetry & Countertops'],[/tile|floor|backsplash/i,'Tile & Flooring'],
    [/paint|finish|trim|close/i,'Painting & Finishes']];
  const hit = rules.find(r=> r[0].test(g)); return hit ? hit[1] : 'Other';
}
/* =================================================================
   BUDGET BY ROOM & CATEGORY + SPLIT SUB PAYMENTS (v28)
   Categories are the same sections you quote with. Custom-build rooms
   (Dry Bar, Entertainment Center...) get a category per line.
================================================================= */
const OTHER_MATERIALS = 'Other materials';
const CX_CATEGORIES = ['Design & Permitting','Demo & Prep','Framing & Structural','Drywall','Concrete','Plumbing','Electrical','HVAC','Cabinetry & Countertops','Tile & Flooring','Painting & Finishes','Other'];
function inferCategoryFromName(name){
  const n = String(name||'');
  const rules = [[/permit|design|drawing|engineer/i,'Design & Permitting'],[/demo|remov|haul|protection|tear/i,'Demo & Prep'],
    [/drywall|sheetrock|patch/i,'Drywall'],[/fram|wall|header|soffit|door/i,'Framing & Structural'],[/concrete|trench/i,'Concrete'],
    [/plumb|sink|faucet|ice maker|water|drain|gas line|toilet/i,'Plumbing'],[/electric|outlet|circuit|wiring|wire|switch|light|sconce|led|low voltage|tv box|220/i,'Electrical'],
    [/hvac|duct|vent/i,'HVAC'],[/cabinet|countertop|shel|vanity|closet|hardware|drawer|door fronts|box/i,'Cabinetry & Countertops'],
    [/tile|floor|lvp|backsplash|grout/i,'Tile & Flooring'],[/paint|stain|trim|baseboard|crown|caulk|finish|clean/i,'Painting & Finishes']];
  const hit = rules.find(r=> r[0].test(n)); return hit ? hit[1] : 'Other';
}
function catalogGroupOfItem(id){
  for(const key of Object.keys(CATALOG)){ for(const g of CATALOG[key].groups){ if(g.items.some(it=> it.id===id)) return g.name; } }
  return null;
}
/* Category of a custom line. Regular rooms: the section it was added to. Custom-build rooms: what you picked,
   or (until you pick) the price-list section it came from, or a guess from its name. */
function customLineCategory(inst, c){
  const room = CATALOG[inst.baseType];
  if(!room.customOnly) return customGroupName(inst, c);
  if(c.cat) return c.cat;
  if(c.fromList){ const g = catalogGroupOfItem(c.fromList); if(g) return categoryForGroup(g); }
  return inferCategoryFromName(c.name);
}

function legacyParts(inv){
  if(inv.parts && inv.parts.length) return inv.parts;
  const amt = parseFloat(inv.amount)||0;
  if(inv.alloc && Object.keys(inv.alloc).length) return [{ bucket:'', cat:inv.category||'', amount:amt, alloc:inv.alloc }];
  if(inv.lineKey) return [{ bucket:'', cat:inv.category||'', amount:amt, alloc:{[inv.lineKey]:amt} }];
  if(inv.budgetCat) return [{ bucket:'n:'+inv.budgetCat, cat:inv.budgetCat, amount:amt }];
  return [{ bucket:'x:'+(inv.category||'Other'), cat:inv.category||'Other', amount:amt }];
}
function partLabel(p){ return p.cat || (p.bucket||'').replace(/^[rnx]:/,'').replace(/^.*\|/,'') || 'Other'; }

function costBudgetLines(){
  ensureProjectData();
  if(!state.project.costBudgets) state.project.costBudgets = {};
  const all = [], rooms = [];
  const finish = (l)=>{
    const ov = state.project.costBudgets[l.key];
    l.edited = ov!==undefined && ov!==null && ov!=='';
    l.budget = l.edited ? parseFloat(ov) : l.quoted;
    l.ncat = l.room==='Change Orders' ? 'Change Orders' : categoryForGroup(l.cat);
    all.push(l); return l;
  };
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType]; if(!room) return;
    const lines = [];
    room.groups.forEach(g=> g.items.forEach(it=>{
      if(it.material) return;
      const k = inst.instanceId+"::"+it.id, qty = inst.qty[k]||0; if(qty<=0) return;
      lines.push(finish({ key:k, roomId:inst.instanceId, room:inst.label, cat:g.name, name:it.name, qty, unit:it.unit,
        quoted:getEffectiveSub(inst, it, k, qty)*qty, sell:getEffectivePrice(inst, it, k, qty)*qty, inst, it }));
    }));
    (inst.custom||[]).forEach((c,ci)=>{
      if(c.material) return;
      const k = inst.instanceId+"::custom::"+ci, qty = inst.qty[k]||0; if(qty<=0) return;
      lines.push(finish({ key:k, roomId:inst.instanceId, room:inst.label, cat:customLineCategory(inst,c), name:c.name, qty, unit:c.unit||'unit(s)',
        quoted:(parseFloat(c.sub)||0)*qty, sell:customPrice(c)*qty, custom:true, cxRoom:!!room.customOnly, inst, c }));
    });
    if(lines.length) rooms.push({ id:inst.instanceId, label:inst.label, lines, sectionOrder: room.customOnly ? CX_CATEGORIES : room.groups.map(g=>g.name) });
  });
  const coLines = [];
  changeOrders().filter(c=>c.status==='Approved').forEach(co=>{
    (co.items||[]).forEach((it,i)=>{
      const q = parseFloat(it.qty)||0; if(!(it.desc||'').trim() && it.price==='') return;
      coLines.push(finish({ key:'co::'+co.id+'::'+i, roomId:'co', room:'Change Orders', cat:`CO #${co.number}${co.title?' — '+co.title:''}`, name:it.desc||co.title, qty:q, unit:'unit(s)',
        quoted:q*(parseFloat(it.cost)||0), sell:q*(parseFloat(it.price)||0) }));
    });
  });
  if(coLines.length) rooms.push({ id:'co', label:'Change Orders', lines:coLines, sectionOrder:[] });

  // buckets a payment part can point at
  const buckets = {};
  const addB = (key, label, l)=>{ (buckets[key] = buckets[key] || { key, label, lines:[] }).lines.push(l); };
  all.forEach(l=>{ addB('r:'+l.roomId+'|'+l.cat, l.cat, l); addB('n:'+l.ncat, l.ncat, l); });

  // apply payments
  const paidBy = {}; let unlinked = 0; const otherPaid = {};
  const valid = new Set(all.map(l=>l.key));
  (state.project.invoices||[]).forEach(inv=> legacyParts(inv).forEach(p=>{
    const amt = parseFloat(p.amount)||0;
    if(p.alloc && Object.keys(p.alloc).length){
      let used = 0;
      Object.entries(p.alloc).forEach(([k,v])=>{ const a = parseFloat(v)||0; if(valid.has(k)){ paidBy[k] = (paidBy[k]||0)+a; used += a; } });
      unlinked += Math.max(0, amt-used);
    } else if(buckets[p.bucket]){
      const ls = buckets[p.bucket].lines, tb = ls.reduce((s,l)=> s+Math.max(0,l.budget),0);
      ls.forEach(l=>{ paidBy[l.key] = (paidBy[l.key]||0) + (tb>0 ? amt*Math.max(0,l.budget)/tb : amt/ls.length); });
    } else {
      const name = partLabel(p); otherPaid[name] = (otherPaid[name]||0) + amt;
    }
  }));
  all.forEach(l=>{ l.paid = paidBy[l.key]||0; l.left = l.budget - l.paid; });
  const sumUp = (name, lines)=>{ const budget = lines.reduce((s,l)=>s+l.budget,0), paid = lines.reduce((s,l)=>s+l.paid,0); return { name, lines, budget, paid, left: budget-paid, sell: lines.reduce((s,l)=>s+l.sell,0) }; };
  rooms.forEach(r=>{
    const m = {}; r.lines.forEach(l=>{ (m[l.cat] = m[l.cat]||[]).push(l); });
    const order = r.sectionOrder.filter(n=> m[n]).concat(Object.keys(m).filter(n=> !r.sectionOrder.includes(n)));
    r.cats = order.map(n=> sumUp(n, m[n]));
    Object.assign(r, sumUp(r.label, r.lines));
  });
  const nm = {}; all.forEach(l=>{ (nm[l.ncat] = nm[l.ncat]||[]).push(l); });
  const norder = PAYMENT_CATEGORIES.filter(c=> nm[c]).concat(Object.keys(nm).filter(c=> !PAYMENT_CATEGORIES.includes(c) && c!=='Change Orders')).concat(nm['Change Orders']?['Change Orders']:[]);
  const cats = norder.map(n=> sumUp(n, nm[n]));
  return { rooms, cats, all, buckets, otherPaid, budget: all.reduce((s,l)=>s+l.budget,0), paid: all.reduce((s,l)=>s+l.paid,0), unlinkedPaid: unlinked };
}
function lineLabelFor(key){ const l = costBudgetLines().all.find(x=>x.key===key); return l ? `${l.room} — ${l.name}` : ''; }

/* ---------- Record sub payment: one payment, split into categories ---------- */
function openSubPaymentSheet(presetBucket, presetKey){
  const cb = costBudgetLines();
  const multiRoom = cb.rooms.filter(r=> r.id!=='co').length > 1;
  const nonBudget = [OTHER_MATERIALS].concat(PAYMENT_CATEGORIES.filter(c=> c!=='Materials / Allowances' && !cb.buckets['n:'+c]));
  const optionsHtml = ()=>{
    let h = cb.rooms.map(r=> `<optgroup label="${escapeHtml(r.label)}">${r.cats.map(c=>`<option value="${escapeHtml('r:'+r.id+'|'+c.name)}">${multiRoom||r.id==='co'?escapeHtml(r.label)+' · ':''}${escapeHtml(c.name)} — left ${fmt(c.left)}</option>`).join('')}</optgroup>`).join('');
    if(multiRoom) h += `<optgroup label="All rooms combined">${cb.cats.filter(c=>c.name!=='Change Orders').map(c=>`<option value="${escapeHtml('n:'+c.name)}">${escapeHtml(c.name)} (all rooms) — left ${fmt(c.left)}</option>`).join('')}</optgroup>`;
    h += `<optgroup label="Not in the budget">${nonBudget.map(c=>`<option value="${escapeHtml('x:'+c)}">${escapeHtml(c)}</option>`).join('')}</optgroup>`;
    return h;
  };
  let startBucket = presetBucket;
  if(!startBucket && presetKey){ const l = cb.all.find(x=>x.key===presetKey); if(l) startBucket = 'r:'+l.roomId+'|'+l.cat; }
  if(!startBucket) startBucket = cb.rooms.length && cb.rooms[0].cats.length ? 'r:'+cb.rooms[0].id+'|'+cb.rooms[0].cats[0].name : 'x:'+OTHER_MATERIALS;
  const parts = [];   // { id, bucket, amount, open, edited:{}, only: presetKey }
  const newPart = (bucket, only)=> ({ id:uid(), bucket, amount:'', open:!!only, edited:{}, only });
  parts.push(newPart(startBucket, presetKey));
  const num = (v)=> parseFloat(String(v||'').replace(/[^0-9.\-]/g,''))||0;
  openSheet('Record sub payment', `
    <div class="sp-grid">
      <label class="f"><span>Paid to (sub / vendor)</span><input id="spVendor" placeholder="e.g. Rivera Flooring"></label>
      <label class="f"><span>Date</span><input id="spDate" type="date" value="${todayStr()}"></label>
      <label class="f"><span>Their invoice #</span><input id="spNum" placeholder="optional"></label>
      <label class="f"><span>Notes</span><input id="spNotes" placeholder="optional"></label>
    </div>
    <div class="sp-head"><span>What this payment covers</span></div>
    <div id="spParts"></div>
    <button type="button" class="sp-addpart" id="spAddPart">+ Split — add another category</button>
    <div class="sp-total" id="spTotal"></div>
    <div class="sheet-actions"><button class="sheet-save" id="spSave">Save payment</button></div>`, (wrap)=>{
    const $ = (q)=> wrap.querySelector(q);
    const host = $('#spParts');
    const linesOf = (p)=> cb.buckets[p.bucket] ? cb.buckets[p.bucket].lines : [];
    const autoSplit = (p)=>{
      const ls = linesOf(p); if(!ls.length){ p.alloc = null; return; }
      p.checked = p.checked || Object.fromEntries(ls.map(l=> [l.key, !p.only || p.only===l.key]));
      p.vals = p.vals || {};
      const on = ls.filter(l=> p.checked[l.key]);
      const fixed = on.filter(l=> p.edited[l.key]).reduce((s,l)=> s+num(p.vals[l.key]),0);
      const auto = on.filter(l=> !p.edited[l.key]);
      const w = auto.map(l=> Math.max(0,l.left) || Math.max(0,l.budget) || 1), tw = w.reduce((a,b)=>a+b,0);
      const rest = Math.max(0, num(p.amount) - fixed); let given = 0;
      auto.forEach((l,i)=>{ const v = i===auto.length-1 ? Math.round((rest-given)*100)/100 : Math.round(rest*w[i]/tw*100)/100; given += v; p.vals[l.key] = num(p.amount) ? v : ''; });
      ls.forEach(l=>{ if(!p.checked[l.key]) p.vals[l.key] = ''; });
    };
    const draw = ()=>{
      host.innerHTML = '';
      parts.forEach((p, idx)=>{
        autoSplit(p);
        const ls = linesOf(p);
        const el = document.createElement('div'); el.className = 'sp-part';
        const on = ls.filter(l=> p.checked && p.checked[l.key]);
        const tot = on.reduce((s,l)=> s+num(p.vals[l.key]),0);
        const mismatch = ls.length && num(p.amount) && Math.abs(tot-num(p.amount))>0.009;
        el.innerHTML = `
          <div class="sp-part-row">
            <select class="sp-bucket">${optionsHtml()}</select>
            <input class="sp-pamt" inputmode="decimal" placeholder="$ amount" value="${p.amount}">
            ${parts.length>1 ? '<button type="button" class="sp-x" title="Remove">✕</button>' : ''}
          </div>
          ${ls.length ? `<button type="button" class="sp-items">${p.open?'▾':'▸'} ${on.length===ls.length ? `Split across all ${ls.length} item${ls.length>1?'s':''}` : `${on.length} of ${ls.length} items`}${mismatch?' <b class="bad">· doesn\'t add up</b>':''}</button>` : `<p class="sp-nb">Not tied to budget lines.</p>`}
          ${ls.length && p.open ? `<div class="sp-lines">${ls.map(l=> `<div class="sp-line" data-k="${escapeHtml(l.key)}">
              <label><input type="checkbox" ${p.checked[l.key]?'checked':''}><span>${escapeHtml(l.name)}<small>${p.bucket.startsWith('n:')?escapeHtml(l.room)+' · ':''}budget ${fmt(l.budget)} · left ${fmt(l.left)}</small></span></label>
              <input class="sp-amt" inputmode="decimal" placeholder="$0" value="${p.vals[l.key]}" ${p.checked[l.key]?'':'disabled'}></div>`).join('')}
              <p class="sp-hint">The amount splits by what's left on each item. Type an item's share to set it yourself.</p></div>` : ''}`;
        const sel = el.querySelector('.sp-bucket'); sel.value = p.bucket;
        sel.onchange = ()=>{ p.bucket = sel.value; p.checked = null; p.vals = null; p.edited = {}; p.only = null; draw(); };
        const amt = el.querySelector('.sp-pamt');
        amt.addEventListener('input', ()=>{ p.amount = amt.value; autoSplit(p); el.querySelectorAll('.sp-line').forEach(r=>{ r.querySelector('.sp-amt').value = p.vals[r.dataset.k]; }); total(); });
        amt.addEventListener('change', draw);
        const x = el.querySelector('.sp-x'); if(x) x.onclick = ()=>{ parts.splice(idx,1); draw(); };
        const it = el.querySelector('.sp-items'); if(it) it.onclick = ()=>{ p.open = !p.open; draw(); };
        el.querySelectorAll('.sp-line').forEach(r=>{
          const k = r.dataset.k;
          r.querySelector('input[type=checkbox]').onchange = (e)=>{ p.checked[k] = e.target.checked; delete p.edited[k]; draw(); };
          const a = r.querySelector('.sp-amt');
          a.addEventListener('input', ()=>{ p.edited[k] = true; p.vals[k] = a.value; total(); });
          a.addEventListener('change', draw);
        });
        host.appendChild(el);
      });
      total();
    };
    const total = ()=>{
      const t = parts.reduce((s,p)=> s+num(p.amount),0);
      $('#spTotal').innerHTML = parts.length>1 ? `Payment total <b>${fmt(t)}</b> · ${parts.length} categories` : `Payment total <b>${fmt(t)}</b>`;
    };
    $('#spAddPart').onclick = ()=>{
      const used = new Set(parts.map(p=>p.bucket));
      const next = [...wrap.querySelectorAll('.sp-bucket option')].map(o=>o.value).find(v=> !used.has(v)) || startBucket;
      parts.forEach(p=> p.open = false); parts.push(newPart(next)); draw();
      const last = host.querySelector('.sp-part:last-child .sp-bucket'); if(last) last.focus();
    };
    draw();
    $('#spSave').onclick = ()=>{
      const good = parts.filter(p=> num(p.amount)>0);
      if(!good.length){ const a = host.querySelector('.sp-pamt'); if(a) a.focus(); return; }
      const out = [];
      for(const p of good){
        autoSplit(p);
        const ls = linesOf(p);
        let alloc;
        if(ls.length){
          alloc = {};
          ls.forEach(l=>{ const v = num(p.vals[l.key]); if(p.checked[l.key] && v) alloc[l.key] = Math.round(v*100)/100; });
          if(!Object.keys(alloc).length){ alert(`Check at least one item for ${cb.buckets[p.bucket].label}.`); return; }
          const tot = Object.values(alloc).reduce((a,b)=>a+b,0);
          if(Math.abs(tot-num(p.amount))>0.009 && !confirm(`${cb.buckets[p.bucket].label}: items add up to ${fmt(tot)} but you entered ${fmt(num(p.amount))}. Save anyway?`)) return;
        }
        const label = cb.buckets[p.bucket] ? cb.buckets[p.bucket].label : p.bucket.replace(/^x:/,'');
        const roomName = p.bucket.startsWith('r:') ? (cb.rooms.find(r=> 'r:'+r.id+'|'===p.bucket.slice(0, ('r:'+r.id+'|').length)) || {}).label : '';
        out.push({ bucket:p.bucket, cat:label, room: roomName||'', amount: Math.round(num(p.amount)*100)/100, alloc });
      }
      const amount = Math.round(out.reduce((s,p)=> s+p.amount,0)*100)/100;
      const first = out[0];
      const firstLine = first.alloc && Object.keys(first.alloc).length===1 ? cb.all.find(l=> l.key===Object.keys(first.alloc)[0]) : null;
      state.project.invoices.push({ id:uid(), vendor: $('#spVendor').value.trim(), number: $('#spNum').value.trim(), date: $('#spDate').value, notes: $('#spNotes').value.trim(),
        amount, parts: out,
        category: out.length>1 ? 'Split payment' : (first.bucket.startsWith('x:') ? first.cat : categoryForGroup(first.cat)),
        lineKey: out.length===1 && firstLine ? firstLine.key : '',
        lineLabel: out.length>1 ? out.map(p=> `${p.cat} ${fmt(p.amount)}`).join(' · ') : (firstLine ? `${firstLine.room} — ${firstLine.name}` : `${first.room?first.room+' — ':''}${first.cat}`) });
      closeSheet(); renderProjectScreen(); showToast(out.length>1 ? `Payment recorded — split into ${out.length} categories` : `Payment recorded — ${first.cat}`);
    };
  });
}

/* ---------- Budget tab ---------- */
let cbOpen = new Set(), cbView = 'room';
function budgetLineRow(l, catName){
  if(!state.project.costDone) state.project.costDone = {};
  const lpct = l.budget>0 ? Math.min(100, Math.round(l.paid/l.budget*100)) : (l.paid>0?100:0);
  const lover = l.paid > l.budget + 0.004;
  const done = !!state.project.costDone[l.key];
  const canLearn = l.it && l.paid>0 && Math.abs(l.paid - l.budget) > 0.5 && (lover || done);
  const per = (u)=> /^per\b/i.test(u||'') ? u : 'per ' + (u||'unit');
  const unitActual = l.qty>0 ? Math.round(l.paid/l.qty*100)/100 : 0;
  const row = document.createElement('div');
  row.className = 'cb-line' + (lover?' over':'') + (l.paid>0 && !lover && l.left<=0.004 ? ' paid':'');
  row.innerHTML = `
    <div class="cb-line-top">
      <div class="cb-line-name">${escapeHtml(l.name)}<span>${cbView==='cat'?escapeHtml(l.room)+' · ':''}${escapeHtml(qtyUnit(l.qty, l.unit))} · sells for ${fmt(l.sell)}</span>
        ${l.cxRoom ? `<select class="cb-catsel" aria-label="Category">${CX_CATEGORIES.map(c=>`<option ${c===l.cat?'selected':''}>${c}</option>`).join('')}</select>` : ''}</div>
      <label class="cb-budget"><span>Budget${l.edited?' (edited)':''}</span><input inputmode="decimal" value="${Math.round(l.budget*100)/100}" aria-label="Budget for ${escapeHtml(l.name)}"></label>
    </div>
    <div class="cb-bar"><i style="width:${lpct}%"></i></div>
    <div class="cb-line-foot">
      <span>Paid <b>${fmt(l.paid)}</b></span>
      <span class="${lover?'neg':''}">${lover ? 'Over by <b>'+fmt(-l.left)+'</b>' : 'Left <b>'+fmt(l.left)+'</b>'}</span>
      <button class="cb-done${done?' on':''}" title="Mark this line's cost as final">${done?'✓ Final':'Mark final'}</button>
      <button class="cb-pay cb-linepay">+ Pay</button>
    </div>
    ${canLearn ? `<div class="cb-learn ${lover?'neg':'under'}">${lover?'Over budget':'Came in under'}: actual <b>${fmt(unitActual)}</b> ${escapeHtml(per(l.unit))} vs <b>${fmt(l.qty>0?l.budget/l.qty:0)}</b> quoted. <button class="cb-learn-btn">Save ${fmt(unitActual)} as my sub cost for future quotes</button></div>` : ''}`;
  const bIn = row.querySelector('.cb-budget input');
  bIn.addEventListener('change', ()=>{
    const raw = bIn.value.trim();
    if(raw==='') delete state.project.costBudgets[l.key];
    else state.project.costBudgets[l.key] = parseFloat(raw.replace(/[^0-9.\-]/g,''))||0;
    if(Math.abs((state.project.costBudgets[l.key]??l.quoted) - l.quoted) < 0.005) delete state.project.costBudgets[l.key];
    renderProjectScreen();
  });
  const cs = row.querySelector('.cb-catsel'); if(cs) cs.onchange = ()=>{ l.c.cat = cs.value; renderProjectScreen(); showToast(`${l.name} → ${cs.value}`); };
  row.querySelector('.cb-linepay').onclick = ()=> openSubPaymentSheet(null, l.key);
  row.querySelector('.cb-done').onclick = ()=>{ if(done) delete state.project.costDone[l.key]; else state.project.costDone[l.key] = true; renderProjectScreen(); };
  const learn = row.querySelector('.cb-learn-btn');
  if(learn) learn.onclick = ()=>{
    const base = getBasePrice(l.inst, l.it, l.key, l.qty), oldSub = getEffectiveSub(l.inst, l.it, l.key, l.qty);
    const price = (keepMarginOn() && oldSub>0) ? Math.round(unitActual * base/oldSub * 100)/100 : base;
    makeDefaultPrice(l.it, price, unitActual);
  };
  return row;
}
function budgetCatBox(c, openKey, bucket){
  const over = c.paid > c.budget + 0.004;
  const pct = c.budget>0 ? Math.min(100, Math.round(c.paid/c.budget*100)) : (c.paid>0?100:0);
  const box = document.createElement('details');
  box.className = 'cb-room cb-cat' + (over?' over':'') + (c.paid>0 && !over && c.left<=0.004 ? ' paid':'');
  box.open = cbOpen.has(openKey);
  box.addEventListener('toggle', ()=>{ if(box.open) cbOpen.add(openKey); else cbOpen.delete(openKey); });
  box.innerHTML = `<summary>
      <div class="cb-cat-top"><span class="cb-cat-name">${escapeHtml(c.name)} <em>${c.lines.length} item${c.lines.length>1?'s':''}</em></span><span class="cb-cat-budget">${fmt(c.budget)} <span class="caret">▾</span></span></div>
      <div class="cb-bar"><i style="width:${pct}%"></i></div>
      <div class="cb-cat-foot"><span>Paid <b>${fmt(c.paid)}</b></span><span class="${over?'neg':''}">${over ? 'Over by <b>'+fmt(-c.left)+'</b>' : 'Left <b>'+fmt(c.left)+'</b>'}</span></div>
    </summary>
    <div class="cb-cat-actions"><button class="cb-pay cb-catpay">+ Payment for ${escapeHtml(c.name)}</button></div>`;
  box.querySelector('.cb-catpay').onclick = (e)=>{ e.preventDefault(); openSubPaymentSheet(bucket); };
  c.lines.forEach(l=> box.appendChild(budgetLineRow(l, c.name)));
  return box;
}
function renderCostBudget(container){
  const cb = costBudgetLines();
  const left = cb.budget - cb.paid;
  const multiRoom = cb.rooms.length > 1;
  const sec = document.createElement('div');
  sec.className = 'cost-budget';
  sec.innerHTML = `
    <h3 class="cb-title">What you owe your subs</h3>
    <p class="project-tab-note">Budgets come from the sub costs in your quote, grouped by room and by the same categories you quote with. Tap a category to see its items. One payment can be split across several categories.</p>
    <div class="budget-cards three">
      <div class="bcard"><span class="lbl">Sub / labor budget</span><span class="val">${fmt(cb.budget)}</span></div>
      <div class="bcard"><span class="lbl">Paid</span><span class="val">${fmt(cb.paid)}</span></div>
      <div class="bcard${left<0?' neg':''}"><span class="lbl">${left<0?'Over budget':'Left to pay'}</span><span class="val">${fmt(Math.abs(left))}</span></div>
    </div>
    ${cb.unlinkedPaid>0.004 ? `<p class="cb-unlinked">${fmt(cb.unlinkedPaid)} in sub payments isn't tied to a budget item.</p>` : ''}
    ${cb.all.length ? '<button class="cb-newpay" id="cbNewPay">+ Record sub payment</button>' : ''}
    ${multiRoom ? `<div class="cb-view"><button data-v="room" class="${cbView==='room'?'on':''}">By room</button><button data-v="cat" class="${cbView==='cat'?'on':''}">By category (all rooms)</button></div>` : ''}`;
  if(!cb.all.length){
    sec.insertAdjacentHTML('beforeend', '<p class="pr-empty-note-ui">No labor or sub line items on this job yet.</p>');
    container.appendChild(sec); return;
  }
  sec.querySelector('#cbNewPay').onclick = ()=> openSubPaymentSheet();
  sec.querySelectorAll('.cb-view button').forEach(b=> b.onclick = ()=>{ cbView = b.dataset.v; renderProjectScreen(); });
  if(multiRoom && cbView==='cat'){
    cb.cats.forEach(c=> sec.appendChild(budgetCatBox(c, 'n|'+c.name, 'n:'+c.name)));
  } else {
    cb.rooms.forEach(r=>{
      const roomBox = document.createElement(multiRoom ? 'details' : 'div');
      roomBox.className = 'cb-roomwrap';
      if(multiRoom){
        roomBox.open = !cbOpen.has('closed|'+r.id);
        roomBox.addEventListener('toggle', ()=>{ if(roomBox.open) cbOpen.delete('closed|'+r.id); else cbOpen.add('closed|'+r.id); });
        const over = r.paid > r.budget + 0.004;
        roomBox.innerHTML = `<summary class="cb-roomhead"><span>${escapeHtml(r.label)}</span><span>${fmt(r.paid)} of ${fmt(r.budget)}${over?` · <b class="neg">over ${fmt(r.paid-r.budget)}</b>`:''} <span class="caret">▾</span></span></summary>`;
      } else {
        roomBox.innerHTML = `<div class="cb-roomhead static"><span>${escapeHtml(r.label)}</span><span>${fmt(r.paid)} of ${fmt(r.budget)}</span></div>`;
      }
      r.cats.forEach(c=> roomBox.appendChild(budgetCatBox(c, r.id+'|'+c.name, 'r:'+r.id+'|'+c.name)));
      sec.appendChild(roomBox);
    });
  }
  container.appendChild(sec);
}

function categoryForInvoice(inv){
  return (inv.category && inv.category.trim()) ? inv.category.trim() : 'Uncategorized';
}

function renderProjectInvoices(body){
  // This is the "Payments" tab — money paid OUT to vendors/subs, broken down
  // by the same phases you price with (demo, framing, drywall, materials...).
  body.innerHTML = `
    <p class="project-tab-note">Record-only log of what's been paid out to your subs and vendors. One payment can be split across several categories — for example one check to a crew for flooring, paint and baseboard. See what's over or under in the Budget tab.</p>
    <button class="project-add-btn" id="invAddBtn">+ Record sub payment</button>
    <div id="invTotalLine" class="project-total-line"></div>
    <div id="invList"></div>
  `;
  document.getElementById('invAddBtn').onclick = ()=> openSubPaymentSheet();
  document.getElementById('invTotalLine').textContent = 'Total paid out: ' + fmt(invoicesTotal());
  const list = document.getElementById('invList');
  if(state.project.invoices.length===0){ list.innerHTML='<p class="pr-empty-note-ui">No payments recorded yet.</p>'; return; }

  // Group by category. A split payment shows its share under each category it covers.
  const byCategory = {};
  state.project.invoices.slice().reverse().forEach(inv=>{
    const parts = legacyParts(inv);
    parts.forEach(p=>{
      const cat = inv.parts ? (p.bucket.startsWith('x:') ? partLabel(p) : categoryForGroup(partLabel(p))) : categoryForInvoice(inv);
      (byCategory[cat] = byCategory[cat] || []).push({ inv, part:p, split: parts.length>1 });
    });
  });
  const orderedCats = PAYMENT_CATEGORIES.filter(c=> byCategory[c]).concat(Object.keys(byCategory).filter(c=> !PAYMENT_CATEGORIES.includes(c)));
  orderedCats.forEach(cat=>{
    const entries = byCategory[cat];
    const subtotal = entries.reduce((s,e)=> s+(parseFloat(e.part.amount)||0), 0);
    const groupEl = document.createElement('div');
    groupEl.className = 'proj-group';
    groupEl.innerHTML = `<div class="proj-group-head"><span>${escapeHtml(cat)}</span><span>${fmt(subtotal)}</span></div>`;
    entries.forEach(({inv, part, split})=>{
      const row = document.createElement('div'); row.className='proj-row';
      const where = inv.parts ? `${part.room?part.room+' — ':''}${partLabel(part)}` : (inv.lineLabel||'');
      row.innerHTML = `
        <div class="proj-row-main">
          <div class="proj-row-title">${escapeHtml(inv.vendor||'Unnamed vendor')}${inv.number?(' — #'+escapeHtml(inv.number)):''}</div>
          <div class="proj-row-sub">${inv.date?new Date(inv.date+'T00:00:00').toLocaleDateString():'No date'}${inv.notes?(' · '+escapeHtml(inv.notes)):''}${where?`<span class="inv-line">→ ${escapeHtml(where)}</span>`:''}${split?`<span class="inv-split">Part of one ${fmt(inv.amount)} payment split ${inv.parts.length} ways</span>`:''}</div>
        </div>
        <div class="proj-row-amt">${fmt(part.amount)}</div>
        <button class="proj-del">✕</button>
      `;
      row.querySelector('.proj-del').onclick = ()=>{
        if(!confirm(split ? `Remove this whole ${fmt(inv.amount)} payment (all ${inv.parts.length} categories)?` : 'Remove this payment record?')) return;
        state.project.invoices = state.project.invoices.filter(i=>i.id!==inv.id);
        renderProjectScreen();
      };
      groupEl.appendChild(row);
    });
    list.appendChild(groupEl);
  });
}

/* =================================================================
   DRAW SCHEDULE — per job, by percent, fixed amount, or remaining balance
================================================================= */
const DEFAULT_DRAWS = [
  {name:'Deposit', type:'percent', value:35},
  {name:'Job start', type:'percent', value:35},
  {name:'After MEP rough-in', type:'percent', value:15},
  {name:'Cabinet install / after waterproofing', type:'percent', value:10},
  {name:'Punch out list', type:'percent', value:5},
];
function defaultDraws(){ return DEFAULT_DRAWS.map((d,i)=> Object.assign({id:'d'+(i+1)}, d)); } // stable ids so invoices stay linked
function getDraws(){
  return (Array.isArray(state.drawSchedule) && state.drawSchedule.length) ? state.drawSchedule : defaultDraws();
}
/* Draws are figured on the original contract (the quote). Change orders are billed on their own. */
function drawRows(base){
  if(base===undefined) base = projectTotals().grand;
  const draws = getDraws();
  let used = 0;
  const rows = draws.map((d,i)=>{
    let amt = 0;
    if(d.type==='percent') amt = Math.round(base*(parseFloat(d.value)||0))/100;
    else if(d.type==='fixed') amt = parseFloat(d.value)||0;
    if(d.type!=='balance') used += amt;
    return { id:d.id, n:i+1, name:d.name||('Draw '+(i+1)), type:d.type, value:d.value, amount:amt };
  });
  const bal = rows.find(r=> r.type==='balance');
  if(bal) bal.amount = Math.round((base - used)*100)/100;
  else {
    // percent draws are rounded one by one; let the last percent draw absorb the leftover cents
    const pctRows = rows.filter(r=> r.type==='percent');
    const diff = Math.round((base - rows.reduce((s,r)=> s+r.amount, 0))*100)/100;
    if(pctRows.length && diff!==0 && Math.abs(diff) < 0.05) pctRows[pctRows.length-1].amount = Math.round((pctRows[pctRows.length-1].amount + diff)*100)/100;
  }
  const total = rows.reduce((s,r)=> s+r.amount, 0);
  return { rows, base, total, unallocated: Math.round((base-total)*100)/100 };
}
function drawLabel(r){
  const how = r.type==='percent' ? `${+r.value}%` : r.type==='fixed' ? t('fixed') : t('balance');
  return `${t('pdf.draw')} ${r.n} — ${showName(r.name)} (${how})`;
}
function drawRowsHtml(cls, base){
  const dr = drawRows(base);
  let html = dr.rows.map(r=> `<div class="${cls}"><span${cls==='sum-row'?' class="lbl"':''}>${escapeHtml(drawLabel(r))}</span><span>${fmt(r.amount)}</span></div>`).join('');
  if(Math.abs(dr.unallocated) >= 0.01 && cls==='sum-row')
    html += `<div class="sum-row draw-warn"><span class="lbl">${dr.unallocated>0?'Not yet in a draw':'Draws exceed the total by'}</span><span>${fmt(Math.abs(dr.unallocated))}</span></div>`;
  return html;
}

function openDrawEditor(onDone){
  const work = getDraws().map(d=> Object.assign({}, d));
  const base = projectTotals().grand;
  const render = (wrap)=>{
    const tmpPrev = state.drawSchedule; state.drawSchedule = work; const dr = drawRows(base); state.drawSchedule = tmpPrev;
    const pctSum = work.filter(d=>d.type==='percent').reduce((s,d)=> s+(parseFloat(d.value)||0), 0);
    wrap.querySelector('#dwRows').innerHTML = work.map((d,i)=>`
      <div class="dw-row" data-i="${i}">
        <span class="dw-n">${i+1}</span>
        <input class="dw-name" value="${escapeHtml(d.name)}" placeholder="Draw name" aria-label="Draw ${i+1} name">
        <select class="dw-type" aria-label="Draw ${i+1} type">
          <option value="percent" ${d.type==='percent'?'selected':''}>%</option>
          <option value="fixed" ${d.type==='fixed'?'selected':''}>$</option>
          <option value="balance" ${d.type==='balance'?'selected':''}>Balance</option>
        </select>
        <input class="dw-val" inputmode="decimal" value="${d.type==='balance'?'':(d.value??'')}" ${d.type==='balance'?'disabled placeholder="rest"':''} aria-label="Draw ${i+1} amount">
        <span class="dw-amt">${fmt(dr.rows[i].amount)}</span>
        <button class="dw-del" aria-label="Remove draw ${i+1}">✕</button>
      </div>`).join('');
    const ok = Math.abs(dr.unallocated) < 0.01;
    wrap.querySelector('#dwTotal').innerHTML = `Contract ${fmt(base)} · draws total ${fmt(dr.total)} · ${pctSum}% by percent` +
      (ok ? ' <b class="ok">✓ fully scheduled</b>' : ` <b class="bad">${dr.unallocated>0 ? fmt(dr.unallocated)+' not in a draw' : fmt(-dr.unallocated)+' over'}</b>`);
    wrap.querySelectorAll('.dw-row').forEach(row=>{
      const i = +row.dataset.i;
      row.querySelector('.dw-name').oninput = (e)=>{ work[i].name = e.target.value; };
      row.querySelector('.dw-type').onchange = (e)=>{
        const t = e.target.value;
        if(t==='balance') work.forEach((w,j)=>{ if(j!==i && w.type==='balance'){ w.type='percent'; w.value=0; } });
        work[i].type = t; if(t==='balance') work[i].value = '';
        render(wrap);
      };
      row.querySelector('.dw-val').onchange = (e)=>{ work[i].value = parseFloat(e.target.value.replace(/[^0-9.\-]/g,''))||0; render(wrap); };
      row.querySelector('.dw-del').onclick = ()=>{ if(work.length<=1) return; work.splice(i,1); render(wrap); };
    });
  };
  openSheet('Draw schedule', `
    <p class="f-help">Set each draw as a percent of the contract, a fixed dollar amount, or "Balance" to collect whatever is left. Change orders are billed separately.</p>
    <div id="dwRows"></div>
    <button class="dw-add" id="dwAdd">+ Add draw</button>
    <p class="dw-total" id="dwTotal"></p>
    <div class="sheet-actions"><button class="sheet-del" id="dwReset">Reset to standard</button><button class="sheet-save" id="dwSave">Save draws</button></div>`, (wrap)=>{
    render(wrap);
    wrap.querySelector('#dwAdd').onclick = ()=>{ work.push({id:uid(), name:'Draw '+(work.length+1), type:'percent', value:0}); render(wrap); };
    wrap.querySelector('#dwReset').onclick = ()=>{ work.splice(0, work.length, ...defaultDraws()); render(wrap); };
    wrap.querySelector('#dwSave').onclick = ()=>{
      const tmpPrev = state.drawSchedule; state.drawSchedule = work; const dr = drawRows(base); state.drawSchedule = tmpPrev;
      if(Math.abs(dr.unallocated) >= 0.01 && !confirm(dr.unallocated>0 ? `${fmt(dr.unallocated)} of the contract isn't in any draw. Save anyway?` : `The draws add up to ${fmt(-dr.unallocated)} more than the contract. Save anyway?`)) return;
      state.drawSchedule = work.map(w=> Object.assign({}, w, {name: (w.name||'').trim() || 'Draw'}));
      closeSheet(); if(onDone) onDone(); showToast('Draw schedule saved');
    };
  });
}

/* =================================================================
   CHANGE ORDERS (production)
================================================================= */
const CO_STATUSES = ['Pending','Approved','Declined'];
function changeOrders(){ ensureProjectData(); if(!Array.isArray(state.project.changeOrders)) state.project.changeOrders = []; return state.project.changeOrders; }
function coTotals(co){
  let sell = 0, cost = 0;
  (co.items||[]).forEach(it=>{ const q = parseFloat(it.qty)||0; sell += q*(parseFloat(it.price)||0); cost += q*(parseFloat(it.cost)||0); });
  return { sell: Math.round(sell*100)/100, cost: Math.round(cost*100)/100 };
}
function approvedCOTotal(){ return changeOrders().filter(c=>c.status==='Approved').reduce((s,c)=> s+coTotals(c).sell, 0); }
function approvedCOCost(){ return changeOrders().filter(c=>c.status==='Approved').reduce((s,c)=> s+coTotals(c).cost, 0); }
function contractTotal(){ return projectTotals().grand + approvedCOTotal(); }
function nextCONumber(){ return changeOrders().reduce((m,c)=> Math.max(m, c.number||0), 0) + 1; }

function renderProjectChangeOrders(body){
  const cos = changeOrders();
  const base = projectTotals().grand, appr = approvedCOTotal();
  const pending = cos.filter(c=>c.status==='Pending');
  body.innerHTML = `
    <div class="budget-cards three">
      <div class="bcard"><span class="lbl">Original contract</span><span class="val">${fmt(base)}</span></div>
      <div class="bcard"><span class="lbl">Approved changes</span><span class="val">${appr>=0?'+':''}${fmt(appr)}</span></div>
      <div class="bcard"><span class="lbl">Current contract</span><span class="val">${fmt(base+appr)}</span></div>
    </div>
    ${pending.length ? `<p class="cb-unlinked">${pending.length} change order${pending.length>1?'s':''} waiting on client approval (${fmt(pending.reduce((s,c)=>s+coTotals(c).sell,0))}). Pending and declined changes don't affect the contract.</p>` : ''}
    <button class="project-add-btn" id="coNew">+ New change order</button>
    <div id="coList"></div>`;
  document.getElementById('coNew').onclick = ()=> openCOEditor(null);
  const list = document.getElementById('coList');
  if(!cos.length){ list.innerHTML = '<p class="pr-empty-note-ui">No change orders yet. Add one when the client asks for something outside the original scope.</p>'; return; }
  cos.slice().sort((a,b)=> b.number-a.number).forEach(co=>{
    const t = coTotals(co);
    const row = document.createElement('div');
    row.className = 'co-card co-'+co.status.toLowerCase();
    row.innerHTML = `
      <div class="co-top">
        <div class="co-main"><div class="co-title">CO #${co.number} — ${escapeHtml(co.title||'Untitled')}</div>
          <div class="proj-row-sub">${co.date?prettyDate(co.date):'No date'} · ${(co.items||[]).length} item${(co.items||[]).length===1?'':'s'}${co.scheduleDays?` · +${co.scheduleDays} workday${co.scheduleDays>1?'s':''}`:''}</div></div>
        <div class="co-right"><div class="proj-row-amt">${t.sell<0?'':'+'}${fmt(t.sell)}</div><span class="co-status">${co.status}</span></div>
      </div>
      <div class="co-actions">
        ${co.status==='Pending' ? '<button class="co-approve">Mark approved</button>' : ''}
        <button class="co-print">Print for signature</button>
        <button type="button" class="co-email">${t('send.email')}</button>
        <button type="button" class="co-text">${t('send.text')}</button>
        <label class="doc-lang">${t('docLang')} <select data-doclang="change-order"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label>
        <button class="co-edit">Edit</button>
      </div>`;
    row.querySelector('.co-edit').onclick = ()=> openCOEditor(co.id);
    bindDocLang(row);
    row.querySelector('.co-print').onclick = ()=> openOrDownloadDocument(withDocLang(selectedDocLang(row, 'change-order'), () => buildChangeOrderDocHtml(co)), 'SiteBid-Change-Order-'+co.number);
    const sendCo = (kind)=> { const html = withDocLang(selectedDocLang(row, 'change-order'), () => buildChangeOrderDocHtml(co)); if(window.__sitebidSendDoc) window.__sitebidSendDoc(html, 'SiteBid-Change-Order-'+co.number, kind); };
    row.querySelector('.co-email').onclick = ()=> sendCo('email');
    row.querySelector('.co-text').onclick = ()=> sendCo('sms');
    const ap = row.querySelector('.co-approve'); if(ap) ap.onclick = ()=>{ setCOStatus(co, 'Approved'); renderProjectScreen(); };
    list.appendChild(row);
  });
}
function setCOStatus(co, status){
  const was = co.status; co.status = status;
  if(status==='Approved' && was!=='Approved'){
    co.approvedDate = todayStr();
    if(co.scheduleDays>0 && !co.taskId){
      // drop a linked task on the schedule after whatever currently finishes last
      const tasks = schedTasks(); let last = null;
      tasks.filter(t=>t.start).forEach(t=>{ if(!last || taskEnd(t)>taskEnd(last)) last = t; });
      const t = normalizeTask({ id:uid(), title:`CO #${co.number} — ${co.title||'Change order'}`, phase:'Other', duration:co.scheduleDays,
        start: last ? '' : nextWorkday(todayStr()), pred: last ? last.id : '', lag:0, order:tasks.length });
      tasks.push(t); co.taskId = t.id; recomputeSchedule();
    }
    showToast(`CO #${co.number} approved — contract is now ${fmt(contractTotal())}`);
  }
}
function openCOEditor(id){
  const existing = id ? changeOrders().find(c=>c.id===id) : null;
  const co = existing ? JSON.parse(JSON.stringify(existing)) : { id:uid(), number:nextCONumber(), title:'', date:todayStr(), status:'Pending', items:[{desc:'',qty:1,price:'',cost:''}], notes:'', scheduleDays:0 };
  const render = (wrap)=>{
    const t = coTotals(co);
    wrap.querySelector('#coItems').innerHTML = co.items.map((it,i)=>`
      <div class="co-item" data-i="${i}">
        <input class="ci-desc" value="${escapeHtml(it.desc)}" placeholder="What's changing" aria-label="Item ${i+1} description">
        <div class="ci-nums">
          <label><span>Qty</span><input class="ci-qty" inputmode="decimal" value="${it.qty}"></label>
          <label><span>Price to client</span><input class="ci-price" inputmode="decimal" value="${it.price}" placeholder="$"></label>
          <label><span>Your cost</span><input class="ci-cost" inputmode="decimal" value="${it.cost}" placeholder="$"></label>
          <button class="ci-del" aria-label="Remove item ${i+1}">✕</button>
        </div>
      </div>`).join('');
    wrap.querySelector('#coSum').innerHTML = `Change order total <b>${fmt(t.sell)}</b> · your cost ${fmt(t.cost)} · profit <b class="${t.sell-t.cost<0?'bad':'ok'}">${fmt(t.sell-t.cost)}</b>`;
    wrap.querySelectorAll('.co-item').forEach(row=>{
      const i = +row.dataset.i, it = co.items[i];
      row.querySelector('.ci-desc').oninput = (e)=>{ it.desc = e.target.value; };
      const num = (v)=> v.trim()==='' ? '' : (parseFloat(v.replace(/[^0-9.\-]/g,''))||0);
      row.querySelector('.ci-qty').onchange = (e)=>{ it.qty = num(e.target.value)||0; render(wrap); };
      row.querySelector('.ci-price').onchange = (e)=>{ it.price = num(e.target.value); render(wrap); };
      row.querySelector('.ci-cost').onchange = (e)=>{ it.cost = num(e.target.value); render(wrap); };
      row.querySelector('.ci-del').onclick = ()=>{ if(co.items.length<=1) return; co.items.splice(i,1); render(wrap); };
    });
  };
  openSheet(existing ? `Change order #${co.number}` : `New change order #${co.number}`, `
    <label class="f"><span>Title</span><input id="coTitle" value="${escapeHtml(co.title)}" placeholder="e.g. Add pot filler over range"></label>
    <div class="f2">
      <label class="f"><span>Date</span><input id="coDate" type="date" value="${co.date||''}"></label>
      <label class="f"><span>Status</span><select id="coStatus">${CO_STATUSES.map(s=>`<option ${s===co.status?'selected':''}>${s}</option>`).join('')}</select></label>
      <label class="f"><span>Adds workdays</span><input id="coDays" type="number" min="0" step="1" value="${co.scheduleDays||0}"></label>
    </div>
    <div class="co-items-head">Line items <span>Use a negative price for a credit.</span></div>
    <div id="coItems"></div>
    <button class="dw-add" id="coAddItem">+ Add line</button>
    <p class="dw-total" id="coSum"></p>
    <label class="f"><span>Reason / notes (prints on the change order)</span><textarea id="coNotes" rows="3" placeholder="Client requested… / Found during demo…">${escapeHtml(co.notes)}</textarea></label>
    <div class="sheet-actions">${existing ? '<button class="sheet-del" id="coDel">Delete</button>' : ''}<button class="sheet-save" id="coSave">Save change order</button></div>`, (wrap)=>{
    render(wrap);
    wrap.querySelector('#coAddItem').onclick = ()=>{ co.items.push({desc:'',qty:1,price:'',cost:''}); render(wrap); wrap.querySelectorAll('.ci-desc')[co.items.length-1].focus(); };
    wrap.querySelector('#coSave').onclick = ()=>{
      co.title = wrap.querySelector('#coTitle').value.trim();
      if(!co.title){ wrap.querySelector('#coTitle').classList.add('err'); wrap.querySelector('#coTitle').focus(); return; }
      co.date = wrap.querySelector('#coDate').value;
      co.scheduleDays = Math.max(0, parseInt(wrap.querySelector('#coDays').value,10)||0);
      co.notes = wrap.querySelector('#coNotes').value.trim();
      co.items = co.items.filter(it=> (it.desc||'').trim() || it.price!=='' );
      if(!co.items.length) co.items = [{desc:'',qty:1,price:'',cost:''}];
      const newStatus = wrap.querySelector('#coStatus').value;
      const list = changeOrders();
      const idx = list.findIndex(c=>c.id===co.id);
      const keepStatus = existing ? existing.status : 'Pending';
      co.status = keepStatus;
      if(idx>=0) list[idx] = co; else list.push(co);
      setCOStatus(co, newStatus);
      closeSheet(); renderProjectScreen();
    };
    const del = wrap.querySelector('#coDel');
    if(del) del.onclick = ()=>{
      const billed = (state.project.payments||[]).some(p=> p.kind==='co' && p.refId===co.id);
      if(!confirm(`Delete change order #${co.number}?` + (billed ? '\n\nIt has already been invoiced — that invoice will stay in the client invoice list.' : ''))) return;
      state.project.changeOrders = changeOrders().filter(c=>c.id!==co.id);
      closeSheet(); renderProjectScreen();
    };
  });
}

/* =================================================================
   CLIENT INVOICES — bill a draw, an approved change order, or a custom amount
================================================================= */
function invoicePaid(p){ return p.status!=='open'; }  // older records had no status and were all money received
function clientInvoices(){ ensureProjectData(); return state.project.payments; }
function invoicedTotal(){ return clientInvoices().reduce((s,p)=> s+(parseFloat(p.amount)||0), 0); }
function nextInvoiceNumber(){
  const nums = clientInvoices().map(p=> parseInt(String(p.number||'').replace(/\D/g,''),10)).filter(n=>!isNaN(n));
  return nums.length ? Math.max(...nums)+1 : 1001;
}
function billingTargets(){
  const out = [];
  drawRows().rows.forEach(r=>{
    const billed = clientInvoices().filter(p=> p.kind==='draw' && p.refId===r.id).reduce((s,p)=> s+(parseFloat(p.amount)||0), 0);
    out.push({ kind:'draw', refId:r.id, label:drawLabel(r), amount:r.amount, billed, left: Math.round((r.amount-billed)*100)/100 });
  });
  changeOrders().filter(c=>c.status==='Approved').forEach(co=>{
    const amt = coTotals(co).sell;
    const billed = clientInvoices().filter(p=> p.kind==='co' && p.refId===co.id).reduce((s,p)=> s+(parseFloat(p.amount)||0), 0);
    out.push({ kind:'co', refId:co.id, label:`Change Order #${co.number} — ${co.title}`, amount:amt, billed, left: Math.round((amt-billed)*100)/100 });
  });
  return out;
}

function renderProjectPayments(body){
  const contract = contractTotal(), invoiced = invoicedTotal(), paid = paymentsTotal();
  const targets = billingTargets();
  const firstOpen = targets.find(t=> t.left > 0.004);
  body.innerHTML = `
    <div class="budget-cards three">
      <div class="bcard"><span class="lbl">${t('inv.invoiced')}</span><span class="val">${fmt(invoiced)}</span></div>
      <div class="bcard"><span class="lbl">${t('inv.awaiting')}</span><span class="val">${fmt(invoiced-paid)}</span></div>
      <div class="bcard"><span class="lbl">${t('inv.notYet')}</span><span class="val">${fmt(Math.max(0, contract-invoiced))}</span></div>
    </div>
    <div class="inv-form">
      <h3 class="cb-title" style="margin-top:0">${t('inv.new')}</h3>
      <label class="f"><span>${t('inv.billFor')}</span><select id="payFor">
        ${targets.map((bill,i)=>`<option value="${i}" ${bill===firstOpen?'selected':''}>${escapeHtml(bill.label)} — ${bill.left>0.004 ? fmt(bill.left)+(bill.billed>0?' '+t('inv.left'):'') : t('inv.billed')}</option>`).join('')}
        <option value="custom" ${firstOpen?'':'selected'}>${t('inv.custom')}</option>
      </select></label>
      <div class="f2">
        <label class="f"><span>${t('inv.amount')}</span><input id="payAmount" inputmode="decimal" placeholder="$"></label>
        <label class="f"><span>${t('inv.date')}</span><input id="payDate" type="date" value="${todayStr()}"></label>
      </div>
      <label class="f" id="payDescWrap"><span>${t('inv.description')}</span><input id="payDesc" placeholder="${t('inv.descPh')}"></label>
      <div class="f2">
        <label class="f"><span>${t('inv.status')}</span><select id="payStatus"><option value="open">${t('inv.sent')}</option><option value="paid">${t('inv.paid')}</option></select></label>
        <label class="f"><span>${t('inv.method')}</span><input id="payMethod" placeholder="${t('inv.methodPh')}"></label>
      </div>
      <button class="project-add-btn" id="payAddBtn">${t('inv.create')}</button>
      <button class="dw-add" id="payEditDraws">${t('inv.editDraws')}</button>
    </div>
    <h3 class="cb-title">${t('inv.progress')}</h3>
    <div id="drawTrack"></div>
    <h3 class="cb-title">${t('inv.list')}</h3>
    <div id="payList"></div>`;
  const sel = document.getElementById('payFor'), amt = document.getElementById('payAmount'), desc = document.getElementById('payDesc');
  const sync = ()=>{
    const v = sel.value;
    if(v==='custom'){ amt.value=''; desc.value=''; document.getElementById('payDescWrap').style.display=''; amt.placeholder='$'; return; }
    const t = targets[+v]; amt.value = t.left>0 ? t.left : t.amount; desc.value = t.label;
    document.getElementById('payDescWrap').style.display='';
  };
  sel.onchange = sync; sync();
  document.getElementById('payEditDraws').onclick = ()=> openDrawEditor(()=> renderProjectScreen());
  document.getElementById('payAddBtn').onclick = async ()=>{
    const amount = parseFloat(amt.value.replace(/[^0-9.\-]/g,''))||0;
    if(!amount){ amt.focus(); amt.classList.add('err'); return; }
    const v = sel.value, t = v==='custom' ? null : targets[+v];
    const status = document.getElementById('payStatus').value;
    const btn = document.getElementById('payAddBtn'); btn.disabled = true;
    const invNo = await nextGlobalInvoiceNumber();
    state.project.payments.push({
      id:uid(), number:'INV-'+invNo, date: document.getElementById('payDate').value, amount,
      kind: t ? t.kind : 'custom', refId: t ? t.refId : '', label: desc.value.trim() || (t ? t.label : 'Invoice'),
      status, paidDate: status==='paid' ? document.getElementById('payDate').value : '',
      method: document.getElementById('payMethod').value.trim(), notes:'',
    });
    renderProjectScreen(); showToast(status==='paid' ? t('inv.paymentRecorded') : t('inv.created'));
  };

  const track = document.getElementById('drawTrack');
  const billStatus = { Paid: t('inv.paid'), Invoiced: t('inv.invoiced'), 'Partly billed': t('inv.partly'), 'Not billed': t('inv.notBilled') };
  targets.forEach(bill=>{
    const paidAmt = clientInvoices().filter(p=> p.kind===bill.kind && p.refId===bill.refId && invoicePaid(p)).reduce((s,p)=> s+(parseFloat(p.amount)||0), 0);
    const st = bill.left<=0.004 ? (paidAmt >= bill.amount-0.004 ? 'Paid' : 'Invoiced') : (bill.billed>0 ? 'Partly billed' : 'Not billed');
    const r = document.createElement('div');
    r.className = 'draw-track st-'+st.replace(/\s/g,'').toLowerCase();
    r.innerHTML = `<span class="dt-name">${escapeHtml(bill.label)}</span><span class="dt-amt">${fmt(bill.amount)}</span><span class="dt-st">${billStatus[st]||st}</span>`;
    track.appendChild(r);
  });

  const list = document.getElementById('payList');
  if(!clientInvoices().length){ list.innerHTML=`<p class="pr-empty-note-ui">${t('inv.none')}</p>`; return; }
  clientInvoices().slice().reverse().forEach(p=>{
    const open = !invoicePaid(p);
    const row = document.createElement('div'); row.className='proj-row inv-row'+(open?' open':'');
    row.innerHTML = `
      <div class="proj-row-main">
        <div class="proj-row-title">${escapeHtml(p.label || t('inv.payment'))}</div>
        <div class="proj-row-sub">${p.number?escapeHtml(p.number)+' · ':''}${p.date?prettyDate(p.date):t('inv.noDate')}${p.method?(' · '+escapeHtml(p.method)):''}${p.notes?(' · '+escapeHtml(p.notes)):''}</div>
        <div class="inv-actions">
          <span class="inv-st ${open?'open':'paid'}">${open?t('inv.awaiting'):t('inv.paid')+(p.paidDate?' '+prettyDate(p.paidDate):'')}</span>
          ${open?`<button class="inv-markpaid">${t('inv.markPaid')}</button>`:''}
          <button class="inv-print">${t('inv.print')}</button>
          <button type="button" class="inv-email">${t('send.email')}</button>
          <button type="button" class="inv-text">${t('send.text')}</button>
          <label class="doc-lang">${t('docLang')} <select data-doclang="invoice"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label>
        </div>
      </div>
      <div class="proj-row-amt">${fmt(p.amount)}</div>
      <button class="proj-del" aria-label="${t('inv.delete')}">✕</button>`;
    const mp = row.querySelector('.inv-markpaid');
    if(mp) mp.onclick = ()=>{ p.status='paid'; p.paidDate=todayStr(); renderProjectScreen(); showToast(t('inv.markedPaid')); };
    bindDocLang(row);
    row.querySelector('.inv-print').onclick = ()=> openOrDownloadDocument(withDocLang(selectedDocLang(row, 'invoice'), () => buildInvoiceDocHtml(p)), 'SiteBid-'+(p.number||'Invoice'));
    const sendInv = (kind)=> { const html = withDocLang(selectedDocLang(row, 'invoice'), () => buildInvoiceDocHtml(p)); if(window.__sitebidSendDoc) window.__sitebidSendDoc(html, 'SiteBid-'+(p.number||'Invoice'), kind); };
    row.querySelector('.inv-email').onclick = ()=> sendInv('email');
    row.querySelector('.inv-text').onclick = ()=> sendInv('sms');
    row.querySelector('.proj-del').onclick = ()=>{
      if(!confirm(t('inv.deleteConfirm'))) return;
      state.project.payments = state.project.payments.filter(x=>x.id!==p.id);
      renderProjectScreen();
    };
    list.appendChild(row);
  });
}

/* =================================================================
   PRINTABLE CHANGE ORDER + INVOICE
================================================================= */
function docShell(title, bodyHtml){
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title><style>${BREAKDOWN_DOC_STYLES}
  .doc-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:13px;margin-bottom:22px;font-family:Arial,sans-serif;}
  .doc-note{font-size:12.5px;line-height:1.55;color:#333;font-family:Arial,sans-serif;background:#f5f2ea;border:1px solid #e2dccb;border-radius:4px;padding:10px 12px;margin:0 0 16px;white-space:pre-wrap;}
  .bd-table td.num,.bd-table th.num{text-align:right;white-space:nowrap;}
  .doc-sig{display:flex;gap:44px;margin-top:40px;font-family:Arial,sans-serif;}
  .doc-sig div{flex:1;} .doc-sig .ln{border-bottom:1px solid #333;height:36px;} .doc-sig b{display:block;font-size:12px;margin-top:6px;} .doc-sig small{font-size:11px;color:#555;}
  .due-box{border:2px solid #404a2d;border-radius:6px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;font-family:Arial,sans-serif;margin:16px 0;}
  .due-box span{font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#404a2d;font-weight:700;} .due-box b{font-size:22px;color:#22261c;}
</style></head><body><button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>${bodyHtml}</body></html>`;
}
function docDate(s){ return s ? dParse(s).toLocaleDateString(dateLocale(),{month:'long', day:'numeric', year:'numeric', timeZone:'UTC'}) : '—'; }
function docHeader(title){
  return `<div class="pr-header"><div class="pr-brand">${wordmarkHtml()}</div>
    <div class="pr-sub">${contactSubHtml()}</div>
    <div class="pr-title">${title}</div></div>`;
}
/* =================================================================
   INTERNAL QUOTE BREAKDOWN — every line with sell, sub cost, profit
   and margin, before the job is sold. Confidential.
================================================================= */
function pct(n){ return (isFinite(n) ? (Math.round(n*10)/10) : 0) + '%'; }
function quoteLineRows(){
  const rooms = [];
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType]; if(!room) return;
    const labor = [], material = [];
    room.groups.forEach(g=> g.items.forEach(it=>{
      const k = inst.instanceId+"::"+it.id, qty = inst.qty[k]||0;
      if(qty<=0) return;
      const price = getEffectivePrice(inst, it, k, qty), sub = it.material ? price : getEffectiveSub(inst, it, k, qty);
      const row = { group:g.name, name:it.name, unit:it.unit, qty, price, sell:price*qty, sub, cost: it.material ? price*qty : sub*qty,
        note:(inst.itemNotes||{})[k]||'', inote:(inst.itemInternalNotes||{})[k]||'', changed: inst.priceOverride && inst.priceOverride[k]!==undefined && Math.abs(inst.priceOverride[k]-defaultPriceFor(it, qty))>0.004 };
      row.commission = it.material ? 0 : row.sell*commissionRate();
      row.profit = it.material ? 0 : row.sell - row.cost - row.commission;
      (it.material ? material : labor).push(row);
    }));
    (inst.custom||[]).forEach((c,ci)=>{
      const k = inst.instanceId+"::custom::"+ci, qty = inst.qty[k]||0;
      if(qty<=0) return;
      const sell = customPrice(c)*qty;
      const csub = c.material ? 0 : (parseFloat(c.sub)||0);
      const row = { group:CATALOG[inst.baseType].customOnly?'Line items':customGroupName(inst,c), name:c.name, unit:c.unit||'unit(s)', qty, price:customPrice(c), sell, sub:csub, cost:csub*qty, custom:!csub,
        note:(inst.itemNotes||{})[k]||'', inote:(inst.itemInternalNotes||{})[k]||'' };
      row.commission = c.material ? 0 : sell*commissionRate(); row.profit = c.material ? 0 : sell - row.cost - row.commission;
      (c.material ? material : labor).push(row);
    });
    if(labor.length || material.length) rooms.push({ label:inst.label, labor, material });
  });
  return rooms;
}

function buildInternalQuoteBreakdownHtml(){
  const T = projectTotals(), c = state.client, rooms = quoteLineRows();
  const allLabor = rooms.flatMap(r=> r.labor);
  const margin = T.grand>0 ? T.profit/T.grand*100 : 0;
  const laborMargin = T.labor>0 ? (T.labor - T.subCost)/T.labor*100 : 0;
  const markup = T.subCost>0 ? (T.labor/T.subCost - 1)*100 : 0;

  // things worth a second look before sending the proposal
  const flags = [];
  allLabor.filter(l=> l.price<=0).forEach(l=> flags.push(`<b>${escapeHtml(l.name)}</b> is priced at $0.`));
  allLabor.filter(l=> !l.custom && l.sub<=0 && l.price>0).forEach(l=> flags.push(`<b>${escapeHtml(l.name)}</b> has no sub cost — profit on that line may be overstated.`));
  allLabor.filter(l=> l.custom).forEach(l=> flags.push(`<b>${escapeHtml(l.name)}</b> is a custom item with no sub cost entered — its full price counts as profit.`));
  allLabor.filter(l=> l.profit<0).forEach(l=> flags.push(`<b>${escapeHtml(l.name)}</b> loses ${fmt(-l.profit)} after sub cost and commission.`));
  const thin = allLabor.filter(l=> l.profit>=0 && l.sell>0 && l.profit/l.sell < targetProfit()/100 - 0.0005 && !l.custom);
  if(thin.length) flags.push(`${thin.length} line${thin.length>1?'s':''} under your ${targetProfit()}% profit target: ${thin.slice(0,6).map(l=> escapeHtml(l.name)+' ('+pct(l.profit/l.sell*100)+')').join(', ')}${thin.length>6?'…':''}.`);
  if(T.labor>0 && laborProfitPct(T) < targetProfit() - 0.05) flags.push(`Overall profit is ${pct(laborProfitPct(T))} of labor — under your ${targetProfit()}% target by ${fmt(T.labor*targetProfit()/100 - (T.labor - T.subCost - T.commission))}.`);
  if(T.discountAmount>0) flags.push(`The ${fmt(T.discountAmount)} discount comes straight out of profit.`);
  const dr = drawRows(T.grand);
  if(Math.abs(dr.unallocated)>=0.01) flags.push(`Draw schedule is ${dr.unallocated>0 ? fmt(dr.unallocated)+' short of' : fmt(-dr.unallocated)+' over'} the contract total.`);

  const lineRow = (l)=> `<tr${l.profit<0?' class="neg"':''}>
      <td>${escapeHtml(l.name)}${l.changed?' <span class="tag">price edited</span>':''}${l.custom?' <span class="tag">custom</span>':''}${l.inote?`<div class="inote">🔒 ${escapeHtml(l.inote)}</div>`:''}${l.note?`<div class="cnote">Client note: ${escapeHtml(l.note)}</div>`:''}</td>
      <td class="n">${l.qty}</td><td>${escapeHtml(l.unit)}</td>
      <td class="n">${fmt(l.price)}</td><td class="n b">${fmt(l.sell)}</td>
      <td class="n">${fmt(l.sub)}</td><td class="n">${fmt(l.cost)}</td>
      <td class="n">${fmt(l.commission)}</td><td class="n b">${fmt(l.profit)}</td>
      <td class="n">${l.sell>0 ? pct(l.profit/l.sell*100) : '—'}</td></tr>`;

  const roomsHtml = rooms.map(r=>{
    const sell = r.labor.reduce((s,l)=>s+l.sell,0), cost = r.labor.reduce((s,l)=>s+l.cost,0), com = r.labor.reduce((s,l)=>s+l.commission,0), prof = r.labor.reduce((s,l)=>s+l.profit,0);
    const mat = r.material.reduce((s,l)=>s+l.sell,0);
    let lastGroup = '';
    const laborRows = r.labor.map(l=>{
      const head = l.group!==lastGroup ? `<tr class="grp"><td colspan="10">${escapeHtml(l.group)}</td></tr>` : '';
      lastGroup = l.group; return head + lineRow(l);
    }).join('');
    return `<div class="qb-room">
      <h3>${escapeHtml(r.label)} <span>Sell ${fmt(sell+mat)} · Profit ${fmt(prof)} · ${sell>0?pct(prof/sell*100):'—'} labor margin</span></h3>
      ${r.labor.length ? `<table class="qb"><thead><tr><th>Item</th><th class="n">Qty</th><th>Unit</th><th class="n">Price/unit</th><th class="n">Sell</th><th class="n">Sub/unit</th><th class="n">Sub cost</th><th class="n">Commission</th><th class="n">Profit</th><th class="n">Margin</th></tr></thead>
        <tbody>${laborRows}</tbody>
        <tfoot><tr><td colspan="4">Labor subtotal</td><td class="n">${fmt(sell)}</td><td></td><td class="n">${fmt(cost)}</td><td class="n">${fmt(com)}</td><td class="n">${fmt(prof)}</td><td class="n">${sell>0?pct(prof/sell*100):'—'}</td></tr></tfoot></table>` : ''}
      ${r.material.length ? `<table class="qb mat"><thead><tr><th>Material allowance (pass-through)</th><th class="n">Qty</th><th>Unit</th><th class="n">Allowance</th></tr></thead>
        <tbody>${r.material.map(l=>`<tr><td>${escapeHtml(l.name)}${l.inote?`<div class="inote">🔒 ${escapeHtml(l.inote)}</div>`:''}</td><td class="n">${l.qty}</td><td>${escapeHtml(l.unit)}</td><td class="n">${fmt(l.sell)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">Allowances subtotal</td><td class="n">${fmt(mat)}</td></tr></tfoot></table>` : ''}
    </div>`;
  }).join('') || '<p class="pr-empty-note">No line items selected yet.</p>';

  // client discovery answers + notes (budget, timeline, etc.)
  const dn = state.discoveryNotes || {};
  const disc = DISCOVERY_QUESTIONS.filter(q=> q.type!=='client-text').map(q=>{
    const v = discoveryAnswerValue(q); const a = q.type==='choice' ? (q.options[v]||'') : (v||'');
    return (a || dn[q.key]) ? `<tr><td>${escapeHtml(q.prompt)}</td><td>${escapeHtml(a)||'—'}</td><td>${escapeHtml(dn[q.key]||'')}</td></tr>` : '';
  }).join('');

  const body = `${docHeader('Internal Quote Breakdown — Confidential')}
    <div class="doc-meta">
      <div><span class="pr-label">Customer</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">Prepared</span>${docDate(todayStr())}</div>
      <div><span class="pr-label">Address</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">Status · Consultant</span>${escapeHtml(state.jobStatus||'Draft')}${c.consultant?' · '+escapeHtml(c.consultant):''}</div>
    </div>
    <div class="qb-kpis">
      <div><span>Contract price</span><b>${fmt(T.grand)}</b></div>
      <div><span>Sub / labor cost</span><b>${fmt(T.subCost)}</b></div>
      <div><span>Commission (${commissionPct()}%)</span><b>${fmt(T.commission)}</b></div>
      <div class="hi"><span>Net profit</span><b>${fmt(T.profit)}</b><em>${pct(laborProfitPct(T))} of labor · ${pct(margin)} of contract · target ${targetProfit()}%${hasTargetProfit()?'':' (standard)'}</em></div>
    </div>
    <div class="pr-summary">
      <div class="pr-summary-title">Final numbers</div>
      <div class="pr-sum-row"><span>Labor &amp; services (sell)${Math.abs(grossFactor()-1)>0.0005 ? ` — ${signedPct(grossFactor())}% from standard for ${priceAdjustNote()}` : ''}</span><span>${fmt(T.labor)}</span></div>
      <div class="pr-sum-row"><span>Material allowances (pass-through, no markup)</span><span>${fmt(T.material)}</span></div>
      <div class="pr-sum-row"><span>Subtotal</span><span>${fmt(T.subtotal)}</span></div>
      ${T.discountAmount>0 ? `<div class="pr-sum-row"><span>Discount</span><span>−${fmt(T.discountAmount)}</span></div>` : ''}
      <div class="pr-sum-row"><span><b>Contract price to client</b></span><span><b>${fmt(T.grand)}</b></span></div>
      <div class="pr-sum-row"><span>Less sub / labor cost</span><span>−${fmt(T.subCost)}</span></div>
      <div class="pr-sum-row"><span>Less material allowances (paid out at cost)</span><span>−${fmt(T.material)}</span></div>
      ${T.commission>0 ? `<div class="pr-sum-row"><span>Less commission (${commissionPct()}% of labor)</span><span>−${fmt(T.commission)}</span></div>` : ''}
      <div class="pr-sum-row grand"><span>Net profit</span><span>${fmt(T.profit)}</span></div>
      <div class="pr-sum-row"><span>Margin on contract · margin on labor · markup on sub cost</span><span>${pct(margin)} · ${pct(laborMargin)} · ${pct(markup)}</span></div>
    </div>
    ${flags.length ? `<div class="qb-flags"><div class="pr-summary-title">Check before sending</div><ul>${flags.map(f=>`<li>${f}</li>`).join('')}</ul></div>` : `<div class="qb-flags ok">No pricing issues found: every line has a price and a sub cost, and none lose money.</div>`}
    <div class="pr-allowance-heading">Line items by room</div>
    ${roomsHtml}
    <div class="pr-allowance-heading">Draw schedule</div>
    <table class="qb"><thead><tr><th>Draw</th><th class="n">Amount</th><th class="n">% of contract</th></tr></thead>
      <tbody>${dr.rows.map(r=>`<tr><td>${escapeHtml(drawLabel(r))}</td><td class="n">${fmt(r.amount)}</td><td class="n">${T.grand>0?pct(r.amount/T.grand*100):'—'}</td></tr>`).join('')}</tbody></table>
    ${disc ? `<div class="pr-allowance-heading">Client discovery</div><table class="qb"><thead><tr><th>Question</th><th>Answer</th><th>Note</th></tr></thead><tbody>${disc}</tbody></table>` : ''}
    ${(()=>{ const rr=[]; state.projectRooms.forEach(inst=>{ const wn=inst.wizardNotes||{}; Object.keys(wn).filter(k=>(wn[k]||'').trim()).forEach(k=>{ const stp=(WIZARDS[inst.baseType]||[]).find(x=>x.key===k); rr.push(`<tr><td>${escapeHtml(inst.label)}</td><td>${escapeHtml(stp?stp.prompt:k)}</td><td>${escapeHtml(wn[k])}</td></tr>`); }); });
      return rr.length ? `<div class="pr-allowance-heading">Questionnaire notes</div><table class="qb"><thead><tr><th>Room</th><th>Question</th><th>Note</th></tr></thead><tbody>${rr.join('')}</tbody></table>` : ''; })()}
    <div class="pr-terms"><p>Internal document — not for client distribution. Figures reflect the quote as entered on ${docDate(todayStr())}. Sub costs are the defaults or per-job amounts in the quote tool.</p></div>`;

  return docShell(`Internal Quote Breakdown — ${c.name||''}`, body).replace('</style>', `
  @page{size:letter landscape;margin:0.4in;}
  body{max-width:1040px !important;}
  .qb-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0 0 18px;font-family:Arial,sans-serif;}
  .qb-kpis div{border:1px solid #e2dccb;border-radius:6px;padding:10px 12px;background:#faf8f3;}
  .qb-kpis span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.6px;color:#8a5f30;font-weight:700;}
  .qb-kpis b{display:block;font-size:19px;color:#22261c;margin-top:3px;}
  .qb-kpis em{display:block;font-style:normal;font-size:11px;color:#555;margin-top:2px;}
  .qb-kpis .hi{background:#404a2d;border-color:#404a2d;} .qb-kpis .hi span,.qb-kpis .hi em{color:#e8dcc0;} .qb-kpis .hi b{color:#fff;}
  .qb-flags{font-family:Arial,sans-serif;font-size:12px;background:#fbf3e8;border:1px solid #e6cfae;border-radius:6px;padding:10px 14px;margin:16px 0;}
  .qb-flags.ok{background:#eef4ea;border-color:#c9dcbf;color:#3d5a2e;}
  .qb-flags ul{margin:4px 0 0;padding-left:18px;line-height:1.6;}
  .qb-room{margin:6px 0 16px;break-inside:auto;}
  .qb-room h3{font-family:Arial,sans-serif;font-size:14px;color:#2f3721;margin:14px 0 6px;border-bottom:2px solid #a87640;padding-bottom:4px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;}
  .qb-room h3 span{font-size:11px;font-weight:400;color:#555;}
  table.qb{width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:10.5px;margin-bottom:8px;}
  table.qb th{text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.4px;color:#8a5f30;border-bottom:1.5px solid #a87640;padding:4px 5px;white-space:nowrap;}
  table.qb td{padding:4px 5px;border-bottom:1px solid #eee;vertical-align:top;}
  table.qb .n{text-align:right;white-space:nowrap;} table.qb .b{font-weight:700;}
  table.qb tr.grp td{background:#f5f2ea;font-weight:700;font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;color:#404a2d;}
  table.qb tfoot{display:table-row-group;}
  table.qb tfoot td{font-weight:700;border-top:1.5px solid #333;border-bottom:none;background:#faf8f3;}
  table.qb tr.neg td{color:#b0472c;}
  table.qb .tag{display:inline-block;font-size:8.5px;font-weight:700;color:#8a5f30;border:1px solid #e2c9a4;border-radius:3px;padding:0 3px;margin-left:4px;}
  table.qb .inote{font-size:9.5px;color:#8a5f30;margin-top:2px;} table.qb .cnote{font-size:9.5px;color:#666;margin-top:2px;font-style:italic;}
  table.qb.mat{width:60%;}
  @media print{ body{max-width:100% !important;} .qb-room h3{break-after:avoid;} table.qb tr{break-inside:avoid;} }
</style>`);
}

/* =================================================================
   QUICKBOOKS EXPORT — CSV files QuickBooks Online imports directly
   (Settings > Import data): Customers, Invoices, Bills. Payments
   received are exported as a reference list (QuickBooks doesn't
   import received payments from a file).
================================================================= */

/* Invoice numbers are unique across every job, so they never collide in QuickBooks. */
async function nextGlobalInvoiceNumber(){
  const localMax = clientInvoices().map(p=> parseInt(String(p.number||'').replace(/\D/g,''),10)).filter(n=>!isNaN(n));
  let counter = 1000;
  try{ const r = await safeGet('invoice-counter'); if(r) counter = parseInt(r.value,10)||1000; }catch(e){}
  const next = Math.max(counter, ...(localMax.length?localMax:[1000])) + 1;
  try{ await storageSet('invoice-counter', String(next)); }catch(e){}
  return next;
}

function csvCell(v){ const s = v===null||v===undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; }
function toCsv(header, rows){ return [header, ...rows].map(r=> r.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
function qbDate(s){ if(!s) return ''; const [y,m,d] = s.split('-'); return `${m}/${d}/${y}`; }
function money2(n){ return (Math.round((parseFloat(n)||0)*100)/100).toFixed(2); }
function jobCode(job){ const n = (job.client && job.client.name || 'JOB').replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,4) || 'JOB'; const id = String(job.jobId||'').replace(/[^a-z0-9]/gi,''); return n + id.slice(-3).toUpperCase(); }
function downloadFile(name, text, type){
  const blob = new Blob(['﻿'+text], {type: type||'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=> URL.revokeObjectURL(url), 4000);
}

/* Collect what to export from a list of jobs (each a full saved job object). */
function buildQbData(jobs, from, to, skipExported){
  const inRange = (d)=> !d || ((!from || d>=from) && (!to || d<=to));
  const customers = new Map(), invoices = [], bills = [], received = [];
  const usedInv = new Set();
  jobs.forEach(job=>{
    const c = job.client || {}; const cname = (c.name||'').trim() || 'Unnamed customer';
    const proj = job.project || {};
    const code = jobCode(job);
    let touched = false;
    (proj.payments||[]).forEach(p=>{
      const amt = parseFloat(p.amount)||0;
      if(amt<=0 || !inRange(p.date)) return;
      if(!(skipExported && p.qbInvoiceAt)){
        let no = String(p.number||'').replace(/^INV-/,'') || (code+'-'+String(p.id).slice(-4));
        if(usedInv.has(no)) no = code+'-'+no;           // older per-job numbers could repeat across jobs
        usedInv.add(no);
        invoices.push({ job, rec:p, row:[no, cname, qbDate(p.date), qbDate(p.date), 'Due on receipt', (c.address||'').slice(0,4000), 'Services', p.label||'Invoice', '1', money2(amt), money2(amt)] });
        touched = true;
      }
      if(p.status!=='open' && !(skipExported && p.qbPaidAt)){
        received.push({ job, rec:p, row:[qbDate(p.paidDate||p.date), cname, String(p.number||'').replace(/^INV-/,''), money2(amt), p.method||'', p.label||''] });
        touched = true;
      }
    });
    (proj.invoices||[]).forEach((b,i)=>{
      const amt = parseFloat(b.amount)||0;
      if(amt<=0 || !inRange(b.date) || (skipExported && b.qbBillAt)) return;
      const billNo = (b.number && String(b.number).trim()) ? String(b.number).trim() : `${code}-S${String(i+1).padStart(2,'0')}`;
      const lines = b.parts && b.parts.length ? b.parts.map(p=> ({ label: `${p.room?p.room+' — ':''}${p.cat}`, amount: parseFloat(p.amount)||0, cat: p.cat }))
        : [{ label: b.lineLabel||b.category||'Job cost', amount: amt, cat: b.category||'' }];
      lines.forEach(ln=>{
        const desc = [ln.label, b.notes].filter(Boolean).join(' — ');
        bills.push({ job, rec:b, row:[billNo, (b.vendor||'').trim() || 'Unknown vendor', qbDate(b.date||todayStr()), qbDate(b.date||todayStr()), `${cname}${c.address?' — '+c.address:''}`, /material/i.test(ln.cat) ? 'Job Supplies' : 'Subcontractors', desc, money2(ln.amount)] });
      });
      touched = true;
    });
    if(touched && !customers.has(cname)){
      customers.set(cname, [cname, c.email||'', c.phone||'', c.address||'']);
    }
  });
  return { customers:[...customers.values()], invoices, bills, received };
}

async function loadJobsForExport(scope){
  if(scope==='this') return [ JSON.parse(JSON.stringify(state)) ];
  const list = await getJobIndex(); const out = [];
  for(const j of list){
    if(state.jobId===j.id){ out.push(JSON.parse(JSON.stringify(state))); continue; }
    const r = await safeGet(j.id); if(r){ try{ const job = JSON.parse(r.value); if(!job.jobId) job.jobId = j.id; out.push(job); }catch(e){} }
  }
  return out;
}

function monthBounds(offset){
  const t = new Date(); const d = new Date(Date.UTC(t.getFullYear(), t.getMonth()+offset, 1));
  const start = dFmt(d); const end = dAdd(dFmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1))), -1);
  return [start, end];
}

function openQuickBooksExport(scope){
  const [ms, me] = monthBounds(0);
  openSheet('QuickBooks export', `
    <p class="f-help">${scope==='this' ? `This job only: <b>${escapeHtml(state.client.name||'Untitled')}</b>.` : 'All jobs.'} Download the files, then in QuickBooks Online go to <b>Settings ⚙ › Import data</b>. Import <b>Customers</b> first, then <b>Invoices</b> and <b>Bills</b>.</p>
    <div class="qb-chips">
      <button data-r="this">This month</button><button data-r="last">Last month</button><button data-r="year">This year</button><button data-r="all">All dates</button>
    </div>
    <div class="f2">
      <label class="f"><span>From</span><input id="qbFrom" type="date" value="${ms}"></label>
      <label class="f"><span>To</span><input id="qbTo" type="date" value="${todayStr()}"></label>
    </div>
    <label class="f-check"><input type="checkbox" id="qbSkip" checked> Skip anything already exported (avoids duplicates in QuickBooks)</label>
    <div id="qbSummary" class="qb-summary">Counting…</div>
    <div id="qbFiles" class="qb-files"></div>
    <p class="f-help small">Every invoice uses the product/service <b>Services</b> (QuickBooks Online includes it by default; if yours is missing, add a service named Services or pick another on the mapping screen). Sub payments go to the expense accounts <b>Subcontractors</b> and <b>Job Supplies</b>; if your accounts are named differently, pick yours on the QuickBooks mapping screen. QuickBooks can't import received payments from a file, so the payments list is for marking invoices paid (Receive payment) or for your accountant.</p>
    <button class="sheet-save" id="qbMark" style="width:100%" disabled>Mark these as exported</button>`, async (wrap)=>{
    const $ = (s)=> wrap.querySelector(s);
    const jobs = await loadJobsForExport(scope);
    let data = null;
    const refresh = ()=>{
      data = buildQbData(jobs, $('#qbFrom').value, $('#qbTo').value, $('#qbSkip').checked);
      const sum = (arr, i)=> arr.reduce((s,x)=> s+parseFloat(x.row[i]), 0);
      $('#qbSummary').innerHTML = `<b>${data.invoices.length}</b> invoice${data.invoices.length===1?'':'s'} (${fmt(sum(data.invoices,9))}) · <b>${data.bills.length}</b> sub payment${data.bills.length===1?'':'s'} (${fmt(sum(data.bills,7))}) · <b>${data.received.length}</b> payment${data.received.length===1?'':'s'} received · <b>${data.customers.length}</b> customer${data.customers.length===1?'':'s'}` +
        (data.invoices.length>100 || data.bills.length>100 ? `<br><span class="bad">QuickBooks imports up to 100 invoices or bills at a time — use a shorter date range.</span>` : '');
      const stamp = ($('#qbFrom').value||'all') + '_to_' + ($('#qbTo').value||'all');
      const files = [
        ['1. Customers', data.customers.length, ()=> downloadFile(`SiteBid-QB-Customers_${stamp}.csv`, toCsv(['Name','Email','Phone','Billing Street'], data.customers))],
        ['2. Invoices', data.invoices.length, ()=> downloadFile(`SiteBid-QB-Invoices_${stamp}.csv`, toCsv(['InvoiceNo','Customer','InvoiceDate','DueDate','Terms','Memo','Item(Product/Service)','ItemDescription','ItemQuantity','ItemRate','ItemAmount'], data.invoices.map(x=>x.row)))],
        ['3. Bills (sub payments)', data.bills.length, ()=> downloadFile(`SiteBid-QB-Bills_${stamp}.csv`, toCsv(['Bill No','Vendor','Bill Date','Due Date','Memo','Account','Line Description','Line Amount'], data.bills.map(x=>x.row)))],
        ['Payments received (reference)', data.received.length, ()=> downloadFile(`SiteBid-Payments-Received_${stamp}.csv`, toCsv(['Date','Customer','Invoice No','Amount','Method','For'], data.received.map(x=>x.row)))],
      ];
      $('#qbFiles').innerHTML = '';
      files.forEach(([label, n, fn])=>{
        const b = document.createElement('button'); b.className = 'qb-file'; b.disabled = !n;
        b.innerHTML = `<span>${label}</span><em>${n ? 'Download .csv' : 'Nothing to export'}</em>`;
        b.onclick = ()=>{ fn(); b.classList.add('done'); b.querySelector('em').textContent = 'Downloaded ✓'; $('#qbMark').disabled = false; };
        $('#qbFiles').appendChild(b);
      });
      $('#qbMark').disabled = true;
    };
    wrap.querySelectorAll('.qb-chips button').forEach(b=> b.onclick = ()=>{
      const r = b.dataset.r;
      if(r==='this'){ const [a,z] = monthBounds(0); $('#qbFrom').value=a; $('#qbTo').value=z; }
      else if(r==='last'){ const [a,z] = monthBounds(-1); $('#qbFrom').value=a; $('#qbTo').value=z; }
      else if(r==='year'){ $('#qbFrom').value = todayStr().slice(0,4)+'-01-01'; $('#qbTo').value = todayStr().slice(0,4)+'-12-31'; }
      else { $('#qbFrom').value=''; $('#qbTo').value=''; }
      refresh();
    });
    ['#qbFrom','#qbTo','#qbSkip'].forEach(s=> $(s).addEventListener('change', refresh));
    refresh();
    if(scope==='this' && !state.jobId){ $('#qbMark').title = 'Save the job first'; }
    $('#qbMark').onclick = async ()=>{
      if(scope==='this' && !state.jobId){ alert('Save this job first so the export can be remembered.'); return; }
      if(!confirm('Mark everything in these files as exported? Next time they\'ll be skipped so QuickBooks doesn\'t get duplicates.')) return;
      const now = new Date().toISOString();
      const touchedJobs = new Set();
      data.invoices.forEach(x=>{ x.rec.qbInvoiceAt = now; touchedJobs.add(x.job); });
      data.received.forEach(x=>{ x.rec.qbPaidAt = now; touchedJobs.add(x.job); });
      data.bills.forEach(x=>{ x.rec.qbBillAt = now; touchedJobs.add(x.job); });
      try{
        for(const job of touchedJobs){
          if(job.jobId && state.jobId===job.jobId){
            state.project = job.project;   // keep the open job in step, then save it
            await storageSet(job.jobId, JSON.stringify(state)); markSaved();
          } else if(job.jobId){ await storageSet(job.jobId, JSON.stringify(job)); }
        }
        closeSheet(); showToast('Marked as exported');
        if(state.screen==='project') renderProjectScreen();
      }catch(err){ alert('Could not mark as exported:\n\n'+err.message); }
    };
  });
}

/* =================================================================
   ESTIMATE FOR QUICKBOOKS — copy-ready scope + total, no line prices
   and no company info (QuickBooks adds your company header itself).
================================================================= */
function scopeTextForRoom(inst){
  const room = CATALOG[inst.baseType]; if(!room) return '';
  const lines = [];
  room.groups.forEach(g=>{
    const active = g.items.filter(it=> (inst.qty[inst.instanceId+"::"+it.id]||0) > 0);
    const extra = customsInGroup(inst, g.name).filter(x=> (inst.qty[x.k]||0) > 0);
    if(!active.length && !extra.length) return;
    lines.push(showName(g.name) + ':');
    extra.forEach(x=> active.push({ name:x.c.name, material:x.c.material && !/allowance/i.test(x.c.name), unit:x.c.unit||'unit(s)', id:'custom::'+x.ci }));
    active.forEach(it=>{
      const k = inst.instanceId+"::"+it.id, qty = inst.qty[k]||0;
      const note = (inst.itemNotes||{})[k];
      lines.push(`  • ${showName(it.name)}${it.material?' ('+t('allowanceTag')+')':''} — ${qtyUnit(qty, it.unit)}${note?` (${note})`:''}`);
    });
  });
  const custom = room.customOnly ? (inst.custom||[]).filter((c,ci)=> (inst.qty[inst.instanceId+"::custom::"+ci]||0) > 0) : [];
  if(custom.length){
    lines.push('Line items:');
    custom.forEach(c=>{
      const ci = inst.custom.indexOf(c), k = inst.instanceId+"::custom::"+ci;
      const note = (inst.itemNotes||{})[k];
      lines.push(`  • ${c.name}${c.material && !/allowance/i.test(c.name)?' (allowance)':''} — ${qtyUnit(inst.qty[k]||0, c.unit)}${note?` (${note})`:''}`);
    });
  }
  return lines.join('\n');
}
function qbEstimateParts(includeDraws){
  const T = projectTotals();
  const rooms = state.projectRooms.map(inst=>({ inst, total: roomTotalFor(inst).grand })).filter(r=> r.total>0);
  const roomBlocks = rooms.map(r=> `${showRoom(r.inst.label).toUpperCase()}\n${scopeTextForRoom(r.inst)}`);
  const dr = drawRows(T.grand);
  const schedule = t('qb.schedule') + '\n' + dr.rows.map(r=> `  • ${drawLabel(r)}: ${fmt(r.amount)}`).join('\n');
  const terms = t('qb.termsTitle') + '\n' + t('qb.terms');
  const scheduleTerms = schedule + '\n\n' + terms;
  const taxLine = T.tax > 0 ? `\n${t('tax.line')}: ${fmt(T.tax)}` : '';
  const footer = includeDraws ? '\n\n' + scheduleTerms : '';
  return { T, rooms, whole: t('qb.scopeTitle') + '\n\n' + roomBlocks.join('\n\n') + taxLine + footer, footer, scheduleTerms };
}
async function copyText(text, btn){
  let ok = false;
  try{ await navigator.clipboard.writeText(text); ok = true; }catch(e){
    try{ const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); }catch(_){}
  }
  if(btn){ const old = btn.textContent; btn.textContent = ok ? 'Copied ✓' : 'Select & copy'; btn.classList.toggle('copied', ok); setTimeout(()=>{ btn.textContent = old; btn.classList.remove('copied'); }, 1600); }
  if(!ok) showToast('Copy blocked — press and hold the text to copy it');
}

function openQbEstimateSheet(){
  const c = state.client;
  if(!state.projectRooms.some(inst=> roomTotalFor(inst).grand>0)){ alert('Add some line items to the quote first.'); return; }
  const QB_LIMIT = 4000; // QuickBooks description field
  const render = (wrap)=>{
    const mode = wrap.querySelector('input[name=qbeMode]:checked').value;
    const draws = wrap.querySelector('#qbeDraws').checked;
    const P = qbEstimateParts(draws);
    const out = wrap.querySelector('#qbeOut');
    const field = (label, value, mono)=> `<div class="qbe-field"><span>${label}</span><div class="qbe-val${mono?' mono':''}">${escapeHtml(value)||'—'}</div>${value?'<button class="qbe-copy">Copy</button>':''}</div>`;
    let html = `<div class="qbe-block"><h4>Customer</h4>${field('Name', c.name)}${field('Address', c.address)}${field('Email', c.email)}${field('Phone', c.phone)}</div>`;
    if(mode==='one'){
      const tooLong = P.whole.length > QB_LIMIT;
      html += `<div class="qbe-block"><h4>Line 1 — Product/service: <b>Services</b></h4>
        ${field('Amount', money2(P.T.grand), true)}
        <div class="qbe-field col"><span>Description ${tooLong?`<b class="bad">— ${P.whole.length} characters; QuickBooks allows ${QB_LIMIT}. Switch to “One line per room”.</b>`:`<em>${P.whole.length} / ${QB_LIMIT} characters</em>`}</span>
          <textarea readonly rows="10">${escapeHtml(P.whole)}</textarea><button class="qbe-copy">Copy description</button></div></div>`;
    } else {
      P.rooms.forEach((r,i)=>{
        const desc = `${r.inst.label.toUpperCase()}\n${scopeTextForRoom(r.inst)}` + (i===P.rooms.length-1 ? P.footer : '');
        html += `<div class="qbe-block"><h4>Line ${i+1} — Product/service: <b>Services</b></h4>${field('Amount', money2(r.total), true)}
          <div class="qbe-field col"><span>Description <em>${desc.length} / ${QB_LIMIT}</em></span><textarea readonly rows="7">${escapeHtml(desc)}</textarea><button class="qbe-copy">Copy description</button></div></div>`;
      });
      if(P.T.discountAmount>0) html += `<p class="cb-unlinked">Room amounts are before the discount. Enter the <b>${fmt(P.T.discountAmount)}</b> discount in QuickBooks' discount box so the total matches ${fmt(P.T.grand)}.</p>`;
    }
    html += `<div class="qbe-block"><h4>Payment schedule &amp; terms</h4>
      <div class="qbe-field col"><span>Paste into <b>Note to customer</b> at the bottom of the estimate <em>${P.scheduleTerms.length} characters</em></span>
        <textarea readonly rows="9" id="qbeTerms">${escapeHtml(P.scheduleTerms)}</textarea><button class="qbe-copy">Copy schedule &amp; terms</button></div></div>`;
    html += `<div class="qbe-total">Estimate total <b>${fmt(P.T.grand)}</b></div>`;
    out.innerHTML = html;
    out.querySelectorAll('.qbe-field').forEach(f=>{
      const b = f.querySelector('.qbe-copy'); if(!b) return;
      const src = f.querySelector('textarea') || f.querySelector('.qbe-val');
      b.onclick = ()=> copyText(src.value!==undefined ? src.value : src.textContent, b);
    });
  };
  openSheet('Estimate for QuickBooks', `
    <p class="f-help">In QuickBooks Online: <b>+ New → Estimate</b>, pick (or add) the customer, then paste each line below. Use the product/service <b>Services</b>. No company info or item prices are included — QuickBooks adds your company header.</p>
    <div class="qbe-modes">
      <label><input type="radio" name="qbeMode" value="one" checked> One line, one total <em>(client sees only the total)</em></label>
      <label><input type="radio" name="qbeMode" value="rooms"> One line per room <em>(shows each room's total)</em></label>
    </div>
    <label class="f-check"><input type="checkbox" id="qbeDraws"> Also add the payment schedule &amp; terms to the end of the description</label>
    <div id="qbeOut"></div>`, (wrap)=>{
    wrap.querySelectorAll('input[name=qbeMode]').forEach(r=> r.onchange = ()=> render(wrap));
    wrap.querySelector('#qbeDraws').onchange = ()=> render(wrap);
    render(wrap);
  });
}

function signedBlock(docType){
  const sig = state.signatures && state.signatures[docType];
  if(!sig || !sig.name) return '';
  const img = sig.image ? `<img alt="" src="${sig.image}" style="height:64px">` : '<div class="ln"></div>';
  return `${img}<b>${escapeHtml(sig.name)}</b><small>${escapeHtml(sig.at)} · ${fmt(sig.total)}</small>`;
}
function proposalPhotos(){
  const on = document.getElementById('includePhotos');
  const photos = (window.__sitebidPhotoCache || []).filter(p => !state.jobId || p.jobId === state.jobId);
  if(!on || !on.checked || !photos.length) return '';
  return `<div class="pr-photos">${photos.map(p => `<figure><img alt="${escapeHtml(p.caption||t('photo.job'))}" src="${p.dataUrl}" style="max-width:100%"><figcaption>${escapeHtml(p.caption||'')}</figcaption></figure>`).join('')}</div>`;
}
function buildChangeOrderDocHtml(co){
  const c = state.client, totals = coTotals(co);
  const base = projectTotals().grand;
  const priorApproved = changeOrders().filter(x=> x.status==='Approved' && x.id!==co.id && x.number<co.number).reduce((s,x)=> s+coTotals(x).sell, 0);
  const before = base + priorApproved;
  const rows = (co.items||[]).filter(it=> (it.desc||'').trim() || it.price!=='').map(it=>{
    const q = parseFloat(it.qty)||0, pr = parseFloat(it.price)||0;
    return `<tr><td>${escapeHtml(it.desc)||'—'}</td><td class="num">${q}</td><td class="num">${fmt(pr)}</td><td class="num">${fmt(q*pr)}</td></tr>`;
  }).join('');
  const body = `${docHeader(t('pdf.changeOrder')+' #'+co.number)}
    <div class="doc-meta">
      <div><span class="pr-label">${t('pdf.customer')}</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">${t('pdf.date')}</span>${docDate(co.date||todayStr())}</div>
      <div><span class="pr-label">${t('pdf.projectAddress')}</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">${t('pdf.change')}</span>${escapeHtml(co.title)}</div>
    </div>
    ${co.notes ? `<div class="doc-note">${escapeHtml(co.notes)}</div>` : ''}
    <table class="bd-table"><thead><tr><th>${t('pdf.description')}</th><th class="num">${t('pdf.qty')}</th><th class="num">${t('pdf.unitPrice')}</th><th class="num">${t('pdf.amount')}</th></tr></thead><tbody>${rows || '<tr><td colspan="4">—</td></tr>'}</tbody></table>
    <div class="pr-summary">
      <div class="pr-sum-row"><span>${t('pdf.coBefore')}</span><span>${fmt(before)}</span></div>
      <div class="pr-sum-row"><span>${t('pdf.thisCO')}</span><span>${totals.sell<0?'':'+'}${fmt(totals.sell)}</span></div>
      <div class="pr-sum-row grand"><span>${t('pdf.newContract')}</span><span>${fmt(before + totals.sell)}</span></div>
      ${state.taxMode === 'all' && (parseFloat(state.taxRate)||0) > 0 ? `<div class="pr-sum-row"><span>${t('tax.line')}</span><span>${fmt(Math.round(totals.sell * (parseFloat(state.taxRate)||0)) / 100)}</span></div>` : ''}
      ${co.scheduleDays ? `<div class="pr-sum-row"><span>${t('pdf.scheduleImpact')}</span><span>+${co.scheduleDays} ${co.scheduleDays>1?t('pdf.workdays'):t('pdf.workday')}</span></div>` : ''}
    </div>
    <div class="pr-terms"><p>${t('pdf.coTerms')}</p></div>
    <div class="doc-sig"><div>${signedBlock('changeorder') || '<div class="ln"></div><b>'+t('pdf.clientSignature')+'</b><small>'+t('pdf.dateLine')+'</small>'}</div><div><div class="ln"></div><b>${COMPANY.legalName}</b><small>${t('pdf.dateLine')}</small></div></div>`;
  return docShell(`${t('pdf.changeOrder')} #${co.number} — ${c.name||''}`, body);
}
function buildInvoiceDocHtml(p){
  const c = state.client, contract = contractTotal();
  const paidOthers = clientInvoices().filter(x=> x.id!==p.id && invoicePaid(x)).reduce((s,x)=> s+(parseFloat(x.amount)||0), 0);
  const open = !invoicePaid(p);
  const balanceAfter = contract - paidOthers - (parseFloat(p.amount)||0);
  const body = `${docHeader(t('pdf.invoice'))}
    <div class="doc-meta">
      <div><span class="pr-label">${t('pdf.billTo')}</span>${escapeHtml(c.name)||'—'}<br>${escapeHtml(c.address)||''}</div>
      <div><span class="pr-label">${t('pdf.invoiceNo')}</span>${escapeHtml(p.number||'—')}</div>
      <div><span class="pr-label">${t('pdf.invoiceDate')}</span>${docDate(p.date)}</div>
      <div><span class="pr-label">${t('pdf.status')}</span>${open?t('pdf.due'):t('pdf.paid')+(p.paidDate?' '+docDate(p.paidDate):'')+(p.method?' · '+escapeHtml(p.method):'')}</div>
    </div>
    <table class="bd-table"><thead><tr><th>${t('pdf.description')}</th><th class="num">${t('pdf.amount')}</th></tr></thead>
      <tbody><tr><td>${escapeHtml(p.label ? showName(p.label) : t('pdf.invoice'))}</td><td class="num">${fmt(p.amount)}</td></tr></tbody></table>
    <div class="due-box"><span>${open?t('pdf.amountDue'):t('pdf.amountPaid')}</span><b>${fmt(p.amount)}</b></div>
    <div class="pr-summary">
      <div class="pr-summary-title">${t('pdf.contractSummary')}</div>
      <div class="pr-sum-row"><span>${t('pdf.originalContract')}</span><span>${fmt(projectTotals().grand)}</span></div>
      ${projectTotals().tax > 0 ? `<div class="pr-sum-row"><span>${t('tax.line')}</span><span>${fmt(projectTotals().tax)}</span></div><div class="pr-sum-row"><span>${t('tax.due')}</span><span>${fmt(projectTotals().amountDue)}</span></div>` : ''}
      ${approvedCOTotal() ? `<div class="pr-sum-row"><span>${t('pdf.approvedCO')}</span><span>${fmt(approvedCOTotal())}</span></div>` : ''}
      <div class="pr-sum-row"><span>${t('pdf.currentContract')}</span><span>${fmt(contract)}</span></div>
      <div class="pr-sum-row"><span>${open?t('pdf.paidToDate'):t('pdf.otherPayments')}</span><span>${fmt(paidOthers)}</span></div>
      ${open?'':`<div class="pr-sum-row"><span>${t('pdf.thisPayment')}</span><span>${fmt(p.amount)}</span></div>`}
      <div class="pr-sum-row grand"><span>${open?t('pdf.balanceAfter'):t('pdf.balanceLeft')}</span><span>${fmt(balanceAfter)}</span></div>
    </div>
    <div class="pr-terms"><p>${t('pdf.thanks')} ${COMPANY.payableTo} ${t('pdf.questionsCall')} ${COMPANY.phone}.</p></div>
    <div class="doc-sig"><div>${signedBlock('invoice') || '<div class="ln"></div><b>'+t('pdf.clientSignature')+'</b><small>'+t('pdf.dateLine')+'</small>'}</div></div>`;
  return docShell(`${t('pdf.invoice')} ${p.number||''} — ${c.name||''}`, body);
}

function renderProjectBudget(body){
  const totals = projectTotals();
  const invoicedByClient = paymentsTotal();
  const paidToVendors = invoicesTotal();
  const at = allowanceTotals();
  const materialsActual = at.actualCount>0 ? at.actual : 0;
  const totalActualExpenses = paidToVendors + materialsActual;
  const contract = contractTotal();
  const finalNetProfit = contract - totalActualExpenses - totals.commission;
  body.innerHTML = `
    <div class="budget-cards">
      <div class="bcard"><span class="lbl">Contract Total</span><span class="val">${fmt(contract)}</span></div>
      <div class="bcard"><span class="lbl">Paid by Client</span><span class="val">${fmt(invoicedByClient)}</span></div>
      <div class="bcard"><span class="lbl">Balance Due</span><span class="val">${fmt(contract-invoicedByClient)}</span></div>
      <div class="bcard"><span class="lbl">Paid to Vendors/Subs</span><span class="val">${fmt(paidToVendors)}</span></div>
      <div class="bcard"><span class="lbl">Materials Actual Cost</span><span class="val">${at.actualCount>0?fmt(materialsActual):'—'}</span></div>
      <div class="bcard"><span class="lbl">Total Actual Expenses</span><span class="val">${fmt(totalActualExpenses)}</span></div>
      <div class="bcard"><span class="lbl">Est. Net Profit (quote + COs)</span><span class="val">${fmt(totals.profit + approvedCOTotal() - approvedCOCost())}</span></div>
      <div class="bcard${finalNetProfit<0?' neg':''}"><span class="lbl">Final Net Profit</span><span class="val">${fmt(finalNetProfit)}</span></div>
    </div>
    <div id="costBudgetHost"></div>
    <h3 class="cb-title">Material allowances</h3>
    <p class="project-tab-note">Enter the real purchase cost for each material allowance as it's bought. Allowances are billed pass-through with no markup, so the variance below is what's gained (or owed back / billed as a change order) on that line. "Final Net Profit" updates live as you record vendor payments and actual material costs.</p>
    <div id="allowList"></div>
  `;
  renderCostBudget(document.getElementById('costBudgetHost'));
  const list = document.getElementById('allowList');
  const cbo = costBudgetLines();
  const otherMat = cbo.otherPaid[OTHER_MATERIALS]||0;
  const otherBox = document.createElement('details');
  otherBox.className = 'cb-room cb-cat';
  otherBox.open = cbOpen.has('allow|other');
  otherBox.addEventListener('toggle', ()=>{ if(otherBox.open) cbOpen.add('allow|other'); else cbOpen.delete('allow|other'); });
  const omEntries = [];
  (state.project.invoices||[]).forEach(inv=> legacyParts(inv).forEach(p=>{ if(p.bucket==='x:'+OTHER_MATERIALS || (!inv.parts && inv.category===OTHER_MATERIALS)) omEntries.push({inv,p}); }));
  otherBox.innerHTML = `<summary><div class="cb-cat-top"><span class="cb-cat-name">${OTHER_MATERIALS} <em>not in the quote</em></span><span class="cb-cat-budget">${fmt(otherMat)} <span class="caret">▾</span></span></div>
      <div class="cb-cat-foot"><span>Lumber, screws, supplies — anything you buy that isn't an allowance line. Comes out of your profit.</span></div></summary>
    <div class="cb-cat-actions"><button class="cb-pay om-add">+ Record materials purchase</button></div>
    ${omEntries.length ? omEntries.map(({inv,p})=>`<div class="cb-line"><div class="cb-line-top"><div class="cb-line-name">${escapeHtml(inv.vendor||'Unnamed vendor')}<span>${inv.date?new Date(inv.date+'T00:00:00').toLocaleDateString():''}${inv.notes?' · '+escapeHtml(inv.notes):''}</span></div><b class="om-amt">${fmt(p.amount)}</b></div></div>`).join('') : '<p class="pr-empty-note-ui" style="padding:0 12px 12px;">No purchases recorded yet.</p>'}`;
  otherBox.querySelector('.om-add').onclick = (e)=>{ e.preventDefault(); openSubPaymentSheet('x:'+OTHER_MATERIALS); };
  if(at.rows.length===0){
    list.innerHTML = '<p class="pr-empty-note-ui">No material allowance line items on this job.</p>';
    list.appendChild(otherBox);
    return;
  }
  // group: room > category (same sections as the quote)
  const multiRoomA = new Set(at.rows.map(r=>r.roomId)).size > 1;
  const groupsA = [];
  at.rows.forEach(r=>{
    let gRoom = groupsA.find(x=> x.id===r.roomId); if(!gRoom){ gRoom = { id:r.roomId, label:r.roomLabel, cats:[] }; groupsA.push(gRoom); }
    let gCat = gRoom.cats.find(x=> x.name===r.cat); if(!gCat){ gCat = { name:r.cat, rows:[] }; gRoom.cats.push(gCat); }
    gCat.rows.push(r);
  });
  const allowHosts = {};
  groupsA.forEach(gr=>{
    if(multiRoomA) list.insertAdjacentHTML('beforeend', `<div class="cb-roomhead static">${escapeHtml(gr.label)}</div>`);
    gr.cats.forEach(gc=>{
      const charged = gc.rows.reduce((s,r)=> s+r.charged,0), actual = gc.rows.reduce((s,r)=> s+(r.actualCost||0),0), n = gc.rows.filter(r=> r.actualCost!==null).length;
      const box = document.createElement('details'); box.className = 'cb-room cb-cat';
      const key = 'allow|'+gr.id+'|'+gc.name; box.open = cbOpen.has(key);
      box.addEventListener('toggle', ()=>{ if(box.open) cbOpen.add(key); else cbOpen.delete(key); });
      const varc = charged - actual;
      box.innerHTML = `<summary><div class="cb-cat-top"><span class="cb-cat-name">${escapeHtml(gc.name)} <em>${gc.rows.length} allowance${gc.rows.length>1?'s':''}</em></span><span class="cb-cat-budget">${fmt(charged)} <span class="caret">▾</span></span></div>
        <div class="cb-cat-foot"><span>Actual <b>${n?fmt(actual):'—'}</b>${n<gc.rows.length&&n?` (${n} of ${gc.rows.length})`:''}</span>${n?`<span class="${varc<0?'neg':''}">${varc<0?'Over by':'Under by'} <b>${fmt(Math.abs(varc))}</b></span>`:''}</div></summary>`;
      gc.rows.forEach(r=> allowHosts[r.key] = box);
      list.appendChild(box);
    });
  });
  list.appendChild(otherBox);
  at.rows.forEach(r=>{
    const row = document.createElement('div');
    row.className = 'allow-row';
    const variance = r.actualCost!==null ? (r.charged - r.actualCost) : null;
    row.innerHTML = `
      <div class="allow-row-head">
        <div>
          <div class="proj-row-title">${escapeHtml(r.name)}</div>
          <div class="proj-row-sub">${escapeHtml(r.roomLabel)} · ${r.qty} ${escapeHtml(r.unit)}</div>
        </div>
        <div class="proj-row-amt">${fmt(r.charged)}</div>
      </div>
      <div class="allow-row-fields">
        <input type="text" class="actualCost" inputmode="decimal" placeholder="Actual cost $" value="${r.actualCost!==null?r.actualCost:''}">
        <input type="text" class="vendor" placeholder="Vendor / supplier" value="${escapeHtml(r.vendor)}">
        <input type="text" class="notes" placeholder="Notes" value="${escapeHtml(r.notes)}">
      </div>
      <div class="allow-variance${variance!==null && variance<0 ? ' neg':''}">${variance!==null ? 'Variance: '+fmt(variance) : 'Actual cost not entered yet'}</div>
    `;
    const save = ()=>{
      const actualCostVal = row.querySelector('.actualCost').value.trim();
      state.project.allowanceActuals[r.key] = {
        actualCost: actualCostVal===''? null : (parseFloat(actualCostVal.replace(/[^0-9.\-]/g,''))||0),
        vendor: row.querySelector('.vendor').value.trim(),
        notes: row.querySelector('.notes').value.trim(),
      };
    };
    row.querySelector('.actualCost').addEventListener('change', ()=>{ save(); renderProjectScreen(); });
    row.querySelector('.vendor').addEventListener('change', ()=>{ save(); renderProjectScreen(); });
    row.querySelector('.notes').addEventListener('change', ()=>{ save(); renderProjectScreen(); });
    (allowHosts[r.key] || list).appendChild(row);
  });
}

function renderProjectExport(body){
  body.innerHTML = `
    <p class="project-tab-note">These pull live from the schedule, invoices, payments and allowance data recorded on this project. Save the job first so the numbers reflect your latest entries.</p>
    <button class="print-btn" id="btnInternalBreakdown">${t('internalBreakdown')}</button>
    <label class="doc-lang">${t('docLang')} <select data-doclang="internal-breakdown"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label>
    <button class="print-btn" id="btnClientBreakdown" style="margin-top:8px;border-color:var(--ink-dim);color:var(--ink-dim);">${t('clientBreakdown')}</button>
    <label class="doc-lang">${t('docLang')} <select data-doclang="client-breakdown"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label>
    <button class="print-btn" id="btnScheduleCal" style="margin-top:8px;border-color:var(--ink-dim);color:var(--ink-dim);">Generate client schedule calendar (PDF)</button>
    <button class="print-btn" id="btnQbThis" style="margin-top:8px;border-color:#7fae68;color:#9cc489;">QuickBooks export — this job (CSV)</button>
  `;
  document.getElementById('btnScheduleCal').onclick = ()=> openPrintScheduleSheet();
  document.getElementById('btnQbThis').onclick = ()=> openQuickBooksExport('this');
  document.getElementById('btnInternalBreakdown').onclick = ()=>{
    let html;
    try{ html = withDocLang(selectedDocLang(document, 'internal-breakdown'), () => buildStandaloneInternalBreakdownHtml()); }
    catch(err){ console.error(err); alert('Could not build the internal breakdown. '+err.message); return; }
    openOrDownloadDocument(html, 'SiteBid-Internal-Breakdown');
  };
  document.getElementById('btnClientBreakdown').onclick = ()=>{
    let html;
    try{ html = withDocLang(selectedDocLang(document, 'client-breakdown'), () => buildStandaloneClientBreakdownHtml()); }
    catch(err){ console.error(err); alert('Could not build the client breakdown. '+err.message); return; }
    openOrDownloadDocument(html, 'SiteBid-Client-Breakdown');
  };
}

/* ---- Internal complete breakdown (PDF) ---- */
function buildInternalBreakdownBodyHtml(){
  const totals = projectTotals();
  const c = state.client;
  const today = new Date().toLocaleDateString(dateLocale(), {year:'numeric', month:'long', day:'numeric'});
  const invoicedByClient = paymentsTotal(); // client money actually received
  const contract = contractTotal();
  const balance = contract - invoicedByClient;
  const paidToVendors = invoicesTotal(); // "Payments" tab — money paid out to vendors/subs
  const at = allowanceTotals();

  const materialsActual = at.actualCount>0 ? at.actual : 0;
  const totalActualExpenses = paidToVendors + materialsActual;
  const finalNetProfit = contract - totalActualExpenses - totals.commission;
  const anyActualsRecorded = paidToVendors>0 || at.actualCount>0;
  const allMaterialsFinalized = at.rows.length>0 && at.actualCount===at.rows.length;

  let html = `
    <div class="pr-header">
      <div class="pr-brand">${wordmarkHtml()}</div>
      <div class="pr-sub">${contactSubHtml()}</div>
      <div class="pr-title">Internal Complete Breakdown — Confidential</div>
    </div>
    <div class="pr-client-grid">
      <div><span class="pr-label">Customer</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">Report Date</span>${today}</div>
      <div><span class="pr-label">Address</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">Job Status</span>${escapeHtml(state.jobStatus)||'—'}</div>
    </div>

    <div class="pr-summary">
      <div class="pr-summary-title">Final Results${allMaterialsFinalized ? '' : ' — running total, not all actual costs entered yet'}</div>
      <div class="pr-sum-row"><span>Original Contract</span><span>${fmt(totals.grand)}</span></div>
      <div class="pr-sum-row"><span>Approved Change Orders</span><span>${fmt(approvedCOTotal())}</span></div>
      <div class="pr-sum-row"><span>Contract Total (charged to client)</span><span>${fmt(contract)}</span></div>
      <div class="pr-sum-row"><span>Payments to Vendors/Subs (actual)</span><span>${paidToVendors>0?fmt(paidToVendors):'none recorded yet'}</span></div>
      <div class="pr-sum-row"><span>Materials — Actual Cost (${at.actualCount} of ${at.rows.length} items priced)</span><span>${at.actualCount>0?fmt(materialsActual):'none recorded yet'}</span></div>
      <div class="pr-sum-row"><span>Total Actual Expenses</span><span>${anyActualsRecorded?fmt(totalActualExpenses):'$0 recorded yet'}</span></div>
      <div class="pr-sum-row"><span>Commission (${commissionPct()}% of labor)</span><span>${fmt(totals.commission)}</span></div>
      <div class="pr-sum-row grand"><span>Final Net Profit</span><span>${fmt(finalNetProfit)}</span></div>
    </div>

    <div class="pr-summary">
      <div class="pr-summary-title">Invoices — Client</div>
      <div class="pr-sum-row"><span>Total Invoiced</span><span>${fmt(invoicedTotal())}</span></div>
      <div class="pr-sum-row"><span>Received to Date</span><span>${fmt(invoicedByClient)}</span></div>
      <div class="pr-sum-row grand"><span>Balance Due</span><span>${fmt(balance)}</span></div>
    </div>

    <div class="pr-summary">
      <div class="pr-summary-title">At Time of Quote — Estimate (for reference)</div>
      <div class="pr-sum-row"><span>Labor / Project Cost (charged)</span><span>${fmt(totals.labor)}</span></div>
      <div class="pr-sum-row"><span>Material Allowances (charged)</span><span>${fmt(totals.material)}</span></div>
      <div class="pr-sum-row"><span>Estimated Sub Cost (labor)</span><span>${fmt(totals.subCost)}</span></div>
      <div class="pr-sum-row"><span>Discount Given</span><span>-${fmt(totals.discountAmount)}</span></div>
      <div class="pr-sum-row grand"><span>Estimated Net Profit (at quote)</span><span>${fmt(totals.profit)}</span></div>
    </div>
  `;

  html += `<div class="pr-allowance-heading">Materials — Charged vs. Actual Cost</div>`;
  if(at.rows.length===0){
    html += `<p class="pr-empty-note">No material allowance line items on this job.</p>`;
  } else {
    html += `<table class="bd-table"><thead><tr><th>Item</th><th>Room</th><th>Qty</th><th>Charged</th><th>Actual Cost</th><th>Variance</th><th>Vendor / Notes</th></tr></thead><tbody>`;
    at.rows.forEach(r=>{
      const variance = r.actualCost!==null ? (r.charged-r.actualCost) : null;
      html += `<tr>
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.roomLabel)}</td>
        <td>${r.qty} ${escapeHtml(r.unit)}</td>
        <td>${fmt(r.charged)}</td>
        <td>${r.actualCost!==null?fmt(r.actualCost):'—'}</td>
        <td>${variance!==null?fmt(variance):'—'}</td>
        <td>${escapeHtml([r.vendor,r.notes].filter(Boolean).join(' — '))}</td>
      </tr>`;
    });
    html += `</tbody></table>`;
    html += `<div class="pr-sum-row"><span>Total charged / actual for materials</span><span>${fmt(at.charged)} / ${at.actualCount>0?fmt(materialsActual):'—'}</span></div>`;
  }

  html += `<div class="pr-allowance-heading">Invoices — Client (money invoiced / received)</div>`;
  const clientInvoices = (state.project.payments||[]).slice().sort((a,b)=> (a.date||'').localeCompare(b.date||''));
  if(clientInvoices.length===0){
    html += `<p class="pr-empty-note">No client invoices recorded yet.</p>`;
  } else {
    html += `<table class="bd-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Notes</th></tr></thead><tbody>`;
    clientInvoices.forEach(p=>{
      html += `<tr><td>${p.date?new Date(p.date+'T00:00:00').toLocaleDateString():'—'}</td><td>${fmt(p.amount)}</td><td>${escapeHtml(p.method)}</td><td>${escapeHtml(p.notes)}</td></tr>`;
    });
    html += `</tbody></table>`;
  }

  html += `<div class="pr-allowance-heading">Payments — Vendors &amp; Subs (record only)</div>`;
  const vendorPayments = state.project.invoices||[];
  if(vendorPayments.length===0){
    html += `<p class="pr-empty-note">No vendor/sub payments recorded yet.</p>`;
  } else {
    const byCategory = {};
    vendorPayments.forEach(inv=>{
      const cat = categoryForInvoice(inv);
      if(!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(inv);
    });
    const orderedCats = PAYMENT_CATEGORIES.filter(cat=> byCategory[cat]).concat(Object.keys(byCategory).filter(cat=> !PAYMENT_CATEGORIES.includes(cat)));
    orderedCats.forEach(cat=>{
      const entries = byCategory[cat].slice().sort((a,b)=> (a.date||'').localeCompare(b.date||''));
      const subtotal = entries.reduce((s,i)=> s+(parseFloat(i.amount)||0), 0);
      html += `<table class="bd-table"><thead><tr><th colspan="4" style="color:#8a5f30;">${escapeHtml(cat)} — ${fmt(subtotal)}</th></tr><tr><th>Date</th><th>Vendor</th><th>Their Invoice #</th><th>Amount</th></tr></thead><tbody>`;
      entries.forEach(inv=>{
        html += `<tr><td>${inv.date?new Date(inv.date+'T00:00:00').toLocaleDateString():'—'}</td><td>${escapeHtml(inv.vendor)}${inv.notes?(' — '+escapeHtml(inv.notes)):''}</td><td>${escapeHtml(inv.number)}</td><td>${fmt(inv.amount)}</td></tr>`;
      });
      html += `</tbody></table>`;
    });
    html += `<div class="pr-sum-row grand"><span>Total paid to vendors/subs</span><span>${fmt(paidToVendors)}</span></div>`;
  }

  {
    const dn = state.discoveryNotes || {};
    const dRows = DISCOVERY_QUESTIONS.filter(q=> dn[q.key]).map(q=>{
      const v = discoveryAnswerValue(q); const label = q.type==='choice' ? (q.options[v]||'') : (v||'');
      return `<tr><td>${escapeHtml(q.prompt)}</td><td>${escapeHtml(label)||'—'}</td><td>${escapeHtml(dn[q.key])}</td></tr>`;
    });
    const rRows = [];
    state.projectRooms.forEach(inst=>{
      const wn = inst.wizardNotes || {};
      Object.keys(wn).filter(k=> (wn[k]||'').trim()).forEach(k=>{
        const st = (WIZARDS[inst.baseType]||[]).find(x=>x.key===k);
        rRows.push(`<tr><td>${escapeHtml(inst.label)}</td><td>${escapeHtml(st?st.prompt:k)}</td><td>${escapeHtml(wn[k])}</td></tr>`);
      });
    });
    if(dRows.length || rRows.length){
      html += `<div class="pr-allowance-heading">Questionnaire Notes</div>`;
      if(dRows.length) html += `<table class="bd-table"><thead><tr><th>Client question</th><th>Answer</th><th>Note</th></tr></thead><tbody>${dRows.join('')}</tbody></table>`;
      if(rRows.length) html += `<table class="bd-table"><thead><tr><th>Room</th><th>Question</th><th>Note</th></tr></thead><tbody>${rRows.join('')}</tbody></table>`;
    }
  }
  {
    const cos = changeOrders();
    if(cos.length){
      html += `<div class="pr-allowance-heading">Change Orders</div><table class="bd-table"><thead><tr><th>#</th><th>Date</th><th>Change</th><th>Status</th><th>Price</th><th>Cost</th><th>Profit</th></tr></thead><tbody>`;
      cos.slice().sort((a,b)=>a.number-b.number).forEach(co=>{ const t = coTotals(co); html += `<tr><td>${co.number}</td><td>${co.date?prettyDate(co.date):'—'}</td><td>${escapeHtml(co.title)}</td><td>${co.status}</td><td>${fmt(t.sell)}</td><td>${fmt(t.cost)}</td><td>${fmt(t.sell-t.cost)}</td></tr>`; });
      html += `</tbody></table>`;
    }
  }
  html += `<div class="pr-allowance-heading">Schedule</div>`;
  recomputeSchedule();
  const schedule = schedTasks();
  if(schedule.length===0){
    html += `<p class="pr-empty-note">No schedule items recorded yet.</p>`;
  } else {
    html += `<table class="bd-table"><thead><tr><th>Start</th><th>Finish</th><th>Days</th><th>Task</th><th>Assigned</th><th>Status</th></tr></thead><tbody>`;
    schedule.forEach(s=>{
      html += `<tr><td>${prettyDate(s.start,true)}</td><td>${s.start?prettyDate(taskEnd(s),true):'—'}</td><td>${s.duration}</td><td>${escapeHtml(s.title)}</td><td>${escapeHtml(s.assignee)||'—'}</td><td>${taskStatus(s).label}</td></tr>`;
    });
    html += `</tbody></table>`;
  }
  {
    const cb = costBudgetLines();
    if(cb.all.length){
      html += `<div class="pr-allowance-heading">Sub Cost Budget by Room &amp; Category</div><table class="bd-table"><thead><tr><th>Room / category / item</th><th>Budget</th><th>Paid</th><th>Left</th></tr></thead><tbody>`;
      cb.rooms.forEach(r=>{
        html += `<tr style="font-weight:700;background:#ece7da;"><td>${escapeHtml(r.label)}</td><td>${fmt(r.budget)}</td><td>${fmt(r.paid)}</td><td>${r.left<0?'Over '+fmt(-r.left):fmt(r.left)}</td></tr>`;
        r.cats.forEach(c=>{
          html += `<tr style="font-weight:700;background:#f7f4ec;"><td style="padding-left:12px;">${escapeHtml(c.name)}</td><td>${fmt(c.budget)}</td><td>${fmt(c.paid)}</td><td>${c.left<0?'Over '+fmt(-c.left):fmt(c.left)}</td></tr>`;
          c.lines.forEach(l=>{ html += `<tr><td style="padding-left:26px;">${escapeHtml(l.name)}</td><td>${fmt(l.budget)}</td><td>${fmt(l.paid)}</td><td>${l.left<0?'Over '+fmt(-l.left):fmt(l.left)}</td></tr>`; });
        });
      });
      if(cb.otherPaid[OTHER_MATERIALS]) html += `<tr style="font-weight:700;"><td>${OTHER_MATERIALS} (not in quote)</td><td>—</td><td>${fmt(cb.otherPaid[OTHER_MATERIALS])}</td><td>—</td></tr>`;
      html += `</tbody></table><div class="pr-sum-row grand"><span>Left to pay on line items</span><span>${fmt(cb.budget-cb.paid)}</span></div>`;
    }
  }

  html += `<div class="pr-terms"><p>Internal document — not for client distribution. Figures reflect data entered in the field-quoting tool as of ${today}.</p></div>`;

  return html;
}

/* ---- Client payment & materials breakdown (PDF) ---- */
function buildClientBreakdownBodyHtml(){
  const totals = projectTotals();
  const c = state.client;
  const today = new Date().toLocaleDateString(dateLocale(), {year:'numeric', month:'long', day:'numeric'});
  const paid = paymentsTotal();
  const contract = contractTotal();
  const balance = contract - paid;
  const at = allowanceTotals();

  let html = `
    <div class="pr-header">
      <div class="pr-brand">${wordmarkHtml()}</div>
      <div class="pr-sub">${contactSubHtml()}</div>
      <div class="pr-title">Invoice &amp; Materials Summary</div>
    </div>
    <div class="pr-client-grid">
      <div><span class="pr-label">Customer</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">Date</span>${today}</div>
      <div><span class="pr-label">Address</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">Project #</span>${escapeHtml(c.date)||'—'}</div>
    </div>

    <div class="pr-summary">
      <div class="pr-summary-title">Invoice Summary</div>
      <div class="pr-sum-row"><span>Original Contract</span><span>${fmt(totals.grand)}</span></div>
      ${approvedCOTotal() ? `<div class="pr-sum-row"><span>Approved Change Orders</span><span>${fmt(approvedCOTotal())}</span></div>` : ''}
      <div class="pr-sum-row"><span>Total Contract Amount</span><span>${fmt(contract)}</span></div>
      <div class="pr-sum-row"><span>Paid to Date</span><span>${fmt(paid)}</span></div>
      <div class="pr-sum-row grand"><span>Balance Remaining</span><span>${fmt(balance)}</span></div>
    </div>
  `;

  const payments = (state.project.payments||[]).slice().sort((a,b)=> (a.date||'').localeCompare(b.date||''));
  if(payments.length>0){
    html += `<div class="pr-allowance-heading">Invoice History</div>
      <table class="bd-table"><thead><tr><th>Invoice</th><th>Date</th><th>For</th><th>Amount</th><th>Status</th></tr></thead><tbody>`;
    payments.forEach(p=>{
      html += `<tr><td>${escapeHtml(p.number||'—')}</td><td>${p.date?prettyDate(p.date):'—'}</td><td>${escapeHtml(p.label||p.notes||'Payment')}</td><td>${fmt(p.amount)}</td><td>${p.status==='open'?'Awaiting payment':'Paid'}${p.method?' · '+escapeHtml(p.method):''}</td></tr>`;
    });
    html += `</tbody></table>`;
  }

  html += `<div class="pr-allowance-heading">Materials &amp; Allowances</div>`;
  if(at.rows.length===0){
    html += `<p class="pr-empty-note">No material allowance line items on this job.</p>`;
  } else {
    html += `<table class="bd-table"><thead><tr><th>Item</th><th>Room</th><th>Qty</th><th>Amount Charged</th><th>Actual Cost</th></tr></thead><tbody>`;
    at.rows.forEach(r=>{
      html += `<tr>
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.roomLabel)}</td>
        <td>${r.qty} ${escapeHtml(r.unit)}</td>
        <td>${fmt(r.charged)}</td>
        <td>${r.actualCost!==null?fmt(r.actualCost):'Pending purchase'}</td>
      </tr>`;
    });
    html += `</tbody></table>`;
    html += `<p class="pr-empty-note" style="font-style:normal;">Material allowances are billed at actual cost with no markup. If the actual cost of a selection comes in over its allowance, the difference is added to the final payment; if it comes in under, the difference is credited on the final payment.</p>`;
  }

  html += `<div class="pr-terms"><p>This summary reflects payments and material costs recorded as of ${today}. Please contact your design consultant with any questions.</p></div>`;

  return html;
}

const BREAKDOWN_DOC_STYLES = `
  *{box-sizing:border-box;}
  body{font-family:Georgia,'Times New Roman',serif;color:#22261c;max-width:820px;margin:0 auto;padding:36px 26px 60px;background:#fff;}
  .pr-header{text-align:center;border-bottom:3px solid #a87640;padding-bottom:14px;margin-bottom:24px;}
  .pr-brand{font-size:23px;font-weight:700;letter-spacing:1px;color:#2f3721;font-family:Arial,sans-serif;} .pr-logo{display:block;height:64px;width:auto;margin:0 auto;}
  .pr-sub{font-size:12px;color:#555;margin-top:4px;font-family:Arial,sans-serif;}
  .pr-title{font-size:15px;text-transform:uppercase;letter-spacing:3px;color:#8a5f30;margin-top:10px;font-family:Arial,sans-serif;font-weight:700;}
  .pr-client-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:13px;margin-bottom:24px;font-family:Arial,sans-serif;}
  .pr-label{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:0.5px;color:#999;}
  .pr-allowance-heading{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2f3721;background:#f5f2ea;border:1px solid #e2dccb;border-radius:4px;padding:6px 10px;margin:18px 0 8px;font-family:Arial,sans-serif;}
  .pr-empty-note{font-size:12px;color:#888;font-style:italic;font-family:Arial,sans-serif;padding:10px 0;}
  .pr-summary{margin-top:10px;padding-top:14px;border-top:3px solid #a87640;}
  .pr-summary-title{font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2f3721;margin-bottom:11px;font-family:Arial,sans-serif;}
  .pr-sum-row{display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid #eee;font-family:Arial,sans-serif;}
  .pr-sum-row.grand{font-weight:700;font-size:16px;border-bottom:none;border-top:2px solid #333;padding-top:10px;margin-top:6px;}
  .pr-terms{margin-top:24px;font-size:11px;color:#555;line-height:1.6;font-family:Arial,sans-serif;}
  .bd-table{width:100%;border-collapse:collapse;font-size:11px;font-family:Arial,sans-serif;margin-bottom:8px;}
  .bd-table th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:0.5px;color:#8a5f30;border-bottom:2px solid #a87640;padding:5px 6px;}
  .bd-table td{padding:5px 6px;border-bottom:1px solid #eee;}
  .pr-print-btn{display:block;width:100%;max-width:280px;margin:0 auto 28px;padding:13px;background:#404a2d;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;font-family:Arial,sans-serif;}
  @media print{ .pr-print-btn{display:none !important;} body{padding:0;max-width:100%;} .bd-table{font-size:10px;} }
`;

function buildStandaloneInternalBreakdownHtml(){
  const bodyHtml = buildInternalBreakdownBodyHtml();
  const nameForTitle = state.client.name ? ' — ' + escapeHtml(state.client.name) : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SiteBid Internal Breakdown${nameForTitle}</title>
<style>${BREAKDOWN_DOC_STYLES}</style>
</head>
<body>
<button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>
${bodyHtml}
</body>
</html>`;
}

function buildStandaloneClientBreakdownHtml(){
  const bodyHtml = buildClientBreakdownBodyHtml();
  const nameForTitle = state.client.name ? ' — ' + escapeHtml(state.client.name) : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SiteBid Client Breakdown${nameForTitle}</title>
<style>${BREAKDOWN_DOC_STYLES}</style>
</head>
<body>
<button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>
${bodyHtml}
</body>
</html>`;
}

/* =================================================================
   MASTER RENDER
================================================================= */
function renderAll(){
  if(state.screen==='jobs'){ renderJobsScreen(); }
  else if(state.screen==='discovery'){ renderDiscovery(); }
  else if(state.screen==='landing' || state.screen==='landing-add'){ renderLanding(); }
  else if(state.screen==='wizard'){ renderWizard(); }
  else if(state.screen==='review'){ renderNav(); renderReviewMain(); renderSummary(); }
  else if(state.screen==='project'){ renderProjectScreen(); }
  renderClientPreview();
}

/* =================================================================
   MODE TOGGLE / CLIENT FIELDS / SUMMARY EXPAND / STORAGE
================================================================= */
document.getElementById('btnClientMode').onclick=()=>{ state.mode='client'; document.getElementById('btnClientMode').classList.add('active'); document.getElementById('btnInternalMode').classList.remove('active'); renderAll(); };
document.getElementById('btnInternalMode').onclick=()=>{ state.mode='internal'; document.getElementById('btnInternalMode').classList.add('active'); document.getElementById('btnClientMode').classList.remove('active'); renderAll(); };

['cName','cAddress','cPhone','cEmail','cDate','cConsultant'].forEach(id=>{
  document.getElementById(id).addEventListener('input',(e)=>{
    const map={cName:'name',cAddress:'address',cPhone:'phone',cEmail:'email',cDate:'date',cConsultant:'consultant'};
    state.client[map[id]] = e.target.value; renderClientPreview();
  });
});

let summaryOpen=false;
document.getElementById('summaryToggle').onclick=()=>{
  summaryOpen=!summaryOpen;
  document.getElementById('summaryExpanded').classList.toggle('open', summaryOpen);
  document.getElementById('summaryCaret').textContent = summaryOpen?'▼':'▲';
};
document.getElementById('btnShare').addEventListener('click', async (event)=>{
  event.stopPropagation();
  const name = (state.client.name || '').trim() || t('proj.untitled');
  const payload = buildShare({
    title: t('share.title').replaceAll('{name}', name),
    total: fmt(projectTotals().tax > 0 ? projectTotals().amountDue : projectTotals().grand),
  });
  const nav = navigator;
  const outcome = await deliverShare(payload, {
    share: typeof nav.share === 'function' ? (data) => nav.share(data) : null,
    writeText: nav.clipboard && typeof nav.clipboard.writeText === 'function' ? (text) => nav.clipboard.writeText(text) : null,
  });
  if (outcome.result === 'copied') showToast(t('copied'));
  else if (outcome.result === 'failed') showToast(t('share.copyFail'));
});
function buildProposalBodyHtml(brand){
  const totals = projectTotals();
  const c = state.client;
  const today = new Date().toLocaleDateString(dateLocale(), {year:'numeric', month:'long', day:'numeric'});
  const isAlt = brand==='alternate';

  let html = isAlt ? `
    <div class="pr-header alt-head">
      <div class="alt-info"><b>${COMPANY.brand}</b><span>${COMPANY.legalName}</span><span>${COMPANY.address}</span><span>${COMPANY.phone}</span><span>${COMPANY.email}</span><span>${COMPANY.website}</span><span>${t('company.license')}</span></div>
      ${wordmarkHtml()}
    </div>
    <div class="pr-title alt-title">${t('pdf.proposal')}</div>` : `
    <div class="pr-header">
      <div class="pr-brand">${wordmarkHtml()}</div>
      <div class="pr-sub">${contactSubHtml()}</div>
      <div class="pr-title">${t('pdf.proposal')}</div>
    </div>`;
  html += `
    <div class="pr-client-grid">
      <div><span class="pr-label">${t('pdf.customer')}</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">${t('pdf.date')}</span>${escapeHtml(c.date)||today}</div>
      <div><span class="pr-label">${t('pdf.address')}</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">${t('pdf.consultant')}</span>${escapeHtml(c.consultant)||'—'}</div>
      <div><span class="pr-label">${t('pdf.phone')}</span>${escapeHtml(c.phone)||'—'}</div>
      <div><span class="pr-label">${t('pdf.email')}</span>${escapeHtml(c.email)||'—'}</div>
    </div>
  `;

  let anyRoomHasContent = false;
  const showRooms = !!state.showRoomPrices;
  const roomTotalsForSummary = [];

  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType];
    const roomTot = roomTotalFor(inst);
    if(roomTot.grand<=0) return; // skip rooms with nothing selected
    anyRoomHasContent = true;

    let laborGroupsHtml = '';
    let materialGroupsHtml = '';
    room.groups.forEach(g=>{
      const activeLabor = g.items.filter(it=> !it.material && (inst.qty[inst.instanceId+"::"+it.id]||0) > 0);
      const activeMaterial = g.items.filter(it=> it.material && (inst.qty[inst.instanceId+"::"+it.id]||0) > 0);
      customsInGroup(inst, g.name).forEach(x=>{
        if((inst.qty[x.k]||0)<=0) return;
        (x.c.material ? activeMaterial : activeLabor).push({ id:'custom::'+x.ci, name:x.c.name, unit:x.c.unit||'unit(s)', material:!!x.c.material, _custom:x.c });
      });
      if(activeLabor.length>0){
        let itemsHtml = activeLabor.map(it=>{
          const k = inst.instanceId+"::"+it.id;
          const qty = inst.qty[k]||0;
          const note = (inst.itemNotes && inst.itemNotes[k]) || '';
          const noteHtml = note ? `<div class="pr-item-note">${escapeHtml(note)}</div>` : '';
          return `<tr><td>${escapeHtml(showName(it.name))}${noteHtml}</td><td class="num">${escapeHtml(qtyUnit(qty,it.unit))}</td><td class="num"></td></tr>`;
        }).join('');
        laborGroupsHtml += `<tr class="grp"><td colspan="3">${escapeHtml(showName(g.name))}</td></tr>${itemsHtml}`;
      }
      if(activeMaterial.length>0){
        let itemsHtml = activeMaterial.map(it=>{
          const k = inst.instanceId+"::"+it.id;
          const qty = inst.qty[k]||0;
          const price = it._custom ? customPrice(it._custom) : getEffectivePrice(inst, it, k, qty);
          const lineTotal = price*qty;
          const note = (inst.itemNotes && inst.itemNotes[k]) || '';
          const noteHtml = note ? `<div class="pr-item-note">${escapeHtml(note)}</div>` : '';
          return `<tr><td>${escapeHtml(showName(it.name))}${noteHtml}</td><td class="num">${escapeHtml(qtyUnit(qty,it.unit))}</td><td class="num">${fmt(lineTotal)}</td></tr>`;
        }).join('');
        materialGroupsHtml += `<tr class="grp"><td colspan="3">${escapeHtml(showName(g.name))}</td></tr>${itemsHtml}`;
      }
    });
    const isCx = !!CATALOG[inst.baseType].customOnly;
    const activeCustom = isCx ? (inst.custom||[]).filter((c2,ci)=> (inst.qty[inst.instanceId+"::custom::"+ci]||0) > 0) : [];
    const cLabor = activeCustom.filter(c2=> !c2.material), cMat = activeCustom.filter(c2=> c2.material);
    if(cLabor.length>0){
      let customHtml = cLabor.map((c2)=>{
        const ci = inst.custom.indexOf(c2), k = inst.instanceId+"::custom::"+ci;
        const qty = inst.qty[k]||0;
        const note = (inst.itemNotes && inst.itemNotes[k]) || '';
        return `<tr><td>${escapeHtml(c2.name)}${note?`<div class="pr-item-note">${escapeHtml(note)}</div>`:''}</td><td class="num">${escapeHtml(qtyUnit(qty,c2.unit))}</td><td class="num"></td></tr>`;
      }).join('');
      laborGroupsHtml += `<tr class="grp"><td colspan="3">${isCx?'Scope of Work':'Additional Items'}</td></tr>${customHtml}`;
    }
    if(cMat.length>0){
      let customHtml = cMat.map((c2)=>{
        const ci = inst.custom.indexOf(c2), k = inst.instanceId+"::custom::"+ci;
        const qty = inst.qty[k]||0;
        const note = (inst.itemNotes && inst.itemNotes[k]) || '';
        return `<tr><td>${escapeHtml(c2.name)}${note?`<div class="pr-item-note">${escapeHtml(note)}</div>`:''}</td><td class="num">${escapeHtml(qtyUnit(qty,c2.unit))}</td><td class="num">${fmt(customPrice(c2)*qty)}</td></tr>`;
      }).join('');
      materialGroupsHtml += `${isCx?'':`<tr class="grp"><td colspan="3">Additional allowances</td></tr>`}${customHtml}`;
    }

    const caption = showRooms ? `${escapeHtml(showRoom(inst.label))} — ${fmt(roomTot.grand)}` : escapeHtml(showRoom(inst.label));
    const allowanceRows = materialGroupsHtml ? `<tr class="grp"><td colspan="3">${t('materialAllowances')}</td></tr>${materialGroupsHtml}` : '';
    html += `<table class="room-table"><caption>${caption}</caption><thead><tr><th>${t('pdf.scopeCol')}</th><th class="num">${t('pdf.qty')}</th><th class="num">${t('pdf.allowance')}</th></tr></thead><tbody>${laborGroupsHtml || '<tr><td colspan="3">'+t('noScope')+'</td></tr>'}${allowanceRows}</tbody></table>`;
    roomTotalsForSummary.push([inst.label, roomTot.grand]);
  });

  if(!anyRoomHasContent){
    html += `<p class="pr-empty-note">No line items have been selected yet.</p>`;
  }

  html += `<div class="pr-summary">
    <div class="pr-summary-title">${t('pdf.totalInvestment')}</div>`;
  if(showRooms && roomTotalsForSummary.length) html += roomTotalsForSummary.map(([lbl,amt])=> `<div class="pr-sum-row pr-sum-room"><span>${escapeHtml(showRoom(lbl))}</span><span>${fmt(amt)}</span></div>`).join('');
  html += `<div class="pr-sum-row${showRooms?' pr-sum-sub':''}"><span>${t('subtotal')}</span><span>${fmt(totals.subtotal)}</span></div>`;
  if(totals.discountAmount > 0){
    html += `<div class="pr-sum-row"><span>${t('pdf.discount')}</span><span>-${fmt(totals.discountAmount)}</span></div>`;
  }
  html += `<div class="pr-sum-row grand"><span>${t('pdf.grand')}</span><span>${fmt(totals.grand)}</span></div>`;
  if(totals.tax > 0){
    html += `<div class="pr-sum-row"><span>${t('tax.line')}</span><span>${fmt(totals.tax)}</span></div>`;
    html += `<div class="pr-sum-row grand"><span>${t('tax.due')}</span><span>${fmt(totals.amountDue)}</span></div>`;
  }

  html += `<div class="pr-draw-title">${t('pdf.draws')}</div>
    ${drawRowsHtml('pr-sum-row', totals.grand)}
  </div>`;

  html += `<div class="pr-terms">
    <div class="pr-terms-title">${t('pdf.termsTitle')}</div>
    <p>${t('pdf.terms1')}</p>
    <p style="margin-top:8px;">${t('pdf.terms2')}</p>
  </div>`;

  html += `<div class="pr-terms-title">${t('pdf.acceptance')}</div>
    <p class="pr-terms">${t('pdf.acceptBody')}</p>
    ${proposalPhotos()}
    <div class="pr-signatures">
    <div class="pr-sig-block">
      ${state.signatures && state.signatures.proposal && state.signatures.proposal.image ? `<img alt="" src="${state.signatures.proposal.image}" style="height:64px">` : '<div class="pr-sig-line"></div>'}
      <div class="pr-sig-label">${t('pdf.clientSig')}</div>
      <div class="pr-sig-date">${state.signatures && state.signatures.proposal ? escapeHtml(state.signatures.proposal.name)+' · '+escapeHtml(state.signatures.proposal.at) : t('pdf.dateLine')}</div>
    </div>
    <div class="pr-sig-block">
      <div class="pr-sig-line"></div>
      <div class="pr-sig-label">${COMPANY.legalName}</div>
      <div class="pr-sig-date">${t('pdf.dateLine')}</div>
    </div>
  </div>`;

  return html;
}

function buildStandaloneProposalHtml(brand){
  if(brand==='alternate') return alternateRecolor(buildStandaloneProposalHtml('alternate-shell'));
  const bodyHtml = buildProposalBodyHtml(brand==='alternate-shell' ? 'alternate' : 'standard');
  const nameForTitle = state.client.name ? ' — ' + escapeHtml(state.client.name) : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${brand==='alternate-shell' ? 'SiteBid' : 'SiteBid'} Project Proposal${nameForTitle}</title>
<style>
  *{box-sizing:border-box;}
  body{font-family:Georgia,'Times New Roman',serif;color:#22261c;max-width:820px;margin:0 auto;padding:36px 26px 60px;background:#fff;}
  .pr-header{text-align:center;border-bottom:3px solid #a87640;padding-bottom:14px;margin-bottom:24px;}
  .pr-brand{font-size:23px;font-weight:700;letter-spacing:1px;color:#2f3721;font-family:Arial,sans-serif;} .pr-logo{display:block;height:64px;width:auto;margin:0 auto;}
  .pr-sub{font-size:12px;color:#555;margin-top:4px;font-family:Arial,sans-serif;}
  .pr-title{font-size:15px;text-transform:uppercase;letter-spacing:3px;color:#8a5f30;margin-top:10px;font-family:Arial,sans-serif;font-weight:700;}
  .pr-client-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:13px;margin-bottom:24px;font-family:Arial,sans-serif;}
  .pr-label{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:0.5px;color:#999;}
  .pr-room{margin-bottom:22px;}
  .pr-room-title{font-size:16px;font-weight:700;color:#2f3721;border-bottom:2px solid #a87640;padding-bottom:5px;margin-bottom:11px;font-family:Arial,sans-serif;display:flex;justify-content:space-between;gap:12px;align-items:baseline;}
  .pr-room-price{font-size:15px;white-space:nowrap;}
  .pr-sum-room span:first-child{padding-left:2px;}
  .pr-sum-sub{border-top:1px solid #d9d3c3;margin-top:4px;padding-top:6px;}
  .pr-group{margin-bottom:11px;}
  .pr-group-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#8a5f30;margin-bottom:5px;font-family:Arial,sans-serif;}
  .pr-item{display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px dotted #ddd;font-family:Arial,sans-serif;}
  .pr-item-qty{color:#555;font-weight:600;white-space:nowrap;margin-left:16px;}
  .pr-item-qty-inline{color:#888;font-weight:400;font-size:11.5px;}
  .pr-item-note{font-size:11px;color:#8a5f30;font-style:italic;margin-top:2px;}
  .pr-item-amount{color:#2f3721;font-weight:700;white-space:nowrap;margin-left:16px;}
  .pr-allowance-heading{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2f3721;background:#f5f2ea;border:1px solid #e2dccb;border-radius:4px;padding:6px 10px;margin:14px 0 8px;font-family:Arial,sans-serif;}
  .pr-empty-note{font-size:12px;color:#888;font-style:italic;font-family:Arial,sans-serif;padding:10px 0;}
  .pr-summary{margin-top:26px;padding-top:18px;border-top:3px solid #a87640;}
  .pr-summary-title{font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2f3721;margin-bottom:11px;font-family:Arial,sans-serif;}
  .pr-sum-row{display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid #eee;font-family:Arial,sans-serif;}
  .pr-sum-row.grand{font-weight:700;font-size:16px;border-bottom:none;border-top:2px solid #333;padding-top:10px;margin-top:6px;}
  .pr-draw-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#8a5f30;margin:18px 0 7px;font-family:Arial,sans-serif;}
  .pr-terms{margin-top:24px;font-size:11px;color:#555;line-height:1.6;font-family:Arial,sans-serif;}
  .pr-terms-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2f3721;margin-bottom:7px;font-family:Arial,sans-serif;}
  .pr-signatures{display:flex;gap:44px;margin-top:38px;}
  .pr-sig-block{flex:1;}
  .pr-sig-line{border-bottom:1px solid #333;height:36px;}
  .pr-sig-label{font-size:12px;font-weight:700;margin-top:6px;font-family:Arial,sans-serif;}
  .pr-sig-date{font-size:11px;color:#555;margin-top:4px;font-family:Arial,sans-serif;}
  .pr-print-btn{display:block;width:100%;max-width:280px;margin:0 auto 28px;padding:13px;background:#404a2d;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;font-family:Arial,sans-serif;}
  @media print{ .pr-print-btn{display:none !important;} body{padding:0;max-width:100%;} }
</style>
</head>
<body>
<button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>
${bodyHtml}
</body>
</html>`;
}

function qtyUnit(qty, unit){
  const u = String(unit||'unit(s)').trim();
  if(/^1 time fee$/i.test(u)) return Number(qty)===1 ? t('units.oneTime') : qty+' × '+t('units.oneTimeFee');
  return qty+' '+showName(u);
}
/* Alternate layout palette. Print theme colors are applied afterwards. */
function alternateRecolor(html){
  const map = [['#22261c','#1c1c1c'],['#2f3721','#1c1c1c'],['#8a5f30','#2e8b3d'],['#a87640','#8a8c8b'],['#f5f2ea','#f1f2f1'],['#e2dccb','#d4d6d5'],['#404a2d','#1c1c1c']];
  map.forEach(([a,b])=>{ html = html.split(a).join(b); });
  return html.replace('</style>', `
  .alt-head{display:flex;justify-content:space-between;align-items:center;gap:24px;text-align:left;border-bottom:3px solid #8a8c8b;padding-bottom:16px;margin-bottom:10px;}
  .alt-info{display:flex;flex-direction:column;font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:#1c1c1c;}
  .alt-info b{font-size:16px;margin-bottom:2px;}
  .alt-logo{width:210px;height:auto;display:block;border-radius:2px;}
  .alt-title{text-align:center;color:#2e8b3d !important;margin:6px 0 22px !important;}
  .pr-room-title{border-bottom-color:#5fb760 !important;}
  .doc-bar .print{background:#1c1c1c !important;border-color:#1c1c1c !important;}
  .doc-bar .back{color:#1c1c1c !important;border-color:#1c1c1c !important;}
  @media (max-width:560px){ .alt-head{flex-direction:column-reverse;align-items:flex-start;} }
</style>`);
}
function escapeHtml(str){
  if(!str) return '';
  return String(str).replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

/* Every document gets a sticky toolbar: Back to the app + Print. Hidden on paper. */
function docToolbar(){ return `<style>
  .doc-bar{position:sticky;top:0;z-index:50;display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;padding:10px 12px;margin:-36px -26px 24px;background:rgba(255,255,255,.96);border-bottom:1px solid #e2dccb;font-family:Arial,sans-serif;}
  .doc-bar button{border-radius:8px;padding:11px 18px;font-size:14px;font-weight:700;cursor:pointer;font-family:Arial,sans-serif;}
  .doc-bar .back{background:#fff;color:#404a2d;border:1.5px solid #404a2d;}
  .doc-bar .print{background:#404a2d;color:#fff;border:1.5px solid #404a2d;}
  .doc-bar-hint{width:100%;text-align:center;font-size:12px;color:#8a5f30;display:none;}
  @media print{ .doc-bar{display:none !important;} }
</style>
<div class="doc-bar"><button class="back" type="button" onclick="docGoBack()">&#8592; ${t('pdf.back')}</button><button class="print" type="button" onclick="window.print()">${t('pdf.print')}</button><div class="doc-bar-hint" id="docBarHint">${t('pdf.closeHint')}</div></div>
<script>
function docGoBack(){
  try{ if(window.opener && !window.opener.closed){ window.opener.focus(); } }catch(e){}
  try{ window.close(); }catch(e){}
  setTimeout(function(){
    if(window.closed) return;
    if(history.length > 1){ history.back(); return; }
    var h = document.getElementById('docBarHint'); if(h) h.style.display = 'block';
  }, 300);
}
<\/script>`;
}
function addDocToolbar(html){
  const btnRe = /<button class="pr-print-btn" onclick="window\.print\(\)">[^<]*<\/button>/;
  const bar = docToolbar();
  if(btnRe.test(html)) return html.replace(btnRe, bar);
  return html.replace(/<body([^>]*)>/i, '<body$1>'+bar);
}

/* Alternate layout: same company details, side-by-side header, then the shared print theme. */
function alternateFormatHtml(html){
  if(html.includes('alt-head')) return alternateRecolor(html);
  const altHead = `<div class="alt-head"><div class="alt-info"><b>${COMPANY.brand}</b><span>${COMPANY.legalName}</span><span>${COMPANY.address}</span><span>${COMPANY.phone}</span><span>${COMPANY.email}</span><span>${COMPANY.website}</span><span>${t('company.license')}</span></div>${wordmarkHtml()}</div>`;
  html = html.replace(/<div class="pr-brand">[\s\S]*?<\/div>\s*<div class="pr-sub">[\s\S]*?<\/div>\s*<div class="pr-title">/,
    altHead + '<div class="pr-title alt-title">');
  return alternateRecolor(html);
}
function openOrDownloadDocument(fullHtml, filenameBase){
  if(docBrand()==='alternate'){ fullHtml = alternateFormatHtml(fullHtml); filenameBase = String(filenameBase||'').replace(/^SiteBid-/, 'SiteBid-Alt-'); }
  fullHtml = injectPdfTheme(addDocToolbar(fullHtml));
  let openedInNewTab = false;
  try{
    const win = window.open('', '_blank');
    if(win && win.document){
      win.document.open();
      win.document.write(fullHtml);
      win.document.close();
      openedInNewTab = true;
    }
  }catch(err){ openedInNewTab = false; }

  if(!openedInNewTab){
    try{
      const blob = new Blob([fullHtml], {type:'text/html'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (state.client.name||filenameBase).trim().replace(/[^a-z0-9]+/gi,'-') || filenameBase;
      a.download = safeName + '.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(()=>URL.revokeObjectURL(url), 4000);
      alert('Your browser blocked the pop-up preview, so it downloaded as a file instead. Open it from your Downloads, then use Print / Save as PDF from there.');
    }catch(err2){
      console.error(err2);
      alert('Could not open or download the document. Please try again.');
    }
  }
}

document.getElementById('btnPrintAlt').onclick=()=>{
  let fullHtml;
  try{ fullHtml = withDocLang(selectedDocLang(document, 'proposal-alt'), () => buildStandaloneProposalHtml('alternate')); }
  catch(err){ console.error(err); alert(t('pdf.proposalAltFail')); return; }
  openOrDownloadDocument(fullHtml, 'SiteBid-Alt-Proposal');
};
document.getElementById('showRoomPrices').addEventListener('change', (e)=>{ state.showRoomPrices = e.target.checked; renderSummary(); showToast(e.target.checked ? 'Room prices will show on the proposal' : 'Proposal shows only the total'); });
document.getElementById('btnPrint').onclick=()=>{
  let fullHtml;
  try{
    fullHtml = withDocLang(selectedDocLang(document, 'proposal'), () => docBrand()==='alternate' ? buildStandaloneProposalHtml('alternate') : buildStandaloneProposalHtml());
  }catch(err){
    console.error(err);
    alert('Could not build the proposal. Please check that at least one room has quantities entered.');
    return;
  }
  openOrDownloadDocument(fullHtml, 'SiteBid-Proposal');
};

function buildScopeOfWorkBodyHtml(){
  const c = state.client;
  const today = new Date().toLocaleDateString(dateLocale(), {year:'numeric', month:'long', day:'numeric'});

  let html = `
    <div class="pr-header">
      <div class="pr-brand">${wordmarkHtml()}</div>
      <div class="pr-sub">${contactSubHtml()}</div>
      <div class="pr-title">${t('pdf.scope')}</div>
    </div>
    <div class="pr-client-grid">
      <div><span class="pr-label">Customer</span>${escapeHtml(c.name)||'—'}</div>
      <div><span class="pr-label">Date</span>${escapeHtml(c.date)||today}</div>
      <div><span class="pr-label">Address</span>${escapeHtml(c.address)||'—'}</div>
      <div><span class="pr-label">Design Consultant</span>${escapeHtml(c.consultant)||'—'}</div>
      <div><span class="pr-label">Phone</span>${escapeHtml(c.phone)||'—'}</div>
      <div><span class="pr-label">E-mail</span>${escapeHtml(c.email)||'—'}</div>
    </div>
  `;

  const siteNoteKeys = ['timeline','living-during','property-type','hoa','pets-kids','access-notes'];
  const siteNotes = DISCOVERY_QUESTIONS.filter(q=> siteNoteKeys.includes(q.key) && state.discoveryAnswers[q.key]!==undefined && state.discoveryAnswers[q.key]!=='');
  if(siteNotes.length>0){
    const rows = siteNotes.map(q=>{
      const v = state.discoveryAnswers[q.key];
      const label = q.type==='choice' ? q.options[v] : v;
      return `<div class="pr-sum-row"><span>${escapeHtml(q.prompt)}</span><span>${escapeHtml(label)}</span></div>`;
    }).join('');
    html += `<div class="pr-allowance-heading">Site Notes</div>${rows}`;
  }

  let anyContent = false;
  state.projectRooms.forEach(inst=>{
    const room = CATALOG[inst.baseType];
    const roomTot = roomTotalFor(inst);
    if(roomTot.grand<=0) return;
    anyContent = true;

    let groupsHtml = '';
    room.groups.forEach(g=>{
      const activeItems = g.items.filter(it=> (inst.qty[inst.instanceId+"::"+it.id]||0) > 0);
      customsInGroup(inst, g.name).forEach(x=>{ if((inst.qty[x.k]||0)>0) activeItems.push({ id:'custom::'+x.ci, name:x.c.name, unit:x.c.unit||'unit(s)', material:x.c.material && !/allowance/i.test(x.c.name) }); });
      if(activeItems.length===0) return;
      let itemsHtml = activeItems.map(it=>{
        const k = inst.instanceId+"::"+it.id;
        const qty = inst.qty[k]||0;
        const note = (inst.itemNotes && inst.itemNotes[k]) || '';
        const noteHtml = note ? `<div class="pr-item-note">${escapeHtml(note)}</div>` : '';
        return `<tr><td>${escapeHtml(showName(it.name))}${it.material?' <em>('+t('allowanceTag')+')</em>':''}${noteHtml}</td><td class="num">${escapeHtml(qtyUnit(qty,it.unit))}</td></tr>`;
      }).join('');
      groupsHtml += `<tr class="grp"><td colspan="2">${escapeHtml(showName(g.name))}</td></tr>${itemsHtml}`;
    });
    const activeCustom = room.customOnly ? (inst.custom||[]).filter((c2,ci)=> (inst.qty[inst.instanceId+"::custom::"+ci]||0) > 0) : [];
    if(activeCustom.length>0){
      let customHtml = activeCustom.map((c2)=>{
        const ci = inst.custom.indexOf(c2);
        const k = inst.instanceId+"::custom::"+ci;
        const qty = inst.qty[k]||0;
        const note = (inst.itemNotes && inst.itemNotes[k]) || '';
        const noteHtml = note ? `<div class="pr-item-note">${escapeHtml(note)}</div>` : '';
        return `<tr><td>${escapeHtml(c2.name)}${c2.material && !/allowance/i.test(c2.name)?' <em>(allowance)</em>':''}${noteHtml}</td><td class="num">${escapeHtml(qtyUnit(qty,c2.unit))}</td></tr>`;
      }).join('');
      groupsHtml += `<tr class="grp"><td colspan="2">${CATALOG[inst.baseType].customOnly?'Scope of Work':'Additional Items'}</td></tr>${customHtml}`;
    }

    html += `<table class="room-table"><caption>${escapeHtml(showRoom(inst.label))}</caption><thead><tr><th>${t('pdf.scopeCol')}</th><th class="num">${t('pdf.qty')}</th></tr></thead><tbody>${groupsHtml || '<tr><td colspan="2">'+t('noScope')+'</td></tr>'}</tbody></table>`;
  });

  if(!anyContent){
    html += `<p class="pr-empty-note">No line items have been selected yet.</p>`;
  }

  html += `<div class="pr-terms">
    <p>This document describes project scope and quantities only. Refer to the signed proposal for total investment and payment schedule.</p>
  </div>`;

  return html;
}

function buildStandaloneScopeOfWorkHtml(){
  const bodyHtml = buildScopeOfWorkBodyHtml();
  const nameForTitle = state.client.name ? ' — ' + escapeHtml(state.client.name) : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SiteBid Scope of Work${nameForTitle}</title>
<style>
  *{box-sizing:border-box;}
  body{font-family:Georgia,'Times New Roman',serif;color:#22261c;max-width:820px;margin:0 auto;padding:36px 26px 60px;background:#fff;}
  .pr-header{text-align:center;border-bottom:3px solid #a87640;padding-bottom:14px;margin-bottom:24px;}
  .pr-brand{font-size:23px;font-weight:700;letter-spacing:1px;color:#2f3721;font-family:Arial,sans-serif;} .pr-logo{display:block;height:64px;width:auto;margin:0 auto;}
  .pr-sub{font-size:12px;color:#555;margin-top:4px;font-family:Arial,sans-serif;}
  .pr-title{font-size:15px;text-transform:uppercase;letter-spacing:3px;color:#8a5f30;margin-top:10px;font-family:Arial,sans-serif;font-weight:700;}
  .pr-client-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:13px;margin-bottom:24px;font-family:Arial,sans-serif;}
  .pr-label{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:0.5px;color:#999;}
  .pr-room{margin-bottom:22px;}
  .pr-room-title{font-size:16px;font-weight:700;color:#2f3721;border-bottom:2px solid #a87640;padding-bottom:5px;margin-bottom:11px;font-family:Arial,sans-serif;display:flex;justify-content:space-between;gap:12px;align-items:baseline;}
  .pr-room-price{font-size:15px;white-space:nowrap;}
  .pr-sum-room span:first-child{padding-left:2px;}
  .pr-sum-sub{border-top:1px solid #d9d3c3;margin-top:4px;padding-top:6px;}
  .pr-group{margin-bottom:11px;}
  .pr-group-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#8a5f30;margin-bottom:5px;font-family:Arial,sans-serif;}
  .pr-item{display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px dotted #ddd;font-family:Arial,sans-serif;}
  .pr-item-qty{color:#555;font-weight:600;white-space:nowrap;margin-left:16px;}
  .pr-item-note{font-size:11px;color:#8a5f30;font-style:italic;margin-top:2px;}
  .pr-empty-note{font-size:12px;color:#888;font-style:italic;font-family:Arial,sans-serif;padding:10px 0;}
  .pr-terms{margin-top:24px;font-size:11px;color:#555;line-height:1.6;font-family:Arial,sans-serif;}
  .pr-print-btn{display:block;width:100%;max-width:280px;margin:0 auto 28px;padding:13px;background:#404a2d;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;font-family:Arial,sans-serif;}
  @media print{ .pr-print-btn{display:none !important;} body{padding:0;max-width:100%;} }
</style>
</head>
<body>
<button class="pr-print-btn" onclick="window.print()">${t('pdf.print')}</button>
${bodyHtml}
</body>
</html>`;
}

document.getElementById('btnPrintInternalQuote').onclick=()=>{
  let html;
  try{ html = withDocLang(selectedDocLang(document, 'internal-quote'), () => buildInternalQuoteBreakdownHtml()); }
  catch(err){ console.error(err); alert('Could not build the internal breakdown. '+err.message); return; }
  openOrDownloadDocument(html, 'SiteBid-Internal-Quote');
};
document.getElementById('btnQbEstimate').onclick=()=> withDocLang(selectedDocLang(document, 'qb'), () => openQbEstimateSheet());
document.getElementById('btnPrintSOW').onclick=()=>{
  let fullHtml;
  try{
    fullHtml = withDocLang(selectedDocLang(document, 'scope'), () => buildStandaloneScopeOfWorkHtml());
  }catch(err){
    console.error(err);
    alert('Could not build the scope of work. Please check that at least one room has quantities entered.');
    return;
  }
  openOrDownloadDocument(fullHtml, 'SiteBid-Scope-of-Work');
};

// Jobs live in localStorage under the same keys the previous tool used.
async function safeGet(key){ return storageSafeGet(key); }
async function getJobIndex(){
  const listRes = await safeGet('quote-index');
  let list = [];
  if(listRes){ try{ list = JSON.parse(listRes.value) || []; }catch(e){ list = []; } }
  if(!Array.isArray(list)) list = [];
  if(list.length===0){
    const recovered = [];
    for(let i=0;i<localStorage.length;i++){
      const key = localStorage.key(i);
      if(!key || !key.startsWith('quote_')) continue;
      try{
        const blob = JSON.parse(decodeStored(localStorage.getItem(key)));
        recovered.push({ id:key, name:(blob.client&&blob.client.name)||'Untitled', address:(blob.client&&blob.client.address)||'', total:0, status:migrateStatus(blob.jobStatus), savedAt:new Date().toISOString() });
      }catch(e){}
    }
    if(recovered.length){ list = recovered; await setJobIndex(list); }
  }
  let changed = false;
  list = list.map(q=>{
    const migrated = migrateStatus(q.status);
    if(migrated !== q.status){ changed = true; return Object.assign({}, q, {status: migrated}); }
    return q;
  });
  if(changed){ await setJobIndex(list); }
  return list;
}
async function setJobIndex(list){ await storageSet('quote-index', JSON.stringify(list)); }

let savedSignature = null;
function contentSignature(){
  return JSON.stringify([state.client, state.discount, state.commissionPct, hasTargetProfit()?[state.profitPct,state.priceFactor]:null, state.projectRooms, state.jobStatus, state.project, state.discoveryAnswers, state.discoveryNotes||{}, state.drawSchedule||null, !!state.showRoomPrices, docBrand()]);
}
function markSaved(){ savedSignature = contentSignature(); }
function hasUnsavedChanges(){
  const hasContent = !!(state.client.name||state.client.address) || state.projectRooms.length>0;
  return hasContent && savedSignature!==null && contentSignature()!==savedSignature;
}
window.addEventListener('beforeunload', (e)=>{ if(hasUnsavedChanges()){ e.preventDefault(); e.returnValue=''; } });
function showToast(msg){
  let t = document.getElementById('toast');
  if(!t){ t = document.createElement('div'); t.id='toast'; t.setAttribute('role','status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(showToast._h); showToast._h = setTimeout(()=> t.classList.remove('show'), 2200);
}

let projectAutosaveTimer = null;
function scheduleProjectAutosave(){
  clearTimeout(projectAutosaveTimer);
  if(!state.jobId || !hasUnsavedChanges()) return;
  projectAutosaveTimer = setTimeout(()=>{ if(state.screen==='project' && hasUnsavedChanges()) saveQuote(true); }, 1500);
}
async function saveQuote(quiet){
  try{
    lockQuotedPrices();
    const name = state.client.name.trim() || ('Untitled '+new Date().toLocaleDateString());
    const id = state.jobId || ('quote_'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'_'+Date.now());
    state.jobId = id;
    await storageSet(id, JSON.stringify(state));
    const totals = projectTotals();
    let list = await getJobIndex();
    list = list.filter(q=>q.id!==id);
    list.push({ id, name, address: state.client.address||"", total: contractTotal(), status: state.jobStatus, savedAt: new Date().toISOString() });
    await setJobIndex(list);
    markSaved();
    showToast(quiet===true ? 'Saved' : 'Saved: '+name);
  }catch(err){ console.error(err); alert('Could not save:\n\n'+err.message); }
}

async function openJob(id){
  const res = await safeGet(id);
  if(!res){ alert('Could not find that job.'); return; }
  let parsedJob;
  try{ parsedJob = JSON.parse(res.value); }
  catch(err){ alert('That saved job could not be read. It may be damaged. Open a different job, or start a new one.'); return; }
  state = parsedJob;
  state.brand = migrateBrand(state.brand);
  if(!state.jobId) state.jobId = id;
  if(!state.discoveryAnswers) state.discoveryAnswers = {};
  if(!state.discoveryStep) state.discoveryStep = 0;
  if(!state.projectTab) state.projectTab = 'schedule';
  state.jobStatus = migrateStatus(state.jobStatus);
  if(state.commissionPct===undefined) state.commissionPct = 10; // saved before commission was adjustable
  ensureProjectData();
  hydrateClientFields();
  if(!state.screen || state.screen==='landing' || state.screen==='wizard' || state.screen==='discovery'){ state.screen='review'; }
  markSaved();
  renderAll();
}

async function duplicateJob(id){
  const res = await safeGet(id);
  if(!res) return;
  const copy = JSON.parse(res.value);
  copy.jobId = null;
  copy.jobStatus = 'Draft';
  copy.project = emptyProjectData();
  copy.client = Object.assign({}, copy.client, { name: (copy.client.name||'Untitled')+' (Copy)' });
  state = copy;
  await saveQuote();
  await renderJobsScreen();
}

async function deleteJob(id){
  if(!confirm('Delete this job? This cannot be undone.')) return;
  try{ await storageDelete(id); }catch(e){ /* best effort */ }
  let list = await getJobIndex();
  list = list.filter(q=>q.id!==id);
  await setJobIndex(list);
  await renderJobsScreen();
}

async function setJobStatusInIndex(id, status){
  let list = await getJobIndex();
  const entry = list.find(q=>q.id===id);
  if(entry){ entry.status = status; await setJobIndex(list); }
  // Keep the full saved job blob in sync so re-opening it (or the header dropdown) agrees with the list.
  try{
    const res = await safeGet(id);
    if(res){
      const full = JSON.parse(res.value);
      full.jobStatus = status;
      await storageSet(id, JSON.stringify(full));
    }
  }catch(e){ /* best effort */ }
}

async function openProject(id){
  await openJob(id);
  ensureProjectData();
  state.screen = 'project';
  renderAll();
}

function jobsNewHandler(){
  if(hasUnsavedChanges() && !confirm('You have unsaved changes. Start a new job anyway?')) return;
  state = { client:{name:"",address:"",phone:"",email:"",date:"",consultant:""}, mode:'client', screen:'discovery', jobId:null, jobStatus:'Draft', discount:{type:'percent',value:0}, commissionPct:10, discoveryAnswers:{}, discoveryStep:0, landingSelection:{}, projectRooms:[], activeInstanceId:null, wiz:{queue:[],queueIndex:0,stepIndex:0,answers:{}}, project: emptyProjectData(), projectTab:'schedule' };
  hydrateClientFields();
  markSaved();
  renderAll();
}

function renderJobCard(job){
  const status = migrateStatus(job.status);
  const showProject = PROJECT_UNLOCKED_STATUSES.includes(status);
  const card = document.createElement('div');
  card.className = 'job-card';
  card.innerHTML = `
    <div class="job-card-top">
      <div>
        <div class="jname">${escapeHtml(job.name)}</div>
        <div class="jaddr">${escapeHtml(job.address||'')}</div>
        <div class="jmeta">${t('saved')} ${new Date(job.savedAt).toLocaleDateString(dateLocale())}</div>
        <span class="status-pill status-${statusSlug(status)}">${t('status.'+status)}</span>
      </div>
      <div class="jtotal">${fmt(job.total||0)}</div>
    </div>
    <select class="status-select" style="margin-top:8px;background:var(--navy-deep);border:1px solid var(--navy-line);color:var(--ink);border-radius:6px;padding:5px 6px;font-size:11px;">
      ${JOB_STATUSES.map(s=> `<option value="${s}">${t('status.'+s)}</option>`).join('')}
    </select>
    <div class="job-card-actions">
      <button class="open">${t('open')}</button>
      ${showProject ? `<button class="project">${t('project')}</button>` : ''}
      <button class="dup">${t('duplicate')}</button>
      <button class="danger del">${t('delete')}</button>
    </div>
  `;
  card.querySelector('.status-select').value = status;
  card.querySelector('.status-select').addEventListener('change', (e)=>{
    setJobStatusInIndex(job.id, e.target.value).then(renderJobsScreen);
  });
  card.querySelector('.open').onclick = ()=> openJob(job.id);
  if(showProject) card.querySelector('.project').onclick = ()=> openProject(job.id);
  card.querySelector('.dup').onclick = ()=> duplicateJob(job.id);
  card.querySelector('.del').onclick = ()=> deleteJob(job.id);
  return card;
}

async function renderJobsScreen(){
  state.screen = 'jobs';
  document.getElementById('catNav').style.display='none';
  document.getElementById('summaryBar').style.display='none';
  const main = document.getElementById('mainArea');
  main.innerHTML = '<p style="color:var(--ink-dim);font-size:13px;">Loading jobs…</p>';

  const list = (await getJobIndex()).sort((a,b)=> new Date(b.savedAt)-new Date(a.savedAt));
  const preview = document.getElementById('namePreview');
  if (preview && !(state.client.name||'').trim()) preview.textContent = t('newQuote');
  main.innerHTML = "";

  const head = document.createElement('div');
  head.className = 'jobs-head';
  head.innerHTML = `<h1>${t('yourJobs')}</h1><div class="jobs-head-actions"><button class="job-qb-btn" id="jobsQbBtn">QuickBooks</button><button class="job-new-btn" id="jobsNewBtn">${t('newJob')}</button></div>`;
  main.appendChild(head);
  document.getElementById('jobsNewBtn').onclick = jobsNewHandler;
  document.getElementById('jobsQbBtn').onclick = ()=> openQuickBooksExport('all');

  if(list.length===0){
    const empty = document.createElement('div');
    empty.className = 'jobs-empty';
    empty.textContent = t('noJobs');
    main.appendChild(empty);
    return;
  }

  const soldJobs = list.filter(j=> SOLD_BUCKET_STATUSES.includes(migrateStatus(j.status)));
  const activeJobs = list.filter(j=> !SOLD_BUCKET_STATUSES.includes(migrateStatus(j.status)));
  const current = list[0];
  const currentStatus = migrateStatus(current.status);
  const hero = document.createElement('div');
  hero.className = 'current-job';
  hero.innerHTML = `
    <p class="current-kicker">${t('currentJob')}</p>
    <div class="current-top">
      <div>
        <h2>${escapeHtml(current.name)}</h2>
        <p>${escapeHtml(current.address||t('noAddress'))}</p>
        <span class="status-pill status-${statusSlug(currentStatus)}">${t('status.'+currentStatus)}</span>
      </div>
      <div class="current-total">${fmt(current.total||0)}</div>
    </div>
    <button type="button" class="btn-primary" id="currentOpen">${t('openJob')}</button>`;
  main.appendChild(hero);
  hero.querySelector('#currentOpen').onclick = ()=> openJob(current.id);

  const activeHead = document.createElement('div');
  activeHead.className = 'jobs-section-head';
  activeHead.textContent = t('quoting');
  main.appendChild(activeHead);
  if(activeJobs.length===0){
    const empty = document.createElement('div');
    empty.className = 'jobs-empty';
    empty.textContent = "Nothing here right now.";
    main.appendChild(empty);
  } else {
    activeJobs.forEach(job=> main.appendChild(renderJobCard(job)));
  }

  const soldHead = document.createElement('div');
  soldHead.className = 'jobs-section-head';
  soldHead.style.marginTop = '22px';
  soldHead.textContent = t('soldProjects');
  main.appendChild(soldHead);
  if(soldJobs.length===0){
    const empty = document.createElement('div');
    empty.className = 'jobs-empty';
    empty.textContent = "Move a job's status to \"Sold\" and it'll show up here. Set it to \"In Production\", \"Warranty\", or \"Closed\" to unlock its project area — schedule, invoices, budget & payments.";
    main.appendChild(empty);
  } else {
    soldJobs.forEach(job=> main.appendChild(renderJobCard(job)));
  }
}

function hydrateClientFields(){
  document.getElementById('cName').value = state.client.name||"";
  document.getElementById('cAddress').value = state.client.address||"";
  document.getElementById('cPhone').value = state.client.phone||"";
  document.getElementById('cEmail').value = state.client.email||"";
  document.getElementById('cDate').value = state.client.date||"";
  document.getElementById('cConsultant').value = state.client.consultant||"";
  document.getElementById('btnClientMode').classList.toggle('active', state.mode==='client');
  document.getElementById('btnInternalMode').classList.toggle('active', state.mode==='internal');
  document.getElementById('jobStatus').value = migrateStatus(state.jobStatus);
  syncBrandUi();
  const projRow = document.getElementById('projectAreaRow');
  const projectUnlocked = PROJECT_UNLOCKED_STATUSES.includes(state.jobStatus) && !!state.jobId;
  projRow.style.display = projectUnlocked ? 'flex' : 'none';
}
function docBrand(){ return state.brand==='alternate' ? 'alternate' : 'standard'; }
function brandPickerHtml(){
  return `<div class="brand-pick" role="group" aria-label="Documents from"><span>Documents from</span>
    <button type="button" data-b="standard" class="${docBrand()==='standard'?'on':''}">SiteBid</button><button type="button" data-b="alternate" class="alt ${docBrand()==='alternate'?'on':''}">Alternate</button></div>`;
}
function wireBrandPicker(root){
  root.querySelectorAll('.brand-pick button').forEach(b=> b.onclick = ()=>{
    state.brand = b.dataset.b==='alternate' ? 'alternate' : 'standard';
    document.querySelectorAll('.brand-pick button').forEach(x=> x.classList.toggle('on', x.dataset.b===state.brand));
    syncBrandUi();
    if(state.screen==='project') scheduleProjectAutosave();
    showToast(state.brand==='alternate' ? 'Documents will use the alternate layout' : 'Documents will use the standard layout');
  });
}
function syncBrandUi(){
  const sel = document.getElementById('docBrand'); if(!sel) return;
  sel.value = docBrand();
  document.querySelectorAll('.brand-pick button').forEach(x=> x.classList.toggle('on', x.dataset.b===docBrand()));
  sel.closest('.docbrand-row').classList.toggle('is-alt', docBrand()==='alternate');
  const main = document.getElementById('btnPrint'), altBtn = document.getElementById('btnPrintAlt');
  if(main) main.textContent = docBrand()==='alternate' ? 'Proposal — alternate format (PDF)' : 'Generate proposal (PDF)';
  if(altBtn) altBtn.style.display = docBrand()==='alternate' ? 'none' : '';
}
document.getElementById('docBrand').addEventListener('change', (e)=>{
  state.brand = e.target.value==='alternate' ? 'alternate' : 'standard';
  syncBrandUi(); renderAll();
  showToast(state.brand==='alternate' ? 'Every document will use the alternate layout' : 'Documents will use the standard layout');
});
document.getElementById('jobStatus').addEventListener('change', (e)=>{
  state.jobStatus = e.target.value;
  if(state.screen==='project' && !PROJECT_UNLOCKED_STATUSES.includes(state.jobStatus)){
    state.screen = 'review';
  }
  hydrateClientFields();
  renderAll();
});
document.getElementById('btnOpenProject').onclick = ()=>{
  if(!PROJECT_UNLOCKED_STATUSES.includes(state.jobStatus)) return;
  ensureProjectData();
  state.screen = 'project';
  renderAll();
};
document.getElementById('btnSave').onclick = ()=> saveQuote(false);
document.getElementById('btnEditDraws').onclick = ()=> openDrawEditor(()=> renderAll());
document.getElementById('btnLoad').onclick = ()=>{
  if(hasUnsavedChanges() && !confirm('You have unsaved changes on this job. Leave without saving?')) return;
  renderJobsScreen();
};
document.getElementById('btnNew').onclick = ()=>{
  if(hasUnsavedChanges() ? !confirm('You have unsaved changes. Start a new blank job anyway?') : !confirm('Start a new blank job?')) return;
  state = { client:{name:"",address:"",phone:"",email:"",date:"",consultant:""}, mode:'client', screen:'discovery', jobId:null, jobStatus:'Draft', discount:{type:'percent',value:0}, commissionPct:10, discoveryAnswers:{}, discoveryStep:0, landingSelection:{}, projectRooms:[], activeInstanceId:null, wiz:{queue:[],queueIndex:0,stepIndex:0,answers:{}}, project: emptyProjectData(), projectTab:'schedule' };
  hydrateClientFields(); markSaved(); renderAll();
};

/* INIT */
hydrateClientFields();
markSaved();
initLang();
applyDom();
bindDocLang(document);
const langSel = document.getElementById('appLang');
if (langSel) {
  langSel.value = getLang();
  langSel.addEventListener('change', () => setLang(langSel.value));
}
onLangChange(() => { fillCompanyChrome(); renderAll(); });
fillCompanyChrome();
applyContrast(storedContrast());
window.__sitebidState = () => state;
window.__sitebidSave = () => saveQuote(true);
window.__sitebidTotals = () => projectTotals();
window.__sitebidRerender = () => renderAll();
window.__sitebidProposalHtml = () => buildStandaloneProposalHtml();
export function documentsForLangTest(next, invoice) {
  const saved = state;
  state = next;
  try {
    return {
      enProposal: withDocLang('en', () => buildStandaloneProposalHtml()),
      esProposal: withDocLang('es', () => buildStandaloneProposalHtml()),
      enInvoice: withDocLang('en', () => buildInvoiceDocHtml(invoice)),
      esInvoice: withDocLang('es', () => buildInvoiceDocHtml(invoice)),
    };
  } finally { state = saved; }
}

(async ()=>{
  try{
    await loadPriceBook();
    const list = await getJobIndex();
    if(list.length>0) renderJobsScreen();
    else renderAll();
  }catch(err){
    console.error(err);
    renderAll();
  }
})();
