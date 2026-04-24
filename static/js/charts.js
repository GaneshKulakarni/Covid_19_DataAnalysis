/* ═══════════════════════════════════════════════
   COVID-19 Dashboard — Chart Controller
   ═══════════════════════════════════════════════ */

// ── Global theme ──────────────────────────────
const T = {
  bg:      '#080c12',
  surface: '#0f1623',
  border:  '#1e2d45',
  text:    '#e2eaf5',
  muted:   '#5a7299',
  amber:   '#f59e0b',
  sky:     '#0ea5e9',
  red:     '#ef4444',
  green:   '#10b981',
  purple:  '#8b5cf6',
  indigo:  '#6366f1',
  pink:    '#ec4899',
  teal:    '#14b8a6',
};

Chart.defaults.color          = T.muted;
Chart.defaults.borderColor    = T.border;
Chart.defaults.font.family    = "'Space Mono', monospace";
Chart.defaults.font.size      = 11;
Chart.defaults.plugins.legend.labels.color = T.text;
Chart.defaults.plugins.legend.labels.boxWidth = 12;

const COUNTRY_COLORS = {
  USA:          T.sky,
  India:        T.amber,
  Brazil:       T.green,
  France:       T.purple,
  Germany:      T.indigo,
  UK:           T.red,
  Italy:        T.teal,
  Russia:       T.pink,
  Spain:        '#f97316',
  'South Korea':'#84cc16',
};

// ── State ─────────────────────────────────────
let charts       = {};
let currentMetric = 'new_cases';
let currentTop    = 'total_cases';
let tsData        = [];

// ── Helpers ───────────────────────────────────
const $ = id => document.getElementById(id);
const fmt = n => n >= 1e9 ? (n/1e9).toFixed(2)+'B' :
                 n >= 1e6 ? (n/1e6).toFixed(2)+'M' :
                 n >= 1e3 ? (n/1e3).toFixed(1)+'K' : String(n);

function animateNumber(el, target, duration=1200) {
  const start   = performance.now();
  const from    = parseFloat(el.dataset.val || 0);
  el.dataset.val = target;
  function step(now) {
    const p = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - p, 4);
    const val  = Math.round(from + (target - from) * ease);
    el.textContent = typeof target === 'string' && target.includes('%')
      ? (from + (parseFloat(target) - from) * ease).toFixed(2) + '%'
      : fmt(val);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function destroyChart(key) {
  if (charts[key]) { charts[key].destroy(); delete charts[key]; }
}

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// ── Loading screen ─────────────────────────────
function showLoader() {
  const d = document.createElement('div');
  d.className = 'loading-overlay';
  d.id = 'loader';
  d.innerHTML = `
    <div class="loader-icon">☣</div>
    <div class="loader-text">COVID-19 Analytics</div>
    <div class="loader-sub">Crunching global statistics…</div>`;
  document.body.appendChild(d);
}
function hideLoader() {
  const d = $('loader');
  if (d) { d.style.opacity = '0'; setTimeout(()=>d.remove(), 500); }
}

// ══ INIT ══════════════════════════════════════
window.addEventListener('DOMContentLoaded', async () => {
  showLoader();
  await Promise.all([
    loadSummary(),
    loadCountriesList(),
    loadTimeSeries(),
    loadContinents(),
    loadTop(),
    loadCountryTable(),
    loadScatter(),
    loadRadar(),
    loadHeatmap(),
    loadBubble(),
    loadPies(),
  ]);
  hideLoader();
});

// ── Summary cards ─────────────────────────────
async function loadSummary() {
  const d = await fetch('/api/summary').then(r=>r.json());
  $('s-cases').textContent     = '0';
  $('s-deaths').textContent    = '0';
  $('s-recovered').textContent = '0';
  $('s-vaccinated').textContent= '0';
  $('s-countries').textContent = '0';
  $('s-cfr').textContent       = '0%';

  animateNumber($('s-cases'),     d.total_cases);
  animateNumber($('s-deaths'),    d.total_deaths);
  animateNumber($('s-recovered'), d.total_recovered);
  animateNumber($('s-vaccinated'),d.total_vaccinated);
  animateNumber($('s-countries'), d.countries);

  // CFR special
  const cfrEl = $('s-cfr');
  const from = 0, to = d.global_cfr;
  const start = performance.now();
  function stepCFR(now) {
    const p   = Math.min((now - start) / 1200, 1);
    const e   = 1 - Math.pow(1 - p, 4);
    cfrEl.textContent = (from + (to - from) * e).toFixed(2) + '%';
    if (p < 1) requestAnimationFrame(stepCFR);
  }
  requestAnimationFrame(stepCFR);

  $('ticker-text').textContent =
    `🌍 Global: ${fmt(d.total_cases)} cases  |  ` +
    `💔 ${fmt(d.total_deaths)} deaths  |  ` +
    `💚 ${fmt(d.total_recovered)} recovered  |  ` +
    `💉 ${fmt(d.total_vaccinated)} vaccinated  |  ` +
    `⚠ CFR: ${d.global_cfr}%`;
}

// ── Country selector ──────────────────────────
async function loadCountriesList() {
  const list = await fetch('/api/countries_list').then(r=>r.json());
  const sel  = $('ts-country');
  sel.innerHTML = list.map(c =>
    `<option value="${c}">${c === 'Global' ? '🌍 ' : ''}${c}</option>`
  ).join('');
}

// ── Time Series ───────────────────────────────
async function loadTimeSeries() {
  const country = $('ts-country')?.value || 'Global';
  tsData = await fetch(`/api/timeseries?country=${country}`).then(r=>r.json());
  drawTimeSeries();

  const weekly = await fetch(`/api/weekly?country=${country}`).then(r=>r.json());
  drawWeekly(weekly);
}

function drawTimeSeries() {
  destroyChart('ts');
  const country = $('ts-country')?.value || 'Global';
  const color   = country in COUNTRY_COLORS ? COUNTRY_COLORS[country] : T.amber;

  const labels  = tsData.map(r => r.date);
  const values  = tsData.map(r => r[currentMetric] || 0);

  const grad = ctx => {
    const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, ctx.chart.height);
    g.addColorStop(0, color + 'aa');
    g.addColorStop(1, color + '00');
    return g;
  };

  charts.ts = new Chart($('timeSeriesChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: currentMetric.replace(/_/g,' ').toUpperCase(),
        data: values,
        borderColor: color,
        borderWidth: 2,
        backgroundColor: ctx => grad(ctx),
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 5,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      interaction: { mode:'index', intersect:false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f1623',
          borderColor: T.border,
          borderWidth: 1,
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${fmt(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: {
          grid:  { color: T.border + '55' },
          ticks: { maxTicksLimit: 12, maxRotation: 0 }
        },
        y: {
          grid:  { color: T.border + '55' },
          ticks: { callback: v => fmt(v) }
        }
      }
    }
  });
}

function drawWeekly(data) {
  destroyChart('weekly');
  const country = $('ts-country')?.value || 'Global';
  const color   = country in COUNTRY_COLORS ? COUNTRY_COLORS[country] : T.sky;

  charts.weekly = new Chart($('weeklyChart'), {
    type: 'bar',
    data: {
      labels: data.map(r => r.date),
      datasets: [{
        label: 'Weekly New Cases',
        data:  data.map(r => r.new_cases),
        backgroundColor: color + '88',
        borderColor:     color,
        borderWidth: 1,
        borderRadius: 3,
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${fmt(ctx.parsed.y)} cases` } }
      },
      scales: {
        x: { grid: { display:false }, ticks: { maxTicksLimit:24, maxRotation:45 } },
        y: { grid: { color: T.border+'55' }, ticks: { callback: v => fmt(v) } }
      }
    }
  });
}

// ── Continent donut ───────────────────────────
async function loadContinents() {
  const data = await fetch('/api/continents').then(r=>r.json());
  destroyChart('contDonut');
  const colors = [T.amber, T.sky, T.green, T.purple, T.red, T.teal];

  charts.contDonut = new Chart($('continentDonut'), {
    type: 'doughnut',
    data: {
      labels: data.map(r=>r.continent),
      datasets: [{
        data:            data.map(r=>r.total_cases),
        backgroundColor: colors,
        borderColor:     T.surface,
        borderWidth:     3,
        hoverOffset:     8,
      }]
    },
    options: {
      cutout: '62%',
      plugins: {
        legend: { position:'bottom' },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${fmt(ctx.parsed)}` } }
      }
    }
  });
}

// ── Top Countries bar ─────────────────────────
async function loadTop() {
  const data = await fetch(`/api/top?metric=${currentTop}&n=10`).then(r=>r.json());
  destroyChart('topBar');

  const colors = data.map(r =>
    r.country in COUNTRY_COLORS ? COUNTRY_COLORS[r.country] : T.indigo
  );
  const field  = currentTop;

  charts.topBar = new Chart($('topBarChart'), {
    type: 'bar',
    data: {
      labels: data.map(r=>r.country),
      datasets: [{
        label: field.replace(/_/g,' '),
        data:  data.map(r=>r[field]),
        backgroundColor: colors.map(c=>c+'bb'),
        borderColor:     colors,
        borderWidth: 1,
        borderRadius: 6,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display:false },
        tooltip: { callbacks: { label: ctx => ` ${fmt(ctx.parsed.x)}` } }
      },
      scales: {
        x: { grid: { color: T.border+'55' }, ticks: { callback:v=>fmt(v) } },
        y: { grid: { display:false } }
      }
    }
  });
}

// ── Country Table ─────────────────────────────
async function loadCountryTable() {
  const data = await fetch('/api/countries').then(r=>r.json());
  const tbody = $('table-body');
  tbody.innerHTML = data.map((r,i) => `
    <tr>
      <td><span class="rank-badge ${i===0?'gold':i===1?'silver':i===2?'bronze':''}">${i+1}</span></td>
      <td><strong>${r.country}</strong></td>
      <td><span class="tag-continent">${r.continent}</span></td>
      <td class="val-yellow">${fmt(r.total_cases)}</td>
      <td class="val-red">${fmt(r.total_deaths)}</td>
      <td class="val-green">${fmt(r.total_recovered)}</td>
      <td>${fmt(r.active_cases)}</td>
      <td>${fmt(r.cases_per_million)}</td>
      <td class="${r.death_rate>2?'val-red':'val-green'}">${r.death_rate}%</td>
      <td class="${r.vax_pct>70?'val-green':r.vax_pct>50?'val-yellow':'val-red'}">${r.vax_pct}%</td>
    </tr>
  `).join('');
}

// ── Scatter: Vax vs Recovery ──────────────────
async function loadScatter() {
  const data = await fetch('/api/correlation').then(r=>r.json());
  destroyChart('scatter');

  charts.scatter = new Chart($('scatterChart'), {
    type: 'scatter',
    data: {
      datasets: [{
        label: 'Countries',
        data: data.map(r=>({ x: r.vax_pct, y: r.recovery_rate, country: r.country })),
        backgroundColor: data.map(r =>
          r.country in COUNTRY_COLORS ? COUNTRY_COLORS[r.country]+'cc' : T.indigo+'cc'
        ),
        borderColor: data.map(r =>
          r.country in COUNTRY_COLORS ? COUNTRY_COLORS[r.country] : T.indigo
        ),
        pointRadius: 10,
        pointHoverRadius: 13,
      }]
    },
    options: {
      plugins: {
        legend: { display:false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const p = ctx.raw;
              return [`${p.country}`, `Vax: ${p.x}%`, `Recovery: ${p.y}%`];
            }
          }
        }
      },
      scales: {
        x: { title: { display:true, text:'Vaccination Rate (%)', color:T.muted }, grid:{ color:T.border+'55' } },
        y: { title: { display:true, text:'Recovery Rate (%)', color:T.muted },    grid:{ color:T.border+'55' } }
      }
    }
  });
}

// ── Radar ─────────────────────────────────────
async function loadRadar() {
  const data = await fetch('/api/correlation').then(r=>r.json());
  destroyChart('radar');

  const pick = ['USA','India','Brazil','Germany','South Korea'];
  const subset = data.filter(r=>pick.includes(r.country));

  // Normalize each metric 0-100
  const normalize = (arr, key) => {
    const mx = Math.max(...arr.map(r=>r[key]||0));
    return arr.map(r => mx ? (r[key]/mx*100) : 0);
  };

  charts.radar = new Chart($('radarChart'), {
    type: 'radar',
    data: {
      labels: ['Vax Rate','Recovery Rate','Cases/M (inv)','CFR (inv)'],
      datasets: subset.map(r => ({
        label: r.country,
        data: [
          r.vax_pct,
          r.recovery_rate,
          100 - Math.min(r.cases_per_million / 300, 100),
          100 - r.death_rate * 10,
        ],
        borderColor:     COUNTRY_COLORS[r.country] || T.indigo,
        backgroundColor: (COUNTRY_COLORS[r.country] || T.indigo) + '22',
        borderWidth: 2,
        pointRadius: 3,
      }))
    },
    options: {
      scales: {
        r: {
          min: 0, max: 100,
          grid:      { color: T.border },
          angleLines:{ color: T.border },
          pointLabels:{ color: T.text, font:{ size:11 } },
          ticks:{ display:false }
        }
      },
      plugins: { legend: { position:'bottom' } }
    }
  });
}

// ── Heatmap ───────────────────────────────────
async function loadHeatmap() {
  const data = await fetch('/api/heatmap?country=USA').then(r=>r.json());
  const container = $('heatmapContainer');

  const years  = [...new Set(data.map(r=>r.year))].sort();
  const maxVal = Math.max(...data.map(r=>r.new_cases));

  // Header row
  let html = `<div class="hm-label"></div>`;
  for (let m=1;m<=12;m++) html += `<div class="hm-header">${MONTHS[m-1]}</div>`;

  // Data rows
  years.forEach(yr => {
    html += `<div class="hm-label" style="font-weight:700;color:#e2eaf5">${yr}</div>`;
    for (let m=1;m<=12;m++) {
      const rec = data.find(r=>r.year===yr && r.month===m);
      const val = rec ? rec.new_cases : 0;
      const pct = val / maxVal;
      const bg  = heatColor(pct);
      html += `<div class="hm-cell" style="background:${bg}" title="${MONTHS[m-1]} ${yr}: ${fmt(val)} cases"></div>`;
    }
  });

  container.innerHTML = html;
}

function heatColor(t) {
  // Dark → amber → red
  const r = Math.round(t < 0.5 ? t*2*245 : 245 - (t-0.5)*2*5);
  const g = Math.round(t < 0.5 ? t*2*158 : 158 - (t-0.5)*2*158);
  const b = Math.round(t < 0.5 ? t*2*11  : 11  - (t-0.5)*2*11);
  const a = 0.15 + t * 0.85;
  return `rgba(${r},${g},${b},${a})`;
}

// ── Bubble: Death Rate vs Cases/Million ────────
async function loadBubble() {
  const data = await fetch('/api/correlation').then(r=>r.json());
  destroyChart('bubble');

  charts.bubble = new Chart($('bubbleChart'), {
    type: 'bubble',
    data: {
      datasets: data.map(r => ({
        label: r.country,
        data: [{
          x: r.cases_per_million,
          y: r.death_rate,
          r: Math.sqrt(r.vax_pct) * 2,
        }],
        backgroundColor: (COUNTRY_COLORS[r.country] || T.indigo) + 'aa',
        borderColor:     COUNTRY_COLORS[r.country] || T.indigo,
        borderWidth: 1,
      }))
    },
    options: {
      plugins: {
        legend: { display:false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const d = ctx.raw;
              return [`${ctx.dataset.label}`, `Cases/M: ${d.x}`, `Death Rate: ${d.y}%`, `(bubble = vax rate)`];
            }
          }
        }
      },
      scales: {
        x: { title:{ display:true, text:'Cases per Million', color:T.muted }, grid:{ color:T.border+'55' }, ticks:{ callback:v=>fmt(v) } },
        y: { title:{ display:true, text:'Death Rate (%)', color:T.muted },    grid:{ color:T.border+'55' } }
      }
    }
  });
}

// ── Pie charts ────────────────────────────────
async function loadPies() {
  const [summary, countries, continents] = await Promise.all([
    fetch('/api/summary').then(r=>r.json()),
    fetch('/api/countries').then(r=>r.json()),
    fetch('/api/continents').then(r=>r.json()),
  ]);

  // Outcome pie
  const active = summary.total_cases - summary.total_deaths - summary.total_recovered;
  destroyChart('outcomePie');
  charts.outcomePie = new Chart($('outcomePie'), {
    type: 'pie',
    data: {
      labels: ['Recovered','Deaths','Active'],
      datasets: [{
        data: [summary.total_recovered, summary.total_deaths, active],
        backgroundColor: [T.green+'cc', T.red+'cc', T.amber+'cc'],
        borderColor: T.surface,
        borderWidth: 3,
        hoverOffset: 8,
      }]
    },
    options: {
      plugins: {
        legend: { position:'bottom' },
        tooltip: { callbacks:{ label: ctx=> ` ${ctx.label}: ${fmt(ctx.parsed)}` } }
      }
    }
  });

  // Continental pie
  destroyChart('contPie');
  charts.contPie = new Chart($('contPie'), {
    type: 'pie',
    data: {
      labels: continents.map(r=>r.continent),
      datasets: [{
        data: continents.map(r=>r.total_cases),
        backgroundColor: [T.amber,T.sky,T.green,T.purple,T.red,T.teal].map(c=>c+'cc'),
        borderColor: T.surface,
        borderWidth: 3,
        hoverOffset: 8,
      }]
    },
    options: {
      plugins: {
        legend: { position:'bottom' },
        tooltip: { callbacks:{ label: ctx=>`  ${ctx.label}: ${fmt(ctx.parsed)}` } }
      }
    }
  });

  // Vax progress
  destroyChart('vaxProgress');
  charts.vaxProgress = new Chart($('vaxProgress'), {
    type: 'bar',
    data: {
      labels: countries.map(r=>r.country),
      datasets: [{
        label: 'Vaccinated %',
        data:  countries.map(r=>r.vax_pct),
        backgroundColor: countries.map(r=>r.vax_pct>=70?T.green+'cc':r.vax_pct>=50?T.amber+'cc':T.red+'cc'),
        borderRadius: 6,
        borderWidth: 0,
      }]
    },
    options: {
      indexAxis: 'y',
      plugins: {
        legend:{ display:false },
        tooltip:{ callbacks:{ label: ctx=>` ${ctx.parsed.x}%` } }
      },
      scales: {
        x: { max:100, grid:{ color:T.border+'55' }, ticks:{ callback:v=>v+'%' } },
        y: { grid:{ display:false } }
      }
    }
  });
}

// ── Toggle handlers ───────────────────────────
function switchMetric(btn) {
  document.querySelectorAll('#metric-group .btn-toggle').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  currentMetric = btn.dataset.metric;
  drawTimeSeries();
}

function switchTop(btn) {
  document.querySelectorAll('.btn-group .btn-toggle').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  currentTop = btn.dataset.field;
  loadTop();
}

function scrollTo(id) {
  document.querySelector(id)?.scrollIntoView({ behavior:'smooth' });
}
