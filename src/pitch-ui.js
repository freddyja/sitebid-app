/**
 * v014: trade-first pitch screen (the main customer screen).
 * Grid of trades with problem counts -> one trade's problems across rooms with a prompted note -> preview grouped by trade.
 * Shows client prices and client-visible notes only. Sub costs, margins and internal notes never appear.
 * Quotes stay unsigned.
 */
import { buildPitch, setLineNote } from './pitch.js';
import { tradeSlug } from './trades.js';

let view = { kind: 'grid', trade: null };
let viewJob = null;

/** Back to the trade grid (new or different job, or tapping Pitch again). */
export function resetPitchView(){ view = { kind: 'grid', trade: null }; }
export function pitchView(){ return Object.assign({}, view); }
export function showPitchTrade(trade){ view = { kind: 'trade', trade }; }
export function showPitchPreview(){ view = { kind: 'preview', trade: null }; }

export function tradeLabel(tx, trade){ return tx('trade.' + tradeSlug(trade)); }
export function tradePrompt(tx, trade){ return tx('tradeq.' + tradeSlug(trade)); }
export function problemCount(tx, n){ return tx(n === 1 ? 'pitch.count.one' : 'pitch.count.other').replace('{n}', String(n)); }

const esc = (s)=> String(s == null ? '' : s).replace(/[&<>"']/g, (m)=> ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

/**
 * ctx: { state, catalog, tx, showName, showRoom, fmt, qtyUnit, totals, photos: [{dataUrl, caption}], includePhotos: bool,
 *        setIncludePhotos(on), goClientView(), share(), checkUpdates(), rerender() }
 */
export function renderPitchScreen(main, ctx){
  const { state, catalog, tx } = ctx;
  if(viewJob !== (state.jobId || 'new')){ viewJob = state.jobId || 'new'; resetPitchView(); }
  const pitch = buildPitch(state, catalog);
  if(view.kind === 'trade' && !pitch.trades.some((x)=> x.trade === view.trade)) resetPitchView();
  main.innerHTML = '';
  const wrap = document.createElement('section');
  wrap.className = 'pitch';
  wrap.id = 'pitchScreen';
  main.appendChild(wrap);
  if(!pitch.trades.length){ renderEmpty(wrap, ctx); return; }
  if(view.kind === 'trade') renderTrade(wrap, ctx, pitch.trades.find((x)=> x.trade === view.trade));
  else if(view.kind === 'preview') renderPreview(wrap, ctx, pitch);
  else renderGrid(wrap, ctx, pitch);
}

function renderEmpty(wrap, ctx){
  const { tx } = ctx;
  wrap.innerHTML = '<h2 class="pitch-title">' + esc(tx('pitch.title')) + '</h2>'
    + '<p class="pitch-empty" id="pitchEmpty">' + esc(tx('pitch.empty')) + '</p>'
    + '<button type="button" class="pitch-btn" id="pitchGoClient">' + esc(tx('pitch.goClient')) + '</button>';
  wrap.querySelector('#pitchGoClient').onclick = ()=> ctx.goClientView();
}

function toolsHtml(tx, withPreview){
  return '<div class="pitch-tools">'
    + (withPreview ? '<button type="button" class="pitch-btn pitch-accent" id="pitchPreviewBtn">' + esc(tx('pitch.preview')) + '</button>' : '')
    + '<button type="button" class="pitch-btn" id="pitchCheckUpdates">' + esc(tx('update.check')) + '</button>'
    + '</div>';
}
function bindTools(wrap, ctx){
  const pv = wrap.querySelector('#pitchPreviewBtn');
  if(pv) pv.onclick = ()=>{ showPitchPreview(); ctx.rerender(); window.scrollTo(0, 0); };
  const cu = wrap.querySelector('#pitchCheckUpdates');
  if(cu) cu.onclick = ()=> ctx.checkUpdates();
  const sh = wrap.querySelector('#pitchShare');
  if(sh) sh.onclick = ()=> ctx.share();
}

function renderGrid(wrap, ctx, pitch){
  const { tx } = ctx;
  wrap.innerHTML = '<h2 class="pitch-title">' + esc(tx('pitch.title')) + '</h2>'
    + '<p class="pitch-help">' + esc(tx('pitch.help')) + '</p>'
    + '<div class="trade-grid" role="list">'
    + pitch.trades.map((x)=> '<button type="button" role="listitem" class="trade-card" data-trade="' + esc(x.trade) + '">'
      + '<span class="trade-name">' + esc(tradeLabel(tx, x.trade)) + '</span>'
      + '<span class="trade-count">' + esc(problemCount(tx, x.count)) + '</span></button>').join('')
    + '</div>' + toolsHtml(tx, true);
  wrap.querySelectorAll('.trade-card').forEach((b)=>{
    b.onclick = ()=>{ showPitchTrade(b.dataset.trade); ctx.rerender(); window.scrollTo(0, 0); };
  });
  bindTools(wrap, ctx);
}

function lineMeta(ctx, l, withPrice){
  return esc(ctx.showRoom(l.room)) + ' · ' + esc(ctx.qtyUnit(l.qty, l.unit)) + (withPrice ? ' · ' + esc(ctx.fmt(l.total)) : '');
}
function lineName(ctx, l){ return l.custom ? l.name : ctx.showName(l.name); }

function renderTrade(wrap, ctx, tr){
  const { tx, state } = ctx;
  const prompt = tradePrompt(tx, tr.trade);
  wrap.innerHTML = '<button type="button" class="pitch-back" id="pitchBack">‹ ' + esc(tx('pitch.allTrades')) + '</button>'
    + '<h2 class="pitch-title">' + esc(tradeLabel(tx, tr.trade)) + '</h2>'
    + '<p class="pitch-help">' + esc(tx('pitch.acrossRooms').replace('{count}', problemCount(tx, tr.count))) + '</p>'
    + '<ul class="problem-list">'
    + tr.lines.map((l, i)=> '<li class="problem-card" data-key="' + esc(l.key) + '">'
      + '<span class="problem-check" aria-hidden="true">✓</span><div class="problem-body">'
      + '<div class="problem-name">' + esc(lineName(ctx, l)) + '</div>'
      + '<div class="problem-meta">' + lineMeta(ctx, l, true) + '</div>'
      + '<label class="problem-q" for="pitchNote' + i + '">' + esc(prompt) + '</label>'
      + '<textarea class="pitch-note" rows="2" id="pitchNote' + i + '" data-key="' + esc(l.key) + '" data-inst="' + esc(l.instanceId) + '" placeholder="' + esc(tx('pitch.optional')) + '" autocomplete="off" enterkeyhint="done">' + esc(l.note) + '</textarea>'
      + '</div></li>').join('')
    + '</ul>' + toolsHtml(tx, true);
  wrap.querySelector('#pitchBack').onclick = ()=>{ resetPitchView(); ctx.rerender(); window.scrollTo(0, 0); };
  wrap.querySelectorAll('.pitch-note').forEach((input)=>{
    const inst = (state.projectRooms || []).find((r)=> r.instanceId === input.dataset.inst);
    if(!inst) return;
    input.addEventListener('input', ()=>{
      if(!inst.itemNotes) inst.itemNotes = {};
      if(input.value.trim()) inst.itemNotes[input.dataset.key] = input.value; else delete inst.itemNotes[input.dataset.key];
    });
    input.addEventListener('change', ()=>{ input.value = setLineNote(inst, input.dataset.key, input.value); });
    input.addEventListener('keydown', (e)=>{ if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); input.blur(); } });
  });
  bindTools(wrap, ctx);
}

function renderPreview(wrap, ctx, pitch){
  const { tx, fmt, totals } = ctx;
  const discount = totals && totals.discountAmount > 0 ? totals.discountAmount : 0;
  const grand = totals ? totals.grand : pitch.total;
  const tax = totals && totals.tax > 0 ? totals.tax : 0;
  let html = '<button type="button" class="pitch-back" id="pitchBack">‹ ' + esc(tx('pitch.allTrades')) + '</button>'
    + '<h2 class="pitch-title">' + esc(tx('pitch.previewTitle')) + '</h2>'
    + '<p class="pitch-help">' + esc(tx('pitch.previewHelp')) + '</p>';
  html += pitch.trades.map((x)=> '<section class="pv-trade" data-trade="' + esc(x.trade) + '">'
    + '<div class="pv-head"><span>' + esc(tradeLabel(tx, x.trade)) + '</span><span>' + esc(problemCount(tx, x.count)) + '</span></div>'
    + x.lines.map((l)=> '<div class="pv-line">'
      + '<div class="pv-main"><span class="pv-name">' + esc(lineName(ctx, l)) + '</span><span class="pv-price">' + esc(fmt(l.total)) + '</span></div>'
      + '<div class="pv-meta">' + lineMeta(ctx, l, false) + '</div>'
      + (l.note ? '<div class="pv-note">“' + esc(l.note) + '”</div>' : '')
      + '</div>').join('')
    + '<div class="pv-sub"><span>' + esc(tx('pitch.subtotal').replace('{trade}', tradeLabel(tx, x.trade))) + '</span><span>' + esc(fmt(x.subtotal)) + '</span></div>'
    + '</section>').join('');
  html += '<div class="pv-grand" id="pitchGrand">';
  if(discount > 0 || tax > 0) html += '<div class="pv-row"><span>' + esc(tx('pitch.workTotal')) + '</span><span>' + esc(fmt(pitch.total)) + '</span></div>';
  if(discount > 0) html += '<div class="pv-row"><span>' + esc(tx('pitch.discount')) + '</span><span>-' + esc(fmt(discount)) + '</span></div>';
  html += '<div class="pv-row pv-total"><span>' + esc(tx('pitch.grand')) + '</span><span>' + esc(fmt(grand)) + '</span></div>';
  if(tax > 0){
    html += '<div class="pv-row"><span>' + esc(tx('tax.line')) + '</span><span>' + esc(fmt(tax)) + '</span></div>'
      + '<div class="pv-row pv-total"><span>' + esc(tx('tax.due')) + '</span><span>' + esc(fmt(totals.amountDue)) + '</span></div>';
  }
  html += '</div>';
  html += '<label class="room-price-toggle pv-photos-toggle"><input type="checkbox" id="pitchIncludePhotos"' + (ctx.includePhotos ? ' checked' : '') + '> <span>' + esc(tx('pdf.includePhotos')) + '</span></label>';
  const photos = ctx.includePhotos ? (ctx.photos || []) : [];
  if(photos.length){
    html += '<section class="pv-photos" id="pitchPhotos"><h3>' + esc(tx('pitch.photos')) + '</h3>'
      + photos.map((p)=> '<figure><img alt="' + esc(p.caption || tx('photo.job')) + '" src="' + esc(p.dataUrl) + '"><figcaption>' + esc(p.caption || '') + '</figcaption></figure>').join('')
      + '</section>';
  }
  html += '<p class="pv-unsigned">' + esc(tx('pitch.unsigned')) + '</p>'
    + '<div class="pitch-tools"><button type="button" class="pitch-btn pitch-accent" id="pitchShare">' + esc(tx('share.button')) + '</button>'
    + '<button type="button" class="pitch-btn" id="pitchCheckUpdates">' + esc(tx('update.check')) + '</button></div>';
  wrap.innerHTML = html;
  wrap.querySelector('#pitchBack').onclick = ()=>{ resetPitchView(); ctx.rerender(); window.scrollTo(0, 0); };
  const ph = wrap.querySelector('#pitchIncludePhotos');
  if(ph) ph.onchange = ()=>{ ctx.setIncludePhotos(ph.checked); ctx.rerender(); };
  bindTools(wrap, ctx);
}
