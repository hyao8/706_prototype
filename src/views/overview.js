// Overview page: key figures, the specialties with their prevalence (T1, T6),
// the largest overlaps between specialties (T1), and the disease list, ranked
// by clinical signs once signs are chosen (T4).
import * as d3 from 'd3';
import { D, getMatching, getBase, inSpecialtySelection, prevLabel, FREQ_SHORT, FREQ_RANGE, FREQ_WEIGHT, LEVEL_SHORT } from '../data.js';
import { state, update, openDisease, openGene, requestScroll } from '../state.js';
import { h, fmt, pct, truncate, withTip, esc, icon, hbar, chartWidth, tipKey, scrollToId, FREQ_COLOR, prevColor, ACCENT, MARK, MARK_SOFT } from '../util.js';

const PREV_KEYS = [0, 1, 2, 3, 4, 5, -1, -2];
const N_ROWS = 15; // specialties shown before "Show all"
const N_COMBOS = 12; // combinations in the overlap view
const CARD_H = 214; // room left under a clicked specialty for its details
let showAllRows = false;
let listLimit = 50;
let lastListKey = '';

const nounOf = () => (state.levels.length === 1 && state.levels[0] === 1 ? 'disorders' : 'entries');

export function renderOverview(root) {
  const matching = getMatching();
  const list = matching.filter((m) => inSpecialtySelection(m.d));
  const useSigns = state.signs.length > 0;
  const specialties = specialtyPanel(matching);
  const overlaps = overlapPanel(matching);
  const diseases = candidatePanel(list);
  // Once signs are chosen, the ranked candidates are the answer, so they come first.
  const panels = useSigns ? [diseases, specialties, overlaps] : [specialties, overlaps, diseases];
  root.append(summaryStrip(list), jumpNav(list, useSigns), ...panels, ...[compareTray()].filter(Boolean));
}

// ------------------------------------------------------------------ summary

/**
 * How many diseases are in view (filters + specialty selection) and, as four
 * bars on one 0–100% axis, what share of them has each kind of data.
 */
function summaryStrip(list) {
  const n = list.length;
  const base = getBase().length;
  const noun = nounOf();
  const count = (test) => list.reduce((k, m) => k + (test(m.d) ? 1 : 0), 0);
  const row = (label, k, title) => h('div', { class: 'share-row', title },
    h('span', { class: 'share-label' }, label),
    h('span', { class: 'share-track' }, h('i', { style: `width:${n ? Math.round((k / n) * 1000) / 10 : 0}%` })),
    h('span', { class: 'share-pct' }, n ? pct(k / n) : '–'),
    h('span', { class: 'share-n' }, n ? fmt(k) : ''));
  const scope = state.specialties.length
    ? ` · ${state.specMode === 'exact' ? 'exactly ' : ''}${state.specialties.map((s) => D.specialties[s].label).join(' + ')}`
    : '';

  return h('section', { class: 'summary' },
    h('div', { class: 'summary-head', title: 'Entries that pass the filters and the specialty selection. The bars describe this set.' },
      h('div', { class: 'summary-n' }, h('strong', {}, fmt(n)), `${noun} in view`),
      h('div', { class: 'summary-sub' }, `of ${fmt(base)} ${noun}${scope}`)),
    h('div', { class: 'shares' },
      h('div', { class: 'share-row share-head' },
        h('span', {}, `Share of these ${noun} with`),
        h('span', { class: 'share-ticks' }, h('span', {}, '0%'), h('span', {}, '50%'), h('span', {}, '100%')),
        h('span', {}), h('span', {})),
      row('a prevalence class', count((d) => d.pc >= 0), 'Share with a prevalence class. The rest is unknown or has no epidemiology record.'),
      row('a linked gene', count((d) => d.gs.length > 0), 'Share with at least one gene association.'),
      row('clinical signs', count((d) => d.signs.size > 0), 'Share with at least one annotated clinical sign (HPO term).'),
      row('more than one specialty', count((d) => d.specs.length > 1), 'Share that belongs to more than one medical specialty.')));
}

/** Links to the three sections, so nothing is only reachable by scrolling. */
function jumpNav(list, useSigns) {
  const link = (id, label, n) => h('button', { class: 'jump', onclick: () => scrollToId(id, { smooth: true }) },
    label, n === undefined ? null : h('span', { class: 'jump-n' }, n), icon('down', 13));
  const items = [
    link('sec-specialties', 'Specialties and prevalence'),
    link('sec-overlaps', 'Overlaps between specialties'),
    link('sec-candidates', useSigns ? 'Candidate diseases' : 'Disease list', fmt(list.length)),
  ];
  if (useSigns) items.unshift(items.pop());
  return h('nav', { class: 'jump-nav', 'aria-label': 'Sections of this page' }, h('span', { class: 'k' }, 'On this page'), items);
}

// ------------------------------------------------- specialties + prevalence

function specialtyPanel(matching) {
  const byPref = state.countBy === 'pref';
  const specsOf = (d) => (byPref ? (d.pref >= 0 ? [d.pref] : []) : d.specs);
  const nSpec = D.specialties.length;
  const base = getBase();

  const total = new Array(nSpec).fill(0); // at the chosen levels, before other filters
  const member = new Array(nSpec).fill(0); // any membership, to decide which rows exist
  for (const d of base) {
    for (const s of specsOf(d)) total[s] += 1;
    for (const s of d.specs) member[s] += 1;
  }
  const count = new Array(nSpec).fill(0);
  const prev = D.specialties.map(() => Object.fromEntries(PREV_KEYS.map((k) => [k, 0])));
  for (const { d } of matching) {
    for (const s of specsOf(d)) {
      count[s] += 1;
      prev[s][d.pc] += 1;
    }
  }
  const missing = (s) => prev[s][-1] + prev[s][-2];
  const all = D.specialties.filter((s) => member[s.idx] > 0)
    .sort((a, b) => total[b.idx] - total[a.idx] || member[b.idx] - member[a.idx]);
  const selected = new Set(state.specialties);
  const forced = all.slice(N_ROWS).some((s) => selected.has(s.idx)); // a selected row is never hidden
  const rows = showAllRows || forced ? all : all.slice(0, N_ROWS);
  const filtered = matching.length < base.length;
  const detail = state.specMode === 'any' && state.specialties.length === 1 ? state.specialties[0] : null;

  // ---- panel chrome ----
  const toggle = h('div', { class: 'seg', role: 'group', 'aria-label': 'How to count diseases' },
    h('button', { class: byPref ? 'on' : '', 'aria-pressed': String(byPref), onclick: () => update({ countBy: 'pref', specialties: [] }) }, 'Once, under its main specialty'),
    h('button', { class: byPref ? '' : 'on', 'aria-pressed': String(!byPref), onclick: () => update({ countBy: 'all', specialties: [] }) }, 'In every specialty it belongs to'));
  const key = (k) => h('span', { class: 'legend-item' }, h('i', { style: `background:${prevColor(k)}` }), prevLabel(k));
  const legend = h('div', { class: 'legend' },
    h('span', { class: 'legend-title' }, 'Prevalence class'),
    h('span', { class: 'legend-ends' }, 'rarer'), PREV_KEYS.filter((k) => k >= 0).map(key), h('span', { class: 'legend-ends' }, 'more common'),
    h('span', { class: 'legend-sep' }),
    h('span', { class: 'legend-title' }, 'Missing data'), key(-1), key(-2));
  const panel = h('section', { class: 'panel', id: 'sec-specialties' },
    h('div', { class: 'panel-head' },
      h('div', {},
        h('h2', {}, icon('layers', 18), 'Specialties and their prevalence', h('span', { class: 'count' }, `${all.length} specialties`)),
        h('p', { class: 'sub' }, 'Each row is a medical specialty: how many disorders it covers, and how common they are (people affected). Click a row for its details; the disease list follows the selection.')),
      h('label', { class: 'field inline' }, 'Count each disease', toggle)),
    legend);

  // ---- geometry ----
  const W = chartWidth(880);
  const rowH = 24;
  const barH = 12;
  const barY = (rowH - barH) / 2;
  const top = 58;
  const labelW = 200;
  const numW = filtered ? 92 : 50;
  const gap = 30;
  const missW = 66;
  const nW = 58;
  const flex = W - labelW - numW - gap - 14 - missW - nW;
  const barW = Math.round(flex * 0.4);
  const prevW = flex - barW;
  const xBar = labelW;
  const xPrev = xBar + barW + numW + gap;
  const xMiss = xPrev + prevW + 14;
  const xN = xMiss + missW;
  const di = rows.findIndex((s) => s.idx === detail);
  const y = (i) => top + i * rowH + (di >= 0 && i > di ? CARD_H : 0);
  const H = (rows.length ? y(rows.length - 1) + rowH : top) + (di >= 0 && di === rows.length - 1 ? CARD_H : 0) + 10;

  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('class', 'chart')
    .attr('role', 'group').attr('aria-label', 'Disorders per specialty and the prevalence classes of each specialty');
  svg.append('defs').append('clipPath').attr('id', 'prev-clip')
    .append('rect').attr('y', barY).attr('width', prevW).attr('height', barH).attr('rx', 3);

  const title = (x, text, sub, anchor = 'start') => {
    svg.append('text').attr('x', x).attr('y', 14).attr('text-anchor', anchor).attr('class', 'sec-title').text(text);
    svg.append('text').attr('x', x).attr('y', 30).attr('text-anchor', anchor).attr('class', 'sec-sub').text(sub);
  };
  title(xBar, byPref ? 'Disorders per specialty' : 'Memberships per specialty', filtered ? 'dark = matching the filters, light = all' : byPref ? 'each disorder counted once' : 'one per membership');
  title(xPrev, 'Prevalence classes', 'share of each row (100%)');
  title(xMiss + missW - 6, 'Missing', 'prevalence', 'end');

  // prevalence axis, drawn first so the rows sit on top of it
  const xp = d3.scaleLinear().domain([0, 1]).range([0, prevW]);
  const axis = svg.append('g').attr('transform', `translate(${xPrev},0)`);
  (prevW < 190 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).forEach((t) => {
    axis.append('line').attr('class', 'gridline').attr('x1', xp(t)).attr('x2', xp(t)).attr('y1', top - 4).attr('y2', H - 8);
    axis.append('text').attr('x', xp(t)).attr('y', top - 10).attr('text-anchor', t === 0 ? 'start' : t === 1 ? 'end' : 'middle').attr('class', 'num small').text(`${t * 100}%`);
  });

  // rows: hover band, selection and click target
  const pick = (s) => {
    const same = state.specMode === 'any' && state.specialties.length === 1 && state.specialties[0] === s.idx;
    update({ specialties: same ? [] : [s.idx], specMode: 'any' });
  };
  const missText = (s) => (count[s.idx] ? pct(missing(s.idx) / count[s.idx]) : '–');
  const row = svg.append('g').selectAll('g').data(rows).join('g')
    .attr('transform', (s, i) => `translate(0,${y(i)})`)
    .attr('class', (s) => `row${selected.has(s.idx) ? ' selected' : ''}`)
    .attr('tabindex', 0).attr('role', 'button')
    .attr('aria-expanded', (s) => String(s.idx === detail))
    .attr('aria-label', (s) => `${s.label}: ${fmt(count[s.idx])} ${nounOf()}, ${missText(s)} with unknown or missing prevalence. ${s.idx === detail ? 'Close' : 'Show'} its details.`)
    .on('click', (e, s) => pick(s))
    .on('keydown', (e, s) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick(s);
      }
    });
  row.append('rect').attr('class', 'row-bg').attr('x', 2).attr('width', W - 4).attr('height', rowH).attr('rx', 6);
  // a chevron says the row opens: right when closed, down when open
  row.append('path').attr('class', 'row-chev')
    .attr('d', (s) => (s.idx === detail ? 'M9,10 l4,4 l4,-4' : 'M11,8 l4,4 l-4,4'));
  const label = row.append('text').attr('x', labelW - 12).attr('y', rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end')
    .attr('class', 'row-label').text((s) => truncate(s.label, 27));
  const rowTip = (s) => `<b>${esc(s.name)}</b><br><b>${fmt(count[s.idx])}</b> ${filtered ? `matching of ${fmt(total[s.idx])}` : nounOf()}<br><span class="tip-note">${fmt(member[s.idx])} entries belong to this specialty in any way · click for details</span>`;
  withTip(label, rowTip);

  // count bars: light = all, dark = matching the filters
  const xs = d3.scaleLinear().domain([0, d3.max(all, (s) => total[s.idx]) || 1]).range([0, barW]);
  withTip(row.append('path').attr('d', (s) => hbar(xBar, barY, xs(total[s.idx]), barH)).attr('fill', MARK_SOFT), rowTip);
  withTip(row.append('path').attr('class', 'bar').attr('d', (s) => hbar(xBar, barY, xs(count[s.idx]), barH))
    .attr('fill', (s) => (selected.has(s.idx) ? ACCENT : MARK)), rowTip);
  row.append('text').attr('x', (s) => xBar + xs(total[s.idx]) + 6).attr('y', rowH / 2).attr('dy', '0.35em').attr('class', 'num')
    .text((s) => (filtered ? `${fmt(count[s.idx])} / ${fmt(total[s.idx])}` : fmt(count[s.idx])));

  // prevalence: one 100% bar per row; the grey (missing) segments end at the
  // shared right edge, so their lengths compare directly
  row.each(function (s) {
    const n = count[s.idx];
    let acc = 0;
    const parts = PREV_KEYS.map((k) => {
      const v = prev[s.idx][k];
      const part = { k, v, x0: acc / (n || 1), s, n };
      acc += v;
      return part;
    }).filter((p) => p.v > 0);
    const g = d3.select(this).append('g').attr('transform', `translate(${xPrev},0)`);
    withTip(
      g.append('g').attr('clip-path', 'url(#prev-clip)').selectAll('rect').data(parts).join('rect')
        .attr('class', 'seg-rect')
        .attr('x', (p) => xp(p.x0)).attr('y', barY).attr('height', barH)
        // a 2 px gap in the surface colour separates the segments
        .attr('width', (p, j) => (j === parts.length - 1 ? prevW - xp(p.x0) : Math.max(1, xp(p.v / n) - 2)))
        .attr('fill', (p) => prevColor(p.k)),
      (p) => `<b>${esc(p.s.label)}</b><br>${tipKey(prevColor(p.k))}${prevLabel(p.k)}: <b>${fmt(p.v)}</b> of ${fmt(p.n)} (${pct(p.v / p.n)})`,
    );
  });
  withTip(row.append('text').attr('x', xMiss + missW - 6).attr('y', rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end')
    .attr('class', 'num miss').text(missText),
  (s) => `<b>${esc(s.label)}</b><br>${count[s.idx] ? `<b>${fmt(missing(s.idx))}</b> of ${fmt(count[s.idx])} have an unknown prevalence class or no epidemiology record` : 'nothing in view'}`);
  row.append('text').attr('x', xN + 4).attr('y', rowH / 2).attr('dy', '0.35em').attr('class', 'num small').text((s) => (count[s.idx] ? `n=${fmt(count[s.idx])}` : ''));

  const wrap = h('div', { class: 'chart-wrap', style: `width:${W}px` }, svg.node());
  if (di >= 0) {
    wrap.append(specialtyCard(detail, matching, specsOf, { prev, total, filtered, byPref }, y(di) + rowH + 6));
  }
  panel.append(h('div', { class: 'scroll-x' }, wrap));

  const foot = h('div', { class: 'panel-foot' });
  if (all.length > N_ROWS) {
    foot.append(h('button', {
      class: 'btn', disabled: forced && !showAllRows, title: forced && !showAllRows ? 'A selected specialty is further down, so all rows are shown' : '',
      onclick: () => {
        showAllRows = !showAllRows;
        update({});
      },
    }, showAllRows || forced ? `Show the ${N_ROWS} largest only` : `Show all ${all.length} specialties`, icon(showAllRows || forced ? 'x' : 'down', 14)));
  }
  foot.append(h('p', { class: 'note' }, icon('info', 14),
    h('span', {}, `${pct(D.meta.counts.multiSpecialtyDisorders / D.meta.counts.byLevel[1])} of disorders belong to more than one specialty, so memberships do not add up to the total. `,
      'Grey prevalence segments are missing data (unknown class, or no epidemiology record), never zero; the Missing column gives their share.')));
  panel.append(foot);
  return panel;
}

/** The details of one specialty, opened under its row (a suggestion from the user study). */
function specialtyCard(sIdx, matching, specsOf, c, top) {
  const s = D.specialties[sIdx];
  const ds = matching.filter(({ d }) => specsOf(d).includes(sIdx)).map((m) => m.d);
  const n = ds.length;
  const noun = nounOf();
  const counts = c.prev[sIdx];
  const miss = counts[-1] + counts[-2];
  const known = [0, 1, 2, 3, 4, 5].filter((k) => counts[k] > 0).sort((a, b) => counts[b] - counts[a]);
  const co = new Map();
  for (const d of ds) for (const o of d.specs) if (o !== sIdx) co.set(o, (co.get(o) || 0) + 1);
  const coTop = [...co].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
  const gc = new Map();
  for (const d of ds) for (const g of d.gs) gc.set(g, (gc.get(g) || 0) + 1);
  const gTop = [...gc].sort((a, b) => b[1] - a[1] || D.genes[a[0]].symbol.localeCompare(D.genes[b[0]].symbol)).slice(0, 6);

  return h('div', { class: 'spec-card', id: 'spec-card', role: 'region', 'aria-label': `Details of ${s.label}`, style: `top:${top}px;height:${CARD_H - 14}px` },
    h('div', { class: 'spec-card-head' },
      h('h3', {}, s.label),
      h('span', { class: 'muted' }, `${fmt(n)} ${noun}${c.byPref ? ' with this main specialty' : ' belong to it'}${c.filtered ? `, of ${fmt(c.total[sIdx])} before filtering` : ''}`),
      h('span', { class: 'spacer' }),
      h('button', { class: 'icon-btn small', title: 'Close the details', 'aria-label': 'Close the details', onclick: () => update({ specialties: [] }) }, icon('x', 15))),
    h('div', { class: 'spec-card-cols' },
      h('div', {},
        h('div', { class: 'k' }, 'How common'),
        n ? h('div', { class: 'mini-prev' }, PREV_KEYS.filter((k) => counts[k] > 0).map((k) => h('i', {
          style: `flex:${counts[k]};background:${prevColor(k)}`, title: `${prevLabel(k)}: ${fmt(counts[k])} (${pct(counts[k] / n)})`,
        }))) : null,
        h('p', {}, n
          ? [h('b', {}, pct(miss / n)), ' unknown or no record', known.length ? [h('br'), 'most often ', h('b', {}, prevLabel(known[0])), ` (${pct(counts[known[0]] / n)})`] : null]
          : `No ${noun} in view.`)),
      h('div', {},
        h('div', { class: 'k' }, 'Often also classified in'),
        coTop.length
          ? h('ul', { class: 'co-list' }, coTop.map(([o, k]) => h('li', {}, h('span', {}, D.specialties[o].label), h('b', {}, pct(k / n)))))
          : h('p', { class: 'muted' }, 'No other specialty.')),
      h('div', {},
        h('div', { class: 'k' }, 'Most-linked genes'),
        gTop.length
          ? h('div', { class: 'gene-chips' }, gTop.map(([g, k]) => h('button', {
            class: 'link gene', title: `${D.genes[g].name}: linked to ${k} of these ${noun}. Open it on the Gene page.`, onclick: () => openGene(g),
          }, D.genes[g].symbol, h('span', { class: 'gene-n' }, k))))
          : h('p', { class: 'muted' }, 'No gene links recorded.'))),
    h('div', { class: 'spec-card-foot' },
      h('button', { class: 'btn primary small', disabled: !n, onclick: () => scrollToId('sec-candidates', { smooth: true }) },
        `Show these ${fmt(n)} ${noun}`, icon('down', 14)),
      h('span', { class: 'muted' }, 'The summary at the top and the disease list now show this specialty only.')));
}

// ----------------------------------------------------------------- overlaps

/**
 * The largest exact combinations of specialties, one per row: the combination
 * in words, a dot per specialty it contains, and a bar for its size.
 */
function overlapPanel(matching) {
  const noun = nounOf();
  const inter = new Map();
  let withSpec = 0;
  for (const { d } of matching) {
    if (!d.specs.length) continue;
    withSpec += 1;
    inter.set(d.specKey, (inter.get(d.specKey) || 0) + 1);
  }
  const ranked = [...inter].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const combos = ranked.slice(0, N_COMBOS).map(([key, n]) => ({ key, n, specs: key.split(',').map(Number) }));
  // columns: the specialties of the shown combinations, the most involved first
  const weight = new Map();
  for (const c of combos) for (const s of c.specs) weight.set(s, (weight.get(s) || 0) + c.n);
  const cols = [...weight].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([s]) => s);
  const colOf = new Map(cols.map((s, j) => [s, j]));
  for (const c of combos) c.specs.sort((a, b) => colOf.get(a) - colOf.get(b)); // name order = dot order
  const name = (c) => (c.specs.length === 1 ? `${D.specialties[c.specs[0]].label} only` : c.specs.map((s) => D.specialties[s].label).join(' + '));
  const exactKey = state.specMode === 'exact' ? [...state.specialties].sort((a, b) => a - b).join(',') : null;
  const focusSpec = state.specMode === 'any' && state.specialties.length === 1 ? state.specialties[0] : null;

  const panel = h('section', { class: 'panel', id: 'sec-overlaps' },
    h('div', { class: 'panel-head' },
      h('div', {},
        h('h2', {}, icon('overlap', 18), 'Which specialties overlap?', h('span', { class: 'count' }, `${combos.length} largest of ${fmt(ranked.length)} combinations`)),
        h('p', { class: 'sub' }, `Most ${noun} belong to several specialties. Each row is one combination: the dots mark its specialties, and the bar counts the ${noun} classified in exactly these specialties and in no other. Click a row to list them.`))));
  if (!combos.length) {
    panel.append(h('p', { class: 'empty' }, 'Nothing in view belongs to a specialty. Remove a filter to see the overlaps.'));
    return panel;
  }
  const first = combos[0];
  panel.append(h('div', { class: 'legend how' },
    h('span', { class: 'legend-title' }, 'How to read'),
    h('span', { class: 'legend-item' }, h('span', { class: 'dots-key', html: '<svg width="46" height="12"><line x1="6" x2="40" y1="6" y2="6"/><circle cx="6" cy="6" r="4.5"/><circle cx="23" cy="6" r="2.5" class="off"/><circle cx="40" cy="6" r="4.5"/></svg>' }), 'joined dots = the specialties of the combination'),
    h('span', { class: 'legend-sep' }),
    h('span', {}, 'First row: ', h('b', {}, `${fmt(first.n)} ${noun}`), first.specs.length > 1 ? ` are classified in exactly ${name(first)}.` : ` are classified in ${D.specialties[first.specs[0]].label} and nowhere else.`)));

  // ---- geometry ----
  const W = chartWidth(880);
  const rowH = 28;
  const top = 140;
  const nameW = Math.min(390, Math.round(W * 0.36));
  const colW = 28;
  const xDots = nameW + 14;
  const xBar = xDots + cols.length * colW + 30;
  const barMax = Math.max(120, W - xBar - 60);
  const H = top + combos.length * rowH + 6;
  const xb = d3.scaleLinear().domain([0, first.n]).range([0, barMax]);
  const cx = (s) => xDots + colOf.get(s) * colW + colW / 2;
  const cy = (rowH - 2) / 2;

  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('class', 'chart overlaps')
    .attr('role', 'group').attr('aria-label', 'The largest combinations of specialties');
  svg.append('text').attr('x', 12).attr('y', top - 12).attr('class', 'sec-title').text('Combination of specialties');
  svg.append('text').attr('x', xBar).attr('y', top - 26).attr('class', 'sec-title').text(`${noun[0].toUpperCase()}${noun.slice(1)} in exactly this combination`);
  svg.append('text').attr('x', xBar).attr('y', top - 12).attr('class', 'sec-sub').text('bars share one scale, from zero');

  // column bands and labels; the selected specialty's column is marked
  const hot = (s) => s === focusSpec || (exactKey !== null && state.specialties.includes(s));
  cols.forEach((s) => {
    if (hot(s)) svg.append('rect').attr('class', 'col-band').attr('x', cx(s) - colW / 2 + 2).attr('y', top - 4).attr('width', colW - 4).attr('height', H - top).attr('rx', 6);
    svg.append('text').attr('class', `col-head${hot(s) ? ' hot' : ''}`)
      .attr('transform', `translate(${cx(s) + 3},${top - 10}) rotate(-50)`)
      .text(truncate(D.specialties[s].label, 28))
      .append('title').text(D.specialties[s].label);
  });

  const pickCombo = (c) => update({ specialties: c.key === exactKey ? [] : c.specs, specMode: 'exact' });
  const row = svg.append('g').selectAll('g').data(combos).join('g')
    .attr('transform', (c, i) => `translate(0,${top + i * rowH})`)
    .attr('class', (c) => `row combo${c.key === exactKey ? ' selected' : ''}${focusSpec !== null && !c.specs.includes(focusSpec) ? ' faded' : ''}`)
    .attr('tabindex', 0).attr('role', 'button')
    .attr('aria-pressed', (c) => String(c.key === exactKey))
    .attr('aria-label', (c) => `${fmt(c.n)} ${noun} in exactly ${name(c)}. ${c.key === exactKey ? 'Clear the selection' : 'List them'}.`)
    .on('click', (e, c) => pickCombo(c))
    .on('keydown', (e, c) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pickCombo(c);
      }
    });
  row.append('rect').attr('class', 'row-bg').attr('x', 2).attr('width', W - 4).attr('height', rowH - 2).attr('rx', 6);
  row.append('text').attr('x', 12).attr('y', cy).attr('dy', '0.35em').attr('class', 'row-label combo-name')
    .text((c) => truncate(name(c), Math.floor((nameW - 16) / 6.7)));
  row.each(function (c) {
    const g = d3.select(this);
    cols.forEach((s) => g.append('circle').attr('cx', cx(s)).attr('cy', cy).attr('r', 3).attr('class', 'grid-dot'));
    const xs = c.specs.map(cx);
    if (xs.length > 1) g.append('line').attr('x1', d3.min(xs)).attr('x2', d3.max(xs)).attr('y1', cy).attr('y2', cy).attr('class', 'col-line');
    xs.forEach((x) => g.append('circle').attr('cx', x).attr('cy', cy).attr('r', 6).attr('class', 'col-dot'));
  });
  row.append('path').attr('class', 'col-bar').attr('d', (c) => hbar(xBar, cy - 6, xb(c.n), 12));
  row.append('text').attr('x', (c) => xBar + xb(c.n) + 6).attr('y', cy).attr('dy', '0.35em').attr('class', 'num').text((c) => fmt(c.n));
  withTip(row, (c) => `<b>${fmt(c.n)}</b> ${noun} are classified in exactly<br>${esc(name(c))}<br><span class="tip-note">and in no other specialty · click to ${c.key === exactKey ? 'clear the selection' : 'list them'}</span>`);

  panel.append(h('div', { class: 'scroll-x' }, svg.node()));
  const shown = d3.sum(combos, (c) => c.n);
  panel.append(h('p', { class: 'note' }, icon('info', 14), h('span', {},
    `These ${combos.length} combinations hold ${pct(shown / withSpec)} of the ${fmt(withSpec)} ${noun} in view that have a specialty; the other ${fmt(ranked.length - combos.length)} combinations are smaller. `,
    focusSpec !== null ? `Rows without ${D.specialties[focusSpec].label} are faded.` : 'Select a specialty above to fade the combinations without it.')));
  return panel;
}

// ----------------------------------------------------------- candidate list

const inSet = (idx) => state.focus === idx || state.compare.includes(idx);
const setSize = () => state.compare.length + (state.focus !== null ? 1 : 0);
const toggleSet = (idx) => update((s) => {
  if (s.focus === idx) return { focus: s.compare[0] ?? null, compare: s.compare.slice(1) };
  if (s.compare.includes(idx)) return { compare: s.compare.filter((c) => c !== idx) };
  return s.focus === null ? { focus: idx } : { compare: [...s.compare, idx] };
});
/** Open the ticked diseases on the Disease page, scrolled to the comparison matrix. */
const compareNow = () => {
  if (setSize() > 1) requestScroll('sec-compare');
  update({ page: 'disease' });
};

/** The frequency legend doubles as the minimum-frequency control, next to the results. */
function freqPicker() {
  return h('span', { class: 'freq-pick', role: 'radiogroup', 'aria-label': 'Minimum frequency' },
    h('span', { class: 'legend-title' }, 'Count a sign from'),
    [1, 2, 3, 4, 5].map((f) => h('button', {
      class: `fp${f === state.minFreq ? ' on' : ''}${f < state.minFreq ? ' below' : ''}`,
      role: 'radio', 'aria-checked': String(f === state.minFreq),
      title: f === 5 ? 'Count a sign only if every patient shows it (100%)' : `Count a sign only if the disease shows it ${FREQ_SHORT[f].toLowerCase()} or more often (${FREQ_RANGE[f]} or more)`,
      onclick: () => update({ minFreq: f }),
    }, h('i', { class: 'box', style: `background:${FREQ_COLOR[f]}` }), FREQ_SHORT[f])));
}

function candidatePanel(list) {
  const useSigns = state.signs.length > 0;
  const key = `${state.signs}|${state.minFreq}|${state.specialties}|${state.specMode}`;
  if (key !== lastListKey) listLimit = 50;
  lastListKey = key;

  const scope = state.specialties.length
    ? ` in ${state.specMode === 'exact' ? 'exactly ' : ''}${state.specialties.map((s) => D.specialties[s].label).join(' + ')}`
    : '';
  const n = setSize();
  const action = n > 1
    ? h('button', { class: 'btn primary', onclick: compareNow }, icon('compare', 15), `Compare ${n} diseases`, icon('arrow', 15))
    : h('span', { class: 'head-hint' }, icon('compare', 15), n === 1 ? 'Tick one more disease to compare their signs' : 'Tick two or more diseases to compare their signs');
  const panel = h('section', { class: 'panel', id: 'sec-candidates' },
    h('div', { class: 'panel-head' },
      h('div', {},
        h('h2', {}, icon('list', 18), useSigns ? 'Candidate diseases' : 'Disease list', h('span', { class: 'count' }, `${fmt(list.length)}${scope}`)),
        h('p', { class: 'sub' }, useSigns
          ? 'Ranked by score = sum of the frequency weights of the matched signs ÷ number of signs asked for. Each square is one of your signs, shaded by how often the disease shows it.'
          : 'Add clinical signs in the filter panel to rank diseases by them. Tick diseases to compare their signs, or click a name to open its profile.')),
      action));

  if (!list.length) {
    panel.append(h('p', { class: 'empty' }, 'No disease matches the current filters. Remove a sign, lower the minimum frequency, or reset the filters.'));
    return panel;
  }

  if (useSigns) {
    panel.append(h('div', { class: 'legend' },
      h('span', { class: 'legend-title' }, 'Your signs'),
      state.signs.map((s, k) => h('span', { class: 'legend-item sign-key' }, h('b', {}, k + 1), D.signs[s].term)),
      h('span', { class: 'legend-sep' }),
      freqPicker(),
      h('span', { class: 'legend-item' }, h('i', { class: 'box none' }), 'Not annotated')));
  }

  const head = h('tr', {},
    h('th', { class: 'c-check', title: 'Tick diseases to compare their clinical signs' }, 'Compare'),
    useSigns ? h('th', { class: 'c-rank' }, '#') : null,
    h('th', { class: 'c-name' }, 'Disease'),
    useSigns ? h('th', {}, 'Score', h('span', { class: 'th-note' }, ' (0–1)')) : null,
    useSigns ? h('th', {}, 'Your signs', h('span', { class: 'th-note' }, state.signs.length > 1 ? ` (1–${state.signs.length})` : '')) : null,
    h('th', { class: 'c-spec' }, 'Main specialty'),
    h('th', {}, 'Genes'),
    h('th', {}, 'Prevalence'),
    useSigns ? null : h('th', { class: 'c-num' }, 'Signs'));

  const body = list.slice(0, listLimit).map((m, i) => {
    const d = m.d;
    const squares = useSigns
      ? h('td', { class: 'squares' }, m.hits.map((f, k) => {
        const term = D.signs[state.signs[k]].term;
        const below = f >= 0 && f < state.minFreq;
        return h('i', {
          class: f < 0 ? 'none' : f === 0 ? 'excluded' : below ? 'below' : '',
          style: f > 0 ? `background:${FREQ_COLOR[f]}` : '',
          title: `${k + 1}. ${term}: ${f < 0 ? 'not annotated for this disease' : FREQ_SHORT[f]}${below ? ' (below your minimum frequency)' : ''}`,
        }, f === 0 ? '×' : '');
      }))
      : null;
    const score = useSigns
      ? h('td', { class: 'score', title: `${m.hits.map((f, k) => `${D.signs[state.signs[k]].term}: ${f >= state.minFreq ? FREQ_WEIGHT[f] : 0}`).join(' + ')} = ${(m.score * state.signs.length).toFixed(2)}, ÷ ${state.signs.length}` },
        h('span', { class: 'score-bar' }, h('i', { style: `width:${Math.round(m.score * 100)}%` })),
        h('span', { class: 'score-num' }, m.score.toFixed(2)),
        h('span', { class: 'muted' }, ` ${m.matched}/${state.signs.length}`))
      : null;
    return h('tr', { class: inSet(d.idx) ? 'checked' : '' },
      h('td', { class: 'c-check' }, h('input', { type: 'checkbox', checked: inSet(d.idx), 'aria-label': `Compare ${d.name}`, onchange: () => toggleSet(d.idx) })),
      useSigns ? h('td', { class: 'c-rank' }, i + 1) : null,
      h('td', { class: 'c-name' }, h('div', { class: 'name-cell' },
        h('button', { class: 'link name', title: `${d.name} — open the profile`, onclick: () => openDisease(d.idx) }, d.name),
        d.level !== 1 ? h('span', { class: 'tag' }, LEVEL_SHORT[d.level]) : null)),
      score, squares,
      h('td', { class: 'c-spec muted' }, d.pref >= 0 ? truncate(D.specialties[d.pref].label, 24) : '–'),
      h('td', {}, d.gs.length
        ? [d.gs.slice(0, 3).map((g) => h('button', { class: 'link gene', title: `${D.genes[g].name} — open on the Gene page`, onclick: () => openGene(g) }, D.genes[g].symbol)), d.gs.length > 3 ? h('span', { class: 'muted' }, ` +${d.gs.length - 3}`) : null]
        : h('span', { class: 'muted' }, '–')),
      h('td', {}, h('span', { class: 'prev-dot', style: `background:${prevColor(d.pc)}` }), h('span', { class: d.pc < 0 ? 'muted' : '' }, prevLabel(d.pc))),
      useSigns ? null : h('td', { class: 'c-num' }, d.signs.size || h('span', { class: 'muted' }, '–')));
  });

  panel.append(h('div', { class: 'scroll-x' }, h('table', { class: `list${useSigns ? ' ranked' : ''}` }, h('thead', {}, head), h('tbody', {}, body))));
  if (list.length > listLimit) {
    panel.append(h('button', { class: 'btn more', onclick: () => { listLimit += 100; update({}); } }, `Show more (${fmt(list.length - listLimit)} not shown)`));
  }
  if (useSigns) {
    panel.append(h('p', { class: 'note' }, icon('info', 14),
      h('span', {}, `Frequency weights: ${[5, 4, 3, 2, 1].map((f) => `${FREQ_SHORT[f]} ${FREQ_WEIGHT[f]}`).join(' · ')}. Signs below your minimum frequency (dashed) and excluded signs (×) count as 0.`)));
  }
  return panel;
}

/** A bar that stays at the bottom of the window while diseases are ticked. */
let lastTraySize = 0;
function compareTray() {
  const n = setSize();
  const changed = n !== lastTraySize; // animate only when a tick changes it
  lastTraySize = n;
  if (!n) return null;
  const set = [state.focus, ...state.compare].filter((i) => i !== null).map((i) => D.diseases[i]);
  return h('div', { class: `tray${changed ? ' pop' : ''}`, role: 'region', 'aria-label': 'Diseases selected for comparison' },
    h('span', { class: 'tray-title' }, icon('compare', 16), `${n} ticked`),
    h('span', { class: 'tray-items' },
      set.slice(0, 4).map((d) => h('span', { class: 'chip dark' }, h('span', { class: 'chip-text', title: d.name }, truncate(d.name, 30)),
        h('button', { class: 'chip-x', title: 'Remove', 'aria-label': `Remove ${d.name}`, onclick: () => toggleSet(d.idx) }, icon('x', 12)))),
      set.length > 4 ? h('span', { class: 'tray-more' }, `+${set.length - 4} more`) : null),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn ghost-dark', onclick: () => update({ focus: null, compare: [] }) }, 'Clear'),
    h('button', { class: 'btn primary', onclick: compareNow },
      n > 1 ? `Compare ${n} diseases` : 'Open the ticked disease', icon('arrow', 15)));
}
