// Arachne SC '26 project page interactions. Vanilla JS, no dependencies.
(() => {
  const D = window.ARACHNE_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SHOT = /shot/.test(location.search);

  const SYS_COLOR = {
    'Megatron-LM': '#7b8794',
    'DeepSpeed': '#4774a6',
    'FlexSP': '#4e9a46',
    'Arachne': '#d9621c',
  };
  const SYS_ORDER = ['Megatron-LM', 'DeepSpeed', 'FlexSP', 'Arachne'];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent = null) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };

  // ------------------------------------------------------------ header / reveal / video
  const topbar = $('.topbar');
  addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 8), { passive: true });

  const revealIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
  }), { threshold: 0.1 });
  $$('.reveal').forEach((n) => (SHOT ? n.classList.add('in') : revealIO.observe(n)));

  // ------------------------------------------------------------ Deep-Dive Mechanism Workbench & Sticky Right Quick-Jump TOC
  const ddBtns = $$('[data-dd-btn]');
  const ddPanels = $$('[data-dd-panel]');
  const ddAllBtn = $('#ddExpandAll');
  const tocTopLinks = $$('.toc a[data-toc]');
  const tocSubLinks = $$('.toc-sub a[data-subtoc]');
  let curDeepDive = 'topo';
  let ddShowAll = false;

  function syncTocSub(subId) {
    tocSubLinks.forEach((a) => a.classList.toggle('sub-active', a.dataset.subtoc === subId));
  }

  function selectDeepDive(key, scroll = false) {
    curDeepDive = key;
    if (ddShowAll) {
      ddShowAll = false;
      if (ddAllBtn) {
        ddAllBtn.setAttribute('aria-pressed', 'false');
        ddAllBtn.textContent = 'Show All (3)';
      }
    }
    ddBtns.forEach((b) => {
      const act = b.dataset.ddBtn === key;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', String(act));
    });
    ddPanels.forEach((p) => {
      const open = p.dataset.ddPanel === key;
      p.classList.toggle('dd-open', open);
      if (open) p.classList.add('in');
    });
    syncTocSub('dd-' + key);
    if (scroll) {
      const wb = $('#mechWorkbench');
      if (wb) wb.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  ddBtns.forEach((b) => b.addEventListener('click', () => selectDeepDive(b.dataset.ddBtn, false)));
  if (ddAllBtn) {
    ddAllBtn.addEventListener('click', () => {
      ddShowAll = !ddShowAll;
      ddAllBtn.setAttribute('aria-pressed', String(ddShowAll));
      ddAllBtn.textContent = ddShowAll ? 'Compact View' : 'Show All (3)';
      ddPanels.forEach((p) => {
        const open = ddShowAll || p.dataset.ddPanel === curDeepDive;
        p.classList.toggle('dd-open', open);
        if (open) p.classList.add('in');
      });
      ddBtns.forEach((b) => b.classList.toggle('active', ddShowAll || b.dataset.ddBtn === curDeepDive));
    });
  }

  // Right-rail quick-jump clicks for deep-dive items
  $$('.toc a[data-dd]').forEach((a) => a.addEventListener('click', (ev) => {
    ev.preventDefault();
    selectDeepDive(a.dataset.dd, true);
  }));

  const topoJump = $('#topoJumpBtn');
  if (topoJump) {
    topoJump.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectDeepDive('topo', true);
    });
  }

  if (tocTopLinks.length) {
    const tocIO = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) {
        const id = e.target.dataset.section;
        tocTopLinks.forEach((a) => a.classList.toggle('active', a.dataset.toc === id));
      }
    }), { rootMargin: '-28% 0px -62% 0px' });
    $$('[data-section]').forEach((s) => tocIO.observe(s));
  }

  if (tocSubLinks.length) {
    const subTargets = ['mechOverview', 'mechWorkbench', 'evWhole', 'evBalance', 'evAttr']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    const subIO = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const id = e.target.id;
      if (id === 'mechWorkbench') syncTocSub('dd-' + curDeepDive);
      else syncTocSub(id);
    }), { rootMargin: '-26% 0px -60% 0px' });
    subTargets.forEach((elTarget) => subIO.observe(elTarget));
  }

  const heroVideo = $('#heroVideo');
  if (heroVideo) {
    heroVideo.addEventListener('play', () => heroVideo.parentElement.classList.add('playing'));
    heroVideo.addEventListener('pause', () => heroVideo.parentElement.classList.remove('playing'));
    $$('.show-card').forEach((card) => card.addEventListener('click', () => {
      const target = +card.dataset.seek;
      const seekAndPlay = () => {
        heroVideo.currentTime = target;
        heroVideo.play().catch(() => {});
      };
      if (heroVideo.readyState >= 1) seekAndPlay();
      else heroVideo.addEventListener('loadedmetadata', seekAndPlay, { once: true });
      heroVideo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
  }

  const inView = (target, fn) => {
    if (SHOT) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { fn(); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(target);
  };

  // ------------------------------------------------------------ interactive cascade timeline (Figs. 1b, 3, 9)
  // Exact paper makespans: Static 58.6s, FlexSP 45.2s, Arachne 31.4s on 16 GPUs.
  const TL_MODES = {
    static: {
      title: 'Static parallelism (Megatron-LM) — DP=4, SP=4',
      sub: 'All four buckets launch together on fixed 4-GPU groups. Bucket A finishes in 6.0 s and waits 52.6 s.',
      makespan: 58.6,
      maxIdle: 52.6,
      bars: [
        // [gStart, gEnd, t0, t1, kind, label]
        [0, 3, 0, 1.0, 'te', ''], [0, 3, 1.0, 2.5, 'vae', ''], [0, 3, 2.5, 6.0, 'dit', 'A'], [0, 3, 6.0, 58.6, 'idle', '52.6 s idle'],
        [4, 7, 0, 1.1, 'te', 'B'], [4, 7, 1.1, 4.1, 'vae', ''], [4, 7, 4.1, 19.7, 'dit', 'B · 37f ×3'], [4, 7, 19.7, 58.6, 'idle', '38.9 s idle'],
        [8, 11, 0, 1.2, 'te', 'C'], [8, 11, 1.2, 6.8, 'vae', ''], [8, 11, 6.8, 45.2, 'dit', 'C · 105f ×1'], [8, 11, 45.2, 58.6, 'idle', '13.4 s idle'],
        [12, 15, 0, 1.2, 'te', 'D'], [12, 15, 1.2, 7.2, 'vae', ''], [12, 15, 7.2, 58.6, 'dit', 'D · 113f ×1'],
      ],
    },
    flexsp: {
      title: 'Dynamic SP (FlexSP) — SP = 2, 2, 4, 8',
      sub: 'Increasing SP=8 for D speeds it up, but the bottleneck simply shifts to C (105f) — leaving up to 30.1 s idle.',
      makespan: 45.2,
      maxIdle: 30.1,
      bars: [
        [0, 1, 0, 1.2, 'te', 'A'], [0, 1, 1.2, 3.6, 'vae', ''], [0, 1, 3.6, 15.1, 'dit', 'A · SP=2'], [0, 1, 15.1, 45.2, 'idle', '30.1 s idle'],
        [2, 3, 0, 1.4, 'te', 'B'], [2, 3, 1.4, 6.2, 'vae', ''], [2, 3, 6.2, 28.0, 'dit', 'B · SP=2'], [2, 3, 28.0, 45.2, 'idle', '17.2 s idle'],
        [4, 7, 0, 1.2, 'te', 'C'], [4, 7, 1.2, 6.8, 'vae', ''], [4, 7, 6.8, 45.2, 'dit', 'C · SP=4 (bottleneck)'],
        [8, 15, 0, 1.0, 'te', 'D'], [8, 15, 1.0, 5.2, 'vae', ''], [8, 15, 5.2, 42.1, 'dit', 'D · SP=8'], [8, 15, 42.1, 45.2, 'idle', '3.1 s'],
      ],
    },
    arachne: {
      title: 'Arachne — coordinated cascade schedule',
      sub: 'Bucket D scales from 4 GPUs (Text) → 6 GPUs (VAE) → 12 GPUs (DiT) while shorter clips fill the idle slots.',
      makespan: 31.4,
      maxIdle: 2.1,
      bars: [
        // Staggered schedule faithful to Fig. 9 narrative (D: Text 12-15, VAE 8-13, DiT 0-11)
        [12, 15, 0, 1.3, 'te', 'D'],
        [0, 3, 0, 1.3, 'te', 'A'],
        [4, 7, 0, 1.3, 'te', 'B'],
        [8, 11, 0, 1.3, 'te', 'C'],
        [8, 13, 1.3, 5.1, 'vae', 'D (6)'],
        [0, 3, 1.3, 3.6, 'vae', 'A'],
        [4, 7, 1.3, 4.3, 'vae', 'B'],
        [14, 15, 1.3, 5.1, 'idle', ''],
        [0, 11, 5.1, 22.8, 'dit', 'D · DiT (12 GPUs)'],
        [12, 15, 5.1, 10.6, 'vae', 'C (4 GPUs)'],
        [12, 15, 10.6, 17.8, 'dit', 'A · DiT'],
        [12, 15, 17.8, 22.8, 'idle', ''],
        [0, 9, 22.8, 31.4, 'dit', 'C · DiT (10 GPUs)'],
        [10, 15, 22.8, 30.2, 'dit', 'B · DiT (6 GPUs)'],
        [10, 15, 30.2, 31.4, 'idle', ''],
      ],
    },
  };

  let curMode = 'arachne';
  let tlAnimId = null;

  function drawGantt(mode, animate = false) {
    const svg = $('#ganttSvg');
    const cfg = TL_MODES[mode];
    const maxT = 60;
    const ox = 64, oy = 18, pw = 876, ph = 310;
    const rowH = ph / 16;
    const X = (t) => ox + (t / maxT) * pw;
    const Y = (g) => oy + g * rowH;

    svg.innerHTML = '';
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'idleHatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6, fill: '#fff1f2' }, pat);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#ef4444', 'stroke-width': 1.5, opacity: 0.7 }, pat);

    // Gridlines
    for (let t = 0; t <= 60; t += 10) {
      el('line', { x1: X(t), y1: oy, x2: X(t), y2: oy + ph, stroke: '#e4e4e7', 'stroke-dasharray': t === 0 ? '' : '3 3' }, svg);
      const tx = el('text', { x: X(t), y: oy + ph + 20, 'text-anchor': 'middle', fill: '#787882', 'font-family': 'IBM Plex Mono', 'font-size': 11 }, svg);
      tx.textContent = `${t}s`;
    }
    const axisLbl = el('text', { x: ox + pw / 2, y: oy + ph + 36, 'text-anchor': 'middle', fill: '#787882', 'font-family': 'IBM Plex Mono', 'font-size': 10.5 }, svg);
    axisLbl.textContent = 'EXECUTION TIME (SHARED 60 s SCALE)';

    // GPU labels & subtle row rules
    for (let g = 0; g < 16; g++) {
      el('line', { x1: ox, y1: Y(g), x2: ox + pw, y2: Y(g), stroke: '#f4f4f5' }, svg);
      if (g % 2 === 0 || g === 15) {
        const lbl = el('text', { x: ox - 10, y: Y(g) + rowH * 0.68, 'text-anchor': 'end', fill: '#787882', 'font-family': 'IBM Plex Mono', 'font-size': 10.5 }, svg);
        lbl.textContent = `GPU ${g}`;
      }
    }
    // Node divider (Node 0 / Node 1)
    el('line', { x1: 12, y1: Y(8), x2: ox + pw, y2: Y(8), stroke: '#cbd5e1', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }, svg);

    const colors = { te: '#6366f1', vae: '#0d9488', dit: '#d9621c' };
    const barEls = [];
    cfg.bars.forEach(([gs, ge, t0, t1, kind, label]) => {
      const x = X(t0), w = Math.max(2, X(t1) - X(t0));
      const y = Y(gs) + 1.5, h = (ge - gs + 1) * rowH - 3;
      const g = el('g', { class: 'bar-anim' }, svg);
      if (kind === 'idle') {
        el('rect', { x, y, width: w, height: h, rx: 3, fill: 'url(#idleHatch)', stroke: '#f87171', 'stroke-width': 0.8 }, g);
      } else {
        el('rect', { x, y, width: w, height: h, rx: 3.5, fill: colors[kind], stroke: '#fff', 'stroke-width': 0.8 }, g);
      }
      if (label && w > 30 && h > 16) {
        const tx = el('text', {
          x: x + w / 2, y: y + h / 2 + 4, 'text-anchor': 'middle',
          fill: kind === 'idle' ? '#b91c1c' : '#fff',
          'font-family': 'IBM Plex Mono', 'font-size': w > 110 ? 11 : 9.5, 'font-weight': 500,
        }, g);
        tx.textContent = label;
      }
      barEls.push({ g, t0 });
    });

    // Makespan marker line
    const msLine = el('line', { x1: X(cfg.makespan), y1: oy - 4, x2: X(cfg.makespan), y2: oy + ph + 2, stroke: '#18181b', 'stroke-width': 2, 'stroke-dasharray': '4 3' }, svg);
    const msTag = el('rect', { x: X(cfg.makespan) - 28, y: oy - 16, width: 56, height: 18, rx: 9, fill: '#18181b' }, svg);
    const msTxt = el('text', { x: X(cfg.makespan), y: oy - 3.5, 'text-anchor': 'middle', fill: '#fff', 'font-family': 'IBM Plex Mono', 'font-size': 10.5, 'font-weight': 600 }, svg);
    msTxt.textContent = `${cfg.makespan.toFixed(1)}s`;

    // Update header metrics
    $('#tlTitle').textContent = cfg.title;
    $('#tlSub').textContent = cfg.sub;
    $('#tlMakespan').textContent = `${cfg.makespan.toFixed(1)} s`;
    const pct = ((1 - cfg.makespan / 58.6) * 100);
    $('#tlGain').textContent = mode === 'static' ? 'baseline' : `−${pct.toFixed(1)}%`;
    $('#tlIdle').textContent = `${cfg.maxIdle.toFixed(1)} s`;

    if (animate && !SHOT) {
      if (tlAnimId) cancelAnimationFrame(tlAnimId);
      const sweep = el('line', { x1: ox, y1: oy, x2: ox, y2: oy + ph, stroke: '#d97224', 'stroke-width': 2 }, svg);
      barEls.forEach(({ g }) => { g.style.opacity = '0.15'; });
      msLine.style.opacity = msTag.style.opacity = msTxt.style.opacity = '0';
      const dur = 1100;
      const start = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const curT = p * cfg.makespan;
        sweep.setAttribute('x1', X(curT)); sweep.setAttribute('x2', X(curT));
        barEls.forEach(({ g, t0 }) => { if (curT >= t0) g.style.opacity = '1'; });
        if (p < 1) {
          tlAnimId = requestAnimationFrame(step);
        } else {
          sweep.remove();
          msLine.style.opacity = msTag.style.opacity = msTxt.style.opacity = '1';
        }
      };
      tlAnimId = requestAnimationFrame(step);
    }
  }

  $$('#timelineDemo .tab').forEach((b) => b.addEventListener('click', () => {
    curMode = b.dataset.mode;
    $$('#timelineDemo .tab').forEach((x) => x.classList.toggle('active', x === b));
    drawGantt(curMode, true);
  }));
  $('#tlReplay').addEventListener('click', () => drawGantt(curMode, true));
  inView($('#timelineDemo'), () => drawGantt(curMode, !SHOT));

  // ------------------------------------------------------------ mechanisms accordion
  const accItems = $$('#mechAcc .acc-item'), panes = $$('.preview-pane');
  accItems.forEach((it) => it.addEventListener('click', () => {
    accItems.forEach((x) => {
      x.classList.toggle('open', x === it);
      $('.acc-pm', x).textContent = x === it ? '−' : '+';
    });
    panes.forEach((p) => p.classList.toggle('show', p.dataset.pane === it.dataset.idx));
  }));

  // Interactive Fig. 5 topology placement
  const TOPO_INFO = {
    unbal: {
      active: [[0, 0], [1, 0], [1, 1], [1, 2]],
      links: [['S0N0', 'L0', true], ['L0', 'SP0', true], ['SP0', 'L1', true], ['SP0', 'L2', true], ['L1', 'S1N1', false], ['L2', 'S1N2', false]],
      cap: 'Asymmetric 1+3 placement funnels all cross-node traffic through NIC 0 on Server 1 — severe PCIe, NIC, and Leaf 0 contention.',
    },
    bal: {
      active: [[0, 0], [0, 1], [1, 2], [1, 3]],
      links: [['S0N0', 'L0', false], ['S0N1', 'L1', false], ['L0', 'SP0', true], ['L1', 'SP1', true], ['SP0', 'L2', false], ['SP1', 'L3', false], ['L2', 'S1N2', false], ['L3', 'S1N3', false]],
      cap: 'Balanced 2+2 relieves NIC hotspots, but mismatched NIC indices (0,1 vs 2,3) still force cross-node traffic up through the Spine.',
    },
    nic: {
      active: [[0, 0], [0, 1], [1, 0], [1, 1]],
      links: [['S0N0', 'L0', false], ['S0N1', 'L1', false], ['L0', 'S1N0', false], ['L1', 'S1N1', false]],
      cap: 'Aligned NIC indices (0,1 on both nodes) keep all traffic on Leaf 0–1 — completely bypassing the Spine switches.',
    },
  };

  function drawTopo(mode) {
    const svg = $('#topoSvg');
    const cfg = TOPO_INFO[mode];
    svg.innerHTML = '';
    const P = {
      SP0: [185, 36], SP1: [375, 36],
      L0: [100, 118], L1: [220, 118], L2: [340, 118], L3: [460, 118],
      S0N0: [52, 224], S0N1: [114, 224], S0N2: [176, 224], S0N3: [238, 224],
      S1N0: [322, 224], S1N1: [384, 224], S1N2: [446, 224], S1N3: [508, 224],
    };
    // Faint fabric lines
    const basePairs = [
      ['SP0', 'L0'], ['SP0', 'L1'], ['SP0', 'L2'], ['SP0', 'L3'],
      ['SP1', 'L0'], ['SP1', 'L1'], ['SP1', 'L2'], ['SP1', 'L3'],
      ['L0', 'S0N0'], ['L1', 'S0N1'], ['L2', 'S0N2'], ['L3', 'S0N3'],
      ['L0', 'S1N0'], ['L1', 'S1N1'], ['L2', 'S1N2'], ['L3', 'S1N3'],
    ];
    basePairs.forEach(([a, b]) => el('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], stroke: '#233146', 'stroke-width': 1.2 }, svg));

    // Active paths
    cfg.links.forEach(([a, b, hot]) => {
      el('line', {
        x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1],
        stroke: hot ? '#f87171' : '#34d399', 'stroke-width': hot ? 2.8 : 2.4,
        'stroke-dasharray': '5 4',
      }, svg).style.animation = 'dash 1.2s linear infinite';
    });

    // Switches
    [['SP0', 'Spine 0'], ['SP1', 'Spine 1']].forEach(([k, lbl]) => {
      const [x, y] = P[k];
      el('rect', { x: x - 48, y: y - 16, width: 96, height: 32, rx: 6, fill: '#172033', stroke: '#334155' }, svg);
      const t = el('text', { x, y: y + 4, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-family': 'IBM Plex Mono', 'font-size': 11 }, svg);
      t.textContent = lbl;
    });
    [['L0', 'Leaf 0'], ['L1', 'Leaf 1'], ['L2', 'Leaf 2'], ['L3', 'Leaf 3']].forEach(([k, lbl]) => {
      const [x, y] = P[k];
      el('rect', { x: x - 36, y: y - 14, width: 72, height: 28, rx: 6, fill: '#172033', stroke: '#475569' }, svg);
      const t = el('text', { x, y: y + 4, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-family': 'IBM Plex Mono', 'font-size': 10.5 }, svg);
      t.textContent = lbl;
    });

    // Server boxes
    el('rect', { x: 18, y: 196, width: 254, height: 92, rx: 8, fill: '#131c2e', stroke: '#334155' }, svg);
    el('rect', { x: 288, y: 196, width: 254, height: 92, rx: 8, fill: '#131c2e', stroke: '#334155' }, svg);
    const s0t = el('text', { x: 145, y: 278, 'text-anchor': 'middle', fill: '#94a3b8', 'font-family': 'IBM Plex Mono', 'font-size': 11 }, svg); s0t.textContent = 'Server 1 (Node A)';
    const s1t = el('text', { x: 415, y: 278, 'text-anchor': 'middle', fill: '#94a3b8', 'font-family': 'IBM Plex Mono', 'font-size': 11 }, svg); s1t.textContent = 'Server 2 (Node B)';

    const isAct = (s, n) => cfg.active.some(([a, b]) => a === s && b === n);
    [[0, ['S0N0', 'S0N1', 'S0N2', 'S0N3']], [1, ['S1N0', 'S1N1', 'S1N2', 'S1N3']]].forEach(([s, keys]) => {
      keys.forEach((k, n) => {
        const [x, y] = P[k];
        const act = isAct(s, n);
        el('rect', {
          x: x - 24, y: y - 16, width: 48, height: 34, rx: 5,
          fill: act ? (mode === 'unbal' && s === 0 ? '#7f1d1d' : '#1d4ed8') : '#1e293b',
          stroke: act ? (mode === 'unbal' && s === 0 ? '#f87171' : '#93c5fd') : '#334155',
          'stroke-width': act ? 1.8 : 1,
        }, svg);
        const nt = el('text', { x, y: y + 1, 'text-anchor': 'middle', fill: act ? '#fff' : '#64748b', 'font-family': 'IBM Plex Mono', 'font-size': 9.5, 'font-weight': 600 }, svg);
        nt.textContent = `NIC ${n}`;
        const gt = el('text', { x, y: y + 12, 'text-anchor': 'middle', fill: act ? '#dbeafe' : '#475569', 'font-family': 'IBM Plex Mono', 'font-size': 8.5 }, svg);
        gt.textContent = `GPU`;
      });
    });
    $('#topoCap').textContent = cfg.cap;
  }
  $$('.t-btn').forEach((b) => b.addEventListener('click', () => {
    $$('.t-btn').forEach((x) => x.classList.toggle('active', x === b));
    drawTopo(b.dataset.topo);
  }));
  drawTopo('nic');

  // ------------------------------------------------------------ Evidence (Evolving Infra 3-card layout)
  const EV_COL = {
    meg: '#d4d0ca', megStroke: '#a8a29e',
    flex: '#8b95a3', flexStroke: '#64748b',
    ara: '#d9621c', araStroke: '#b34d11',
  };

  function niceTicks(rawMax, count = 4) {
    const rough = rawMax / count;
    const pow = Math.pow(10, Math.floor(Math.log10(rough || 1)));
    const f = rough / pow;
    const step = f <= 1 ? pow : f <= 2 ? 2 * pow : f <= 2.5 ? 2.5 * pow : f <= 5 ? 5 * pow : 10 * pow;
    const top = Math.ceil(rawMax / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step * 0.001; v += step) ticks.push(Number(v.toFixed(4)));
    return { step, top, ticks };
  }

  // Vertical grouped SVG bar chart with Evolving Infra callout arrow
  function drawAnnotatedBars(svg, { groups, series, yTicks = null, maxOverride = null, fmtVal, fmtTick, callout = null }) {
    if (!svg) return;
    svg.innerHTML = '';
    const W = 460, H = 250;
    const ox = 46, oy = 26, pw = W - ox - 14, ph = H - oy - 40;
    const allVals = groups.flatMap((g) => g.values);
    const rawMax = Math.max(...allVals);
    const padFactor = callout ? 1.34 : 1.18;
    const auto = niceTicks(maxOverride || rawMax * padFactor, 4);
    const maxY = maxOverride || auto.top;
    const ticks = yTicks || auto.ticks;

    const Y = (v) => oy + ph - (v / maxY) * ph;

    // Arrowhead marker for callout
    const defs = el('defs', {}, svg);
    const mkId = `evArr_${svg.id}`;
    const mk = el('marker', { id: mkId, viewBox: '0 0 8 8', refX: 4, refY: 4, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M1 1 L7 4 L1 7 z', fill: EV_COL.ara }, mk);

    // Subtle horizontal gridlines + y-axis ticks
    ticks.forEach((tk) => {
      if (tk > maxY + 1e-6) return;
      const y = Y(tk);
      if (tk > 0) el('line', { x1: ox, y1: y, x2: ox + pw, y2: y, stroke: '#ece7e1', 'stroke-dasharray': '3 3' }, svg);
      const t = el('text', { x: ox - 8, y: y + 4, 'text-anchor': 'end', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10.5 }, svg);
      t.textContent = fmtTick ? fmtTick(tk) : `${tk}`;
    });

    // Crisp L-shaped axis frame
    el('line', { x1: ox, y1: oy, x2: ox, y2: oy + ph, stroke: '#27272a', 'stroke-width': 1.2 }, svg);
    el('line', { x1: ox, y1: oy + ph, x2: ox + pw, y2: oy + ph, stroke: '#27272a', 'stroke-width': 1.2 }, svg);

    const nG = groups.length;
    const nS = series.length;
    const slotW = pw / nG;
    const gap = nS === 2 ? 7 : 4;
    const barW = Math.min(nS === 2 ? 40 : 30, (slotW * 0.72 - gap * (nS - 1)) / nS);
    const groupW = barW * nS + gap * (nS - 1);

    const barMeta = [];
    groups.forEach((g, gi) => {
      const gx = ox + gi * slotW + (slotW - groupW) / 2;
      const gCenter = ox + gi * slotW + slotW / 2;
      const metas = [];
      g.values.forEach((v, si) => {
        const s = series[si];
        const x = gx + si * (barW + gap);
        const y = Y(v);
        const bh = Math.max(0, oy + ph - y);
        el('rect', {
          x, y, width: barW, height: bh, rx: 1.5,
          fill: s.fill, stroke: s.stroke, 'stroke-width': 0.9,
        }, svg);

        const valTxt = el('text', {
          x: x + barW / 2, y: y - 5, 'text-anchor': 'middle',
          fill: s.highlight ? EV_COL.araStroke : '#3f3f46',
          'font-family': 'Space Grotesk', 'font-size': nS === 2 ? 12 : 10.8,
          'font-weight': s.highlight ? 700 : 500,
        }, svg);
        valTxt.textContent = fmtVal(v);
        metas.push({ x, w: barW, cx: x + barW / 2, y, v });
      });
      barMeta.push(metas);

      // X-axis group label (support 2-line label split by \n)
      const parts = g.label.split('\n');
      parts.forEach((line, li) => {
        const xl = el('text', {
          x: gCenter, y: oy + ph + 17 + li * 13, 'text-anchor': 'middle',
          fill: li === 0 ? '#27272a' : '#6f6c76',
          'font-family': li === 0 ? 'Space Grotesk' : 'IBM Plex Mono',
          'font-size': li === 0 ? 11.5 : 10,
          'font-weight': li === 0 ? 600 : 400,
        }, svg);
        xl.textContent = line;
      });
    });

    // Evolving Infra signature callout arrow + bold delta label
    if (callout && barMeta[callout.groupIdx]) {
      const grpMetas = barMeta[callout.groupIdx];
      const mFrom = grpMetas[callout.fromSeriesIdx];
      const mTo = grpMetas[callout.toSeriesIdx];
      const yTop = Math.min(mFrom.y, mTo.y);
      const yBot = Math.max(mFrom.y, mTo.y);
      const loIdx = Math.min(callout.fromSeriesIdx, callout.toSeriesIdx);
      const hiIdx = Math.max(callout.fromSeriesIdx, callout.toSeriesIdx);
      const midBlocked = grpMetas.slice(loIdx + 1, hiIdx).some((m) => m.y - 18 < yTop + 4);
      const midX = (mFrom.cx + mTo.cx) / 2;

      if (midBlocked || yBot - yTop < 30) {
        // Overhead bracket so callout lines never cross bar value labels
        const topLabelY = Math.min(...grpMetas.slice(loIdx, hiIdx + 1).map((m) => m.y)) - 22;
        const bracketY = Math.max(22, topLabelY);
        el('line', {
          x1: mFrom.cx, y1: bracketY, x2: mTo.cx, y2: bracketY,
          stroke: EV_COL.ara, 'stroke-width': 1.35, 'stroke-dasharray': '3 2.5',
        }, svg);
        [mFrom, mTo].forEach((m) => {
          const tickEnd = m.y - 17;
          if (tickEnd > bracketY + 2) {
            el('line', {
              x1: m.cx, y1: bracketY, x2: m.cx, y2: tickEnd,
              stroke: EV_COL.ara, 'stroke-width': 1.35,
            }, svg);
          } else {
            el('line', {
              x1: m.cx, y1: bracketY, x2: m.cx, y2: bracketY + 5,
              stroke: EV_COL.ara, 'stroke-width': 1.35,
            }, svg);
          }
        });
        const ct = el('text', {
          x: midX, y: Math.max(14, bracketY - 7), 'text-anchor': 'middle',
          fill: EV_COL.ara, 'font-family': 'Space Grotesk',
          'font-size': 14.5, 'font-weight': 700,
        }, svg);
        ct.textContent = callout.label;
      } else {
        // Tall-gap vertical arrow with dashed reference from taller bar edge
        const tallIsFrom = mFrom.y < mTo.y;
        const xRefStart = tallIsFrom ? mFrom.x + mFrom.w : mTo.x;
        const xArr = tallIsFrom ? mTo.cx : mFrom.cx;
        el('line', {
          x1: xRefStart, y1: yTop, x2: xArr, y2: yTop,
          stroke: EV_COL.ara, 'stroke-width': 1.25, 'stroke-dasharray': '3 2.5',
        }, svg);

        const y1 = yTop + 4;
        const y2 = yBot - 19;
        if (y2 > y1 + 8) {
          el('line', {
            x1: xArr, y1, x2: xArr, y2,
            stroke: EV_COL.ara, 'stroke-width': 1.7,
            'marker-start': `url(#${mkId})`, 'marker-end': `url(#${mkId})`,
          }, svg);
        }

        const lblY = Math.max(15, yTop - 22);
        const ct = el('text', {
          x: midX, y: lblY, 'text-anchor': 'middle',
          fill: EV_COL.ara, 'font-family': 'Space Grotesk',
          'font-size': 15, 'font-weight': 700,
        }, svg);
        ct.textContent = callout.label;
      }
    }
  }

  // ------------------------------------------------------------ Card 1: 3-tab whole-system benchmarks
  const EV_SERIES_3 = [
    { name: 'Megatron-LM', fill: EV_COL.meg, stroke: EV_COL.megStroke },
    { name: 'FlexSP', fill: EV_COL.flex, stroke: EV_COL.flexStroke },
    { name: 'Arachne', fill: EV_COL.ara, stroke: EV_COL.araStroke, highlight: true },
  ];

  function renderEvidenceCard1(tab) {
    const svgL = $('#evChartL'), svgR = $('#evChartR');
    if (tab === 'stages') {
      const s = D.stages;
      $('#evWholeMeta').textContent = 'HunyuanVideo-13B · 16 H100 GPUs · 360p (WebVid), 720p (Koala), and 1080p (Lynx)';
      $('#evTitleL').textContent = 'Average iteration time';
      $('#evSubL').textContent = 'Seconds · lower is better';
      $('#evTitleR').textContent = 'Average GPU idle ratio';
      $('#evSubR').textContent = 'Percent of step idle · lower is better';

      drawAnnotatedBars(svgL, {
        groups: s.map((st, i) => ({
          label: `${['360p', '720p', '1080p'][i]}\n${['WebVid', 'Koala', 'Lynx'][i]}`,
          values: [st.times['Megatron-LM'], st.times.FlexSP, st.times.Arachne],
        })),
        series: EV_SERIES_3,
        fmtVal: (v) => v.toFixed(1),
        fmtTick: (v) => `${v}s`,
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `${s[2].speedups['Megatron-LM'].toFixed(2)}×` },
      });

      const redPct = Math.round(((s[2].idle['Megatron-LM'] - s[2].idle.Arachne) / s[2].idle['Megatron-LM']) * 100);
      drawAnnotatedBars(svgR, {
        groups: s.map((st, i) => ({
          label: `${['360p', '720p', '1080p'][i]}\n${['WebVid', 'Koala', 'Lynx'][i]}`,
          values: [st.idle['Megatron-LM'], st.idle.FlexSP, st.idle.Arachne],
        })),
        series: EV_SERIES_3,
        yTicks: [0, 20, 40, 60],
        maxOverride: 62,
        fmtVal: (v) => `${v.toFixed(1)}%`,
        fmtTick: (v) => `${v}%`,
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `−${redPct}%` },
      });

      $('#evWholeTake').innerHTML = `At <b>1080p (Lynx)</b>, Arachne cuts average iteration time from 44.29 s to <b>26.80 s</b> — <b>1.65×</b> faster than Megatron-LM, <b>1.59×</b> faster than DeepSpeed, and <b>1.35×</b> faster than FlexSP — while dropping GPU idle ratio from 47.0% to <b>8.1%</b>.`;
    } else if (tab === 'scale') {
      const m = D.scalability.model.groups;
      const f = D.scalability.frames.groups;
      $('#evWholeMeta').textContent = '720p · 16 H100 GPUs · Wan2.1 (1.3B) → HunyuanVideo (13B) and 53f → 105f max frame windows';
      $('#evTitleL').textContent = 'Model size scalability';
      $('#evSubL').textContent = 'Frames / GPU / s · higher is better';
      $('#evTitleR').textContent = 'Workload heterogeneity';
      $('#evSubR').textContent = 'Frames / GPU / s · higher is better';

      drawAnnotatedBars(svgL, {
        groups: m.map((g, i) => ({
          label: `${['Wan2.1', 'CogVideoX', 'Hunyuan'][i]}\n${['1.3B', '5B', '13B'][i]}`,
          values: [g.throughput['Megatron-LM'], g.throughput.FlexSP, g.throughput.Arachne],
        })),
        series: EV_SERIES_3,
        fmtVal: (v) => v.toFixed(2),
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `${m[2].speedups['Megatron-LM'].toFixed(2)}×` },
      });

      drawAnnotatedBars(svgR, {
        groups: f.map((g) => ({
          label: g.label.replace(' frames', 'f\nmax len'),
          values: [g.throughput['Megatron-LM'], g.throughput.FlexSP, g.throughput.Arachne],
        })),
        series: EV_SERIES_3,
        fmtVal: (v) => v.toFixed(2),
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `${f[2].speedups['Megatron-LM'].toFixed(2)}×` },
      });

      $('#evWholeTake').innerHTML = `Speedups grow precisely where T2V training gets harder: from <b>1.35×</b> (1.3B) to <b>1.43×</b> (13B) across model sizes, and from <b>1.21×</b> (53f) to <b>1.35×</b> (105f) as frame duration skew widens.`;
    } else {
      const c = D.scalability.cluster.groups;
      $('#evWholeMeta').textContent = 'HunyuanVideo-13B · 720p · 2, 4, and 8 nodes (16, 32, and 64 H100 GPUs)';
      $('#evTitleL').textContent = 'Per-GPU throughput';
      $('#evSubL').textContent = 'Frames / GPU / s · higher is better';
      $('#evTitleR').textContent = 'Total cluster throughput';
      $('#evSubR').textContent = 'Aggregate frames / s · higher is better';

      drawAnnotatedBars(svgL, {
        groups: c.map((g) => ({
          label: `${g.gpus} GPUs\n${g.gpus / 8} nodes`,
          values: [g.throughput['Megatron-LM'], g.throughput.FlexSP, g.throughput.Arachne],
        })),
        series: EV_SERIES_3,
        fmtVal: (v) => v.toFixed(2),
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `${c[2].speedups['Megatron-LM'].toFixed(2)}×` },
      });

      drawAnnotatedBars(svgR, {
        groups: c.map((g) => ({
          label: `${g.gpus} GPUs\n${g.gpus / 8} nodes`,
          values: [g.throughput['Megatron-LM'] * g.gpus, g.throughput.FlexSP * g.gpus, g.throughput.Arachne * g.gpus],
        })),
        series: EV_SERIES_3,
        fmtVal: (v) => v.toFixed(1),
        callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 2, label: `${c[2].speedups['Megatron-LM'].toFixed(2)}×` },
      });

      $('#evWholeTake').innerHTML = `Across <b>16 to 64 H100 GPUs</b>, Arachne sustains <b>1.37×–1.43×</b> higher throughput than Megatron-LM (<b>1.40×</b> over DeepSpeed at 32–64 GPUs and <b>1.22×–1.26×</b> over FlexSP) — reaching <b>43.6 frames/s</b> at 64 GPUs.`;
    }
  }
  $$('#evWhole .ev-tab').forEach((b) => b.addEventListener('click', () => {
    $$('#evWhole .ev-tab').forEach((x) => x.classList.toggle('active', x === b));
    renderEvidenceCard1(b.dataset.evtab);
  }));
  renderEvidenceCard1('stages');

  // ------------------------------------------------------------ Card 2: 50-iter replay + 16-GPU snapshot strip
  function renderGpuStrip(container, sysName) {
    const d = D.balance[sysName];
    const min = 2400, max = 6800;
    container.innerHTML = d.tflops.map((v, i) => {
      const t = Math.max(0, Math.min(1, (v - min) / (max - min)));
      let bg, fg;
      if (sysName === 'Arachne') {
        bg = '#f4c7a8'; fg = '#7c2d12';
        if (v > 4520) { bg = '#df732d'; fg = '#fff'; }
        else if (v > 4400) { bg = '#e99156'; fg = '#431407'; }
      } else {
        // Light neutral -> dark charcoal on bottleneck ranks
        if (t > 0.78) { bg = '#27272a'; fg = '#fafafa'; }
        else if (t > 0.55) { bg = '#71717a'; fg = '#fafafa'; }
        else if (t > 0.25) { bg = '#d4d0ca'; fg = '#27272a'; }
        else { bg = '#efece7'; fg = '#52525b'; }
      }
      return `<div class="gpu-tile" style="background:${bg};color:${fg}" title="Rank ${i}: ${v.toFixed(1)} TFLOPS">${(v / 1000).toFixed(1)}</div>`;
    }).join('');
  }

  (function initBalanceReplay() {
    renderGpuStrip($('#gpuStripMeg'), 'Megatron-LM');
    renderGpuStrip($('#gpuStripAra'), 'Arachne');

    const d = D.cvStability;
    const total = d.iterations.length;
    const splitIdx = d.phases[0].count; // 22
    const maxCV = 0.88;
    // Start at idx 13 (Iter 14, 720p): 0.354 / 0.139 / 0.025
    let idx = 13;
    let playing = !SHOT;
    let timer = null;

    const btnToggle = $('#repToggle');
    const phaseBtns = $$('.rep-phase');
    const fill = $('#repFill');
    const lbl = $('#repIterLbl');
    const meters = $('#cvMeters');

    const rows = [
      { key: 'Megatron-LM', label: 'Megatron-LM', color: '#a8a29e', ours: false },
      { key: 'FlexSP', label: 'FlexSP', color: '#788496', ours: false },
      { key: 'Arachne', label: 'Arachne', color: EV_COL.ara, ours: true },
    ];

    function paint() {
      const iterNum = d.iterations[idx];
      const phaseName = idx < splitIdx ? '720P · KOALA' : '1080P · LYNX';
      lbl.textContent = `ITERATION ${iterNum} / ${total} · ${phaseName}`;
      fill.style.width = `${((idx + 1) / total) * 100}%`;
      phaseBtns.forEach((b) => {
        const isFirst = b.dataset.start === '0';
        b.classList.toggle('active', isFirst ? idx < splitIdx : idx >= splitIdx);
      });
      meters.innerHTML = rows.map((r) => {
        const v = d.series[r.key][idx];
        const w = Math.min(100, (v / maxCV) * 100);
        return `
          <div class="cv-m-row ${r.ours ? 'ours' : ''}">
            <span class="cv-m-name">${r.label}</span>
            <div class="cv-m-track"><div class="cv-m-fill" style="width:${w.toFixed(1)}%;background:${r.color}"></div></div>
            <span class="cv-m-val">${v.toFixed(3)}</span>
          </div>`;
      }).join('');
      btnToggle.textContent = playing ? 'Pause' : 'Play';
    }

    function start() {
      if (timer) clearInterval(timer);
      playing = true;
      timer = setInterval(() => { idx = (idx + 1) % total; paint(); }, 320);
      paint();
    }
    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
      playing = false;
      paint();
    }

    btnToggle.addEventListener('click', () => (playing ? stop() : start()));
    phaseBtns.forEach((b) => b.addEventListener('click', () => {
      idx = Number(b.dataset.start);
      paint();
    }));

    paint();
    if (!SHOT) start();
  })();

  // ------------------------------------------------------------ Card 2 drawer b: Per-rank TFLOPS balance (Fig. 10)
  function drawBalance(sysName) {
    const d = D.balance[sysName];
    const svg = $('#balSvg');
    svg.innerHTML = '';
    const ox = 46, oy = 18, pw = 460, ph = 180;
    const maxY = 7200;
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'gapHatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6, fill: 'rgba(217,98,28,.07)' }, pat);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#dc2626', 'stroke-width': 1.1, opacity: 0.55 }, pat);

    const Y = (v) => oy + ph - (v / maxY) * ph;
    [0, 2000, 4000, 6000].forEach((tk) => {
      el('line', { x1: ox, y1: Y(tk), x2: ox + pw, y2: Y(tk), stroke: '#ece7e1' }, svg);
      const t = el('text', { x: ox - 6, y: Y(tk) + 3.5, 'text-anchor': 'end', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      t.textContent = tk === 0 ? '0' : `${tk / 1000}k`;
    });

    const barCol = sysName === 'Arachne' ? EV_COL.ara : sysName === 'FlexSP' ? EV_COL.flex : '#78716c';
    const bw = (pw / 16) * 0.76, step = pw / 16;
    d.tflops.forEach((v, i) => {
      const x = ox + i * step + (step - bw) / 2;
      el('rect', { x, y: Y(v), width: bw, height: oy + ph - Y(v), rx: 1.5, fill: barCol }, svg);
      if (d.bottleneck > v) {
        el('rect', { x, y: Y(d.bottleneck), width: bw, height: Y(v) - Y(d.bottleneck), fill: 'url(#gapHatch)', stroke: '#f87171', 'stroke-width': 0.5 }, svg);
      }
      if (i % 5 === 0 || i === 15) {
        const tx = el('text', { x: x + bw / 2, y: oy + ph + 15, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
        tx.textContent = i;
      }
    });
    el('line', { x1: ox, y1: Y(d.bottleneck), x2: ox + pw, y2: Y(d.bottleneck), stroke: '#dc2626', 'stroke-width': 1.4, 'stroke-dasharray': '5 3' }, svg);
    const bt = el('text', { x: ox + pw - 4, y: Y(d.bottleneck) - 5, 'text-anchor': 'end', fill: '#dc2626', 'font-family': 'IBM Plex Mono', 'font-size': 10, 'font-weight': 600 }, svg);
    bt.textContent = `Bottleneck Rank ${d.bottleneckRank}: ${d.bottleneck.toFixed(1)} TFLOPS`;

    const xl = el('text', { x: ox + pw / 2, y: oy + ph + 31, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
    xl.textContent = 'RANK ID';

    $('#balStats').innerHTML = `<span>CV: <b class="${sysName === 'Arachne' ? 'acc-b' : ''}">${d.cv.toFixed(3)}</b></span><span>Max/Min: <b>${d.maxMin.toFixed(2)}×</b></span><span>Bottleneck: <b>${d.bottleneck.toFixed(0)} TFLOPS</b></span>`;
  }
  $$('#balTabs .m-tab').forEach((b) => b.addEventListener('click', () => {
    $$('#balTabs .m-tab').forEach((x) => x.classList.toggle('active', x === b));
    drawBalance(b.dataset.sys);
  }));
  drawBalance('Arachne');

  // ------------------------------------------------------------ Card 2 drawer a: 50-iter CV stability (Fig. 11)
  function drawCV() {
    const d = D.cvStability;
    const svg = $('#cvSvg');
    const ox = 42, oy = 16, pw = 464, ph = 176;
    const n = d.iterations.length;
    const maxY = Math.ceil(Math.max(...d.series['Megatron-LM']) * 10) / 10 + 0.05;
    const X = (i) => ox + (i / (n - 1)) * pw;
    const Y = (v) => oy + ph - (v / maxY) * ph;

    [0, 0.2, 0.4, 0.6, 0.8].filter((v) => v <= maxY).forEach((tk) => {
      el('line', { x1: ox, y1: Y(tk), x2: ox + pw, y2: Y(tk), stroke: '#ece7e1' }, svg);
      const t = el('text', { x: ox - 6, y: Y(tk) + 3.5, 'text-anchor': 'end', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      t.textContent = tk.toFixed(1);
    });
    const pSplit = d.phases[0].count;
    el('line', { x1: X(pSplit - 0.5), y1: oy, x2: X(pSplit - 0.5), y2: oy + ph, stroke: '#cbd5e1', 'stroke-dasharray': '3 3' }, svg);
    const p1 = el('text', { x: X(pSplit / 2), y: oy + 12, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 9.5 }, svg); p1.textContent = '720p';
    const p2 = el('text', { x: X(pSplit + (n - pSplit) / 2), y: oy + 12, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 9.5 }, svg); p2.textContent = '1080p';

    [1, 10, 20, 30, 40, n].forEach((it) => {
      const t = el('text', { x: X(it - 1), y: oy + ph + 15, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      t.textContent = it;
    });
    const xl = el('text', { x: ox + pw / 2, y: oy + ph + 31, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
    xl.textContent = 'CONSECUTIVE TRAINING ITERATIONS';

    [
      { name: 'Megatron-LM', stroke: '#a8a29e', dash: '2 3', w: 1.7 },
      { name: 'FlexSP', stroke: '#64748b', dash: '5 3', w: 1.7 },
      { name: 'Arachne', stroke: EV_COL.ara, dash: '', w: 2.5 },
    ].forEach((s) => {
      const pts = d.series[s.name].map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
      el('polyline', { points: pts, fill: 'none', stroke: s.stroke, 'stroke-width': s.w, 'stroke-dasharray': s.dash, 'stroke-linejoin': 'round' }, svg);
    });
    $('#cvStats').innerHTML = `<span>Mean CV:</span><span><i class="sw sw-meg" style="width:10px;height:7px;margin-right:4px"></i>Megatron <b>${d.means['Megatron-LM'].toFixed(3)}</b></span><span><i class="sw sw-flex" style="width:10px;height:7px;margin-right:4px"></i>FlexSP <b>${d.means.FlexSP.toFixed(3)}</b></span><span><i class="sw sw-ara" style="width:10px;height:7px;margin-right:4px"></i>Arachne <b class="acc-b">${d.means.Arachne.toFixed(3)}</b></span>`;
  }
  drawCV();

  // ------------------------------------------------------------ Card 3: Attribution & mapper ablation
  function renderAttribution() {
    const abl = D.ablation;
    const full = abl.find((r) => r.method === 'Arachne');
    const noMap = abl.find((r) => r.method === 'w/o Mapper');
    const pctSaved = Math.round(((noMap.s3 - full.s3) / noMap.s3) * 100);

    drawAnnotatedBars($('#evMapperSvg'), {
      groups: [
        { label: '360p\nWebVid', values: [noMap.s1, full.s1] },
        { label: '720p\nKoala', values: [noMap.s2, full.s2] },
        { label: '1080p\nLynx', values: [noMap.s3, full.s3] },
      ],
      series: [
        { name: 'w/o Mapper', fill: EV_COL.meg, stroke: EV_COL.megStroke },
        { name: 'Full Arachne', fill: EV_COL.ara, stroke: EV_COL.araStroke, highlight: true },
      ],
      fmtVal: (v) => v.toFixed(1),
      fmtTick: (v) => `${v}s`,
      callout: { groupIdx: 2, fromSeriesIdx: 0, toSeriesIdx: 1, label: `−${pctSaved}%` },
    });

    // Right normalized horizontal bars (Stage 3 relative to Arachne)
    const normRows = [
      { label: 'Full Arachne', val: full.s3, extra: `${full.s3.toFixed(2)} s`, fill: EV_COL.ara, ours: true },
      { label: 'w/o Inter-cascade locality', val: abl[1].s3, extra: abl[1].s3p, fill: '#c8c3bc' },
      { label: 'w/o Intra-cascade NVLink & NIC', val: abl[2].s3, extra: abl[2].s3p, fill: '#9ca3af' },
      { label: 'w/o Topology mapper', val: noMap.s3, extra: noMap.s3p, fill: '#6b7280' },
    ];
    const maxRatio = noMap.s3 / full.s3;
    $('#attrNormBars').innerHTML = normRows.map((r) => {
      const ratio = r.val / full.s3;
      const pct = (ratio / maxRatio) * 100;
      return `
        <div class="norm-row ${r.ours ? 'ours' : ''}">
          <div class="norm-top">
            <span class="norm-label">${r.label}</span>
            <span class="norm-val">${ratio.toFixed(2)}× <small>${r.extra}</small></span>
          </div>
          <div class="norm-track"><div class="norm-fill" style="width:${pct.toFixed(1)}%;background:${r.fill}"></div></div>
        </div>`;
    }).join('');
  }
  renderAttribution();

  // ------------------------------------------------------------ Card 3 drawer b: Full ablation table (Table III)
  $('#ablTable').innerHTML = `
    <thead><tr><th>Configuration</th><th>360p<span>WebVid</span></th><th>720p<span>Koala</span></th><th>1080p<span>Lynx</span></th></tr></thead>
    <tbody>
      ${D.ablation.map((r) => `
        <tr class="${r.hl ? 'hl' : ''}">
          <td>${r.method}</td>
          <td>${r.s1.toFixed(2)}s${r.s1p ? `<small>${r.s1p}</small>` : ''}</td>
          <td>${r.s2.toFixed(2)}s${r.s2p ? `<small>${r.s2p}</small>` : ''}</td>
          <td>${r.s3.toFixed(2)}s${r.s3p ? `<small>${r.s3p}</small>` : ''}</td>
        </tr>`).join('')}
    </tbody>`;

  // ------------------------------------------------------------ Card 3 drawer a: Planner Overhead (Fig. 12) & Anytime GA (Fig. 13b)
  function drawPlan(view) {
    const svg = $('#planSvg');
    svg.innerHTML = '';
    const ox = 46, oy = 18, pw = 460, ph = 184;

    if (view === 'overhead') {
      const p = D.planning;
      $('#planTitle').textContent = 'Planning vs training time (16–64 GPUs)';
      $('#planSub').textContent = 'Host CPU look-ahead hides raw planning latency';
      $('#planNote').textContent = 'Because extra cluster nodes also contribute host CPU cores, look-ahead prefetching masks the raw planning time completely (amortized ≈ 0 s across 16–64 GPUs).';
      const maxY = 160;
      const X = (i) => ox + (i / (p.gpus.length - 1)) * pw;
      const Y = (v) => oy + ph - (v / maxY) * ph;
      [0, 50, 100, 150].forEach((tk) => {
        el('line', { x1: ox, y1: Y(tk), x2: ox + pw, y2: Y(tk), stroke: '#ece7e1' }, svg);
        const t = el('text', { x: ox - 6, y: Y(tk) + 3.5, 'text-anchor': 'end', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
        t.textContent = `${tk}s`;
      });
      p.gpus.forEach((g, i) => {
        const t = el('text', { x: X(i), y: oy + ph + 16, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
        t.textContent = g;
      });
      const xl = el('text', { x: ox + pw / 2, y: oy + ph + 32, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      xl.textContent = '#GPUS';

      const series = [
        { arr: p.plan, color: EV_COL.ara, label: 'Raw Planning' },
        { arr: p.train, color: '#3f3f46', label: 'Training Makespan' },
        { arr: p.amortized, color: '#0d9488', label: 'Amortized (0s)' },
      ];
      series.forEach((s) => {
        const pts = s.arr.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
        el('polyline', { points: pts, fill: 'none', stroke: s.color, 'stroke-width': 2.2 }, svg);
        s.arr.forEach((v, i) => el('circle', { cx: X(i), cy: Y(v), r: 3.5, fill: '#fff', stroke: s.color, 'stroke-width': 1.8 }, svg));
      });
      let lx = ox + 8;
      series.forEach((s) => {
        el('line', { x1: lx, y1: oy + 6, x2: lx + 14, y2: oy + 6, stroke: s.color, 'stroke-width': 2.4 }, svg);
        const t = el('text', { x: lx + 18, y: oy + 10, fill: '#52525b', 'font-family': 'Space Grotesk', 'font-size': 11 }, svg);
        t.textContent = s.label;
        lx += s.label.length * 6.8 + 34;
      });
    } else {
      const a = D.anytime;
      $('#planTitle').textContent = 'Anytime GA convergence (32 GPUs, 16 cascades)';
      $('#planSub').textContent = 'Median best makespan vs. 600 s exact-solver reference';
      $('#planNote').textContent = `Reaches 90% of a 10-minute exact solver (${a.bestKnown.toFixed(2)} s) after ~${a.hit.gen} generations (${a.hit.timeSec.toFixed(1)} s) — fast enough to run completely hidden behind the previous GPU step.`;
      const minY = 32, maxY = 44;
      const X = (g) => ox + (g / a.maxGen) * pw;
      const Y = (v) => oy + ph - ((v - minY) / (maxY - minY)) * ph;
      [32, 36, 40, 44].forEach((tk) => {
        el('line', { x1: ox, y1: Y(tk), x2: ox + pw, y2: Y(tk), stroke: '#ece7e1' }, svg);
        const t = el('text', { x: ox - 6, y: Y(tk) + 3.5, 'text-anchor': 'end', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
        t.textContent = `${tk}s`;
      });
      [0, 30, 60, 90, 120, 150].forEach((g) => {
        const t = el('text', { x: X(g), y: oy + ph + 16, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
        t.textContent = g;
      });
      const xl = el('text', { x: ox + pw / 2, y: oy + ph + 32, 'text-anchor': 'middle', fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      xl.textContent = 'PLANNING BUDGET (GENERATION)';

      el('line', { x1: ox, y1: Y(a.bestKnown), x2: ox + pw, y2: Y(a.bestKnown), stroke: '#18181b', 'stroke-width': 1.6, 'stroke-dasharray': '5 3' }, svg);
      const refT = el('text', { x: ox + pw - 4, y: Y(a.bestKnown) - 5, 'text-anchor': 'end', fill: '#18181b', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      refT.textContent = `Best Known (600 s solver): ${a.bestKnown.toFixed(2)} s`;

      const pts = a.gens.map((g, i) => `${X(g).toFixed(1)},${Y(Math.min(maxY, a.median[i])).toFixed(1)}`).join(' ');
      el('polyline', { points: pts, fill: 'none', stroke: EV_COL.ara, 'stroke-width': 2.4 }, svg);
      el('line', { x1: X(a.hit.gen), y1: oy, x2: X(a.hit.gen), y2: oy + ph, stroke: '#94a3b8', 'stroke-dasharray': '3 3' }, svg);
      el('circle', { cx: X(a.hit.gen), cy: Y(a.hit.makespan), r: 4.5, fill: '#18181b' }, svg);
      el('rect', { x: X(a.hit.gen) + 12, y: Y(a.hit.makespan) - 42, width: 178, height: 34, rx: 6, fill: '#fff', stroke: '#cbd5e1' }, svg);
      const ht1 = el('text', { x: X(a.hit.gen) + 20, y: Y(a.hit.makespan) - 27, fill: '#18181b', 'font-family': 'Space Grotesk', 'font-size': 11, 'font-weight': 600 }, svg);
      ht1.textContent = `90% of Best Known`;
      const ht2 = el('text', { x: X(a.hit.gen) + 20, y: Y(a.hit.makespan) - 14, fill: '#52525b', 'font-family': 'IBM Plex Mono', 'font-size': 10 }, svg);
      ht2.textContent = `≈ ${a.hit.gen} gens · ≈ ${a.hit.timeSec.toFixed(1)} s`;
    }
  }
  $$('#planTabs .m-tab').forEach((b) => b.addEventListener('click', () => {
    $$('#planTabs .m-tab').forEach((x) => x.classList.toggle('active', x === b));
    drawPlan(b.dataset.pv);
  }));
  drawPlan('overhead');

  // ------------------------------------------------------------ dynamic parallelism 3-state micro-animation
  const dpCtrl = (function initDpExplainer() {
    const card = $('#dpExplainer');
    const svg = $('#dpSvg');
    if (!card || !svg) return null;

    const DP_MODES = [
      {
        title: 'Static parallelism — fixed GPU groups (2 + 2)',
        sub: 'GPUs are split evenly before the step starts. Short clip S finishes early and leaves G0–G1 idle until long clip L completes.',
        badge: 'Fixed SP=2 / SP=2 · 44% GPU idle',
        makespan: 48,
        speedLbl: '1.00×',
        groups: [
          { g0: 0, g1: 1, label: 'SP=2', accent: false },
          { g0: 2, g1: 3, label: 'SP=2', accent: false },
        ],
        bars: [
          [0, 1, 0, 2, 'vae', 'S'],
          [0, 1, 2, 6, 'dit', 'S'],
          [0, 1, 6, 48, 'idle', 'G0–G1 idle (waiting at sync barrier)'],
          [2, 3, 0, 6, 'vae', 'L'],
          [2, 3, 6, 48, 'dit', 'Long clip L · DiT (2 GPUs)'],
        ],
        resize: null,
      },
      {
        title: 'Sample-level dynamic parallelism — per-clip SP (1 + 3)',
        sub: 'Parallelism adapts to each clip (1 GPU for S, 3 GPUs for L), cutting step time—but each clip stays locked to its GPU group until the end.',
        badge: 'Per-clip SP (1 / 3) · G0 still idle',
        makespan: 34,
        speedLbl: '0.71×',
        groups: [
          { g0: 0, g1: 0, label: 'SP=1', accent: false },
          { g0: 1, g1: 3, label: 'SP=3', accent: true },
        ],
        bars: [
          [0, 0, 0, 4, 'vae', 'S'],
          [0, 0, 4, 12, 'dit', 'S · 1 GPU'],
          [0, 0, 12, 34, 'idle', 'G0 idle (cannot join L)'],
          [1, 3, 0, 4, 'vae', 'L'],
          [1, 3, 4, 34, 'dit', 'Long clip L · DiT (3 GPUs)'],
        ],
        resize: null,
      },
      {
        title: 'Cascade-level dynamic — per stage (2 → 4)',
        sub: 'Parallelism changes mid-step: Short S and Long L·VAE run side-by-side (2 + 2), then L·DiT dynamically expands onto all 4 GPUs (SP=2 → SP=4).',
        badge: 'L expands SP=2 → SP=4 · 0% idle',
        makespan: 27,
        speedLbl: '0.56×',
        groups: [
          { g0: 0, g1: 1, label: 'SP=2', accent: false },
          { g0: 2, g1: 3, label: 'SP=2', accent: false },
        ],
        bars: [
          [0, 1, 0, 2, 'vae', 'S'],
          [0, 1, 2, 6, 'dit', 'S'],
          [2, 3, 0, 6, 'vae', 'L · VAE'],
          [0, 3, 6, 27, 'dit', 'Long clip L · DiT (4 GPUs · SP=4)'],
        ],
        resize: { t: 6, fromG0: 2, fromG1: 3, toG0: 0, toG1: 3, label: 'SP: 2 → 4' },
      },
    ];

    const maxT = 50;
    const ox = 112, oy = 22, pw = 786, ph = 132;
    const rowH = ph / 4;
    const X = (t) => ox + (t / maxT) * pw;
    const Y = (g) => oy + g * rowH;

    let modeIdx = 2;
    let autoCycle = !SHOT;
    let hovered = false;
    let visible = SHOT;
    let rafId = null;
    let holdTimer = null;

    const tabs = $$('.dp-tab', card);
    const autoBtn = $('#dpAutoBtn');
    const closeBtn = $('#dpCloseBtn');
    const titleEl = $('#dpTitle');
    const subEl = $('#dpSub');
    const badgeEl = $('#dpBadge');

    function syncAutoBtn() {
      if (!autoBtn) return;
      autoBtn.setAttribute('aria-pressed', String(autoCycle));
      autoBtn.textContent = autoCycle ? 'Auto' : 'Paused';
    }

    function stopTimers() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    }

    function renderDp(idx, animate = false) {
      stopTimers();
      modeIdx = idx;
      const cfg = DP_MODES[idx];

      tabs.forEach((b) => b.classList.toggle('active', +b.dataset.dp === idx));
      titleEl.textContent = cfg.title;
      subEl.textContent = cfg.sub;
      badgeEl.textContent = cfg.badge;

      svg.innerHTML = '';
      const defs = el('defs', {}, svg);
      const pat = el('pattern', { id: 'dpSlotDot', width: 7, height: 7, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 7, height: 7, fill: '#f6f3ef' }, pat);
      el('circle', { cx: 3.5, cy: 3.5, r: 0.95, fill: '#c9c2b9' }, pat);

      for (let i = 0; i <= 5; i++) {
        const t = i * 10;
        el('line', {
          x1: X(t), y1: oy, x2: X(t), y2: oy + ph,
          stroke: i === 0 ? '#d7d2cc' : '#ede8e2',
          'stroke-dasharray': i === 0 ? '' : '3 3',
        }, svg);
      }

      for (let g = 0; g < 4; g++) {
        el('line', { x1: ox, y1: Y(g), x2: ox + pw, y2: Y(g), stroke: '#f3efe9' }, svg);
        const lbl = el('text', {
          x: ox - 12, y: Y(g) + rowH * 0.62, 'text-anchor': 'end',
          fill: '#6f6c76', 'font-family': 'IBM Plex Mono', 'font-size': 11, 'font-weight': 500,
        }, svg);
        lbl.textContent = `G${g}`;
      }
      el('line', { x1: ox, y1: oy + ph, x2: ox + pw, y2: oy + ph, stroke: '#e6e0d9' }, svg);

      cfg.groups.forEach((grp) => {
        const y0 = Y(grp.g0) + 5;
        const y1 = Y(grp.g1 + 1) - 5;
        const ym = (y0 + y1) / 2;
        const col = grp.accent ? '#d9621c' : '#9c948b';
        el('path', {
          d: `M 64 ${y0} H 57 V ${y1} H 64`,
          fill: 'none', stroke: col, 'stroke-width': 1.5, 'stroke-linecap': 'round',
        }, svg);
        const gt = el('text', {
          x: 50, y: ym + 4, 'text-anchor': 'end',
          fill: grp.accent ? '#b34d11' : '#56545d',
          'font-family': 'IBM Plex Mono', 'font-size': 10.5, 'font-weight': 600,
        }, svg);
        gt.textContent = grp.label;
      });

      const colors = { vae: '#0d9488', dit: '#d9621c' };
      const barNodes = [];
      cfg.bars.forEach(([g0, g1, t0, t1, kind, label]) => {
        const x = X(t0), w = Math.max(4, X(t1) - X(t0));
        const y = Y(g0) + 3, h = (g1 - g0 + 1) * rowH - 6;
        const g = el('g', {}, svg);
        if (kind === 'idle') {
          el('rect', {
            x, y, width: w, height: h, rx: 4,
            fill: 'url(#dpSlotDot)', stroke: '#c6bfb6', 'stroke-width': 1, 'stroke-dasharray': '4 3',
          }, g);
        } else {
          el('rect', {
            x, y, width: w, height: h, rx: 4.5,
            fill: colors[kind], stroke: '#fff', 'stroke-width': 1.2,
          }, g);
        }
        if (label && w > 24) {
          const tx = el('text', {
            x: x + w / 2, y: y + h / 2 + 4, 'text-anchor': 'middle',
            fill: kind === 'idle' ? '#7c7670' : '#fff',
            'font-family': 'IBM Plex Mono', 'font-size': w > 120 ? 11 : 10, 'font-weight': kind === 'idle' ? 500 : 600,
          }, g);
          tx.textContent = label;
        }
        barNodes.push({ g, t0 });
      });

      let resizeG = null;
      if (cfg.resize) {
        const r = cfg.resize;
        const rx = X(r.t);
        const yFromTop = Y(r.fromG0) + 6;
        const yToTop = Y(r.toG0) + 6;
        resizeG = el('g', {}, svg);
        el('line', {
          x1: rx, y1: oy - 3, x2: rx, y2: oy + ph + 3,
          stroke: '#18181b', 'stroke-width': 1.5, 'stroke-dasharray': '3 3',
        }, resizeG);
        el('path', {
          d: `M ${rx - 1} ${yFromTop} C ${rx - 14} ${(yFromTop + yToTop) / 2}, ${rx - 14} ${yToTop + 10}, ${rx - 1} ${yToTop + 4}`,
          fill: 'none', stroke: '#18181b', 'stroke-width': 1.6,
        }, resizeG);
        el('polygon', {
          points: `${rx - 1},${yToTop + 4} ${rx - 7},${yToTop + 1} ${rx - 6},${yToTop + 8}`,
          fill: '#18181b',
        }, resizeG);
        const pillW = 74;
        el('rect', {
          x: rx - pillW / 2, y: 2, width: pillW, height: 17, rx: 8.5,
          fill: '#f9eae0', stroke: '#d9621c', 'stroke-width': 1,
        }, resizeG);
        const rt = el('text', {
          x: rx, y: 14, 'text-anchor': 'middle',
          fill: '#b34d11', 'font-family': 'IBM Plex Mono', 'font-size': 10, 'font-weight': 600,
        }, resizeG);
        rt.textContent = r.label;
      }

      const msG = el('g', {}, svg);
      const fx = X(cfg.makespan);
      el('line', {
        x1: fx, y1: oy - 4, x2: fx, y2: oy + ph + 4,
        stroke: '#18181b', 'stroke-width': 2, 'stroke-dasharray': '4 3',
      }, msG);
      const tagW = 54;
      const tagX = Math.min(ox + pw - tagW, Math.max(ox, fx - tagW / 2));
      el('rect', { x: tagX, y: 2, width: tagW, height: 17, rx: 8.5, fill: '#18181b' }, msG);
      const ft = el('text', {
        x: tagX + tagW / 2, y: 14, 'text-anchor': 'middle',
        fill: '#fff', 'font-family': 'IBM Plex Mono', 'font-size': 10, 'font-weight': 600,
      }, msG);
      ft.textContent = cfg.speedLbl;

      if (cfg.makespan < 48) {
        const bx = X(48);
        el('line', {
          x1: bx, y1: oy + 2, x2: bx, y2: oy + ph - 2,
          stroke: '#d7d2cc', 'stroke-width': 1.2, 'stroke-dasharray': '2 3',
        }, svg);
        const bt = el('text', {
          x: bx, y: oy + ph + 16, 'text-anchor': 'middle',
          fill: '#9c948b', 'font-family': 'IBM Plex Mono', 'font-size': 9.5,
        }, svg);
        bt.textContent = 'static (1.00×)';
      }

      const axLbl = el('text', {
        x: ox + pw / 2, y: oy + ph + 24, 'text-anchor': 'middle',
        fill: '#787882', 'font-family': 'IBM Plex Mono', 'font-size': 10,
      }, svg);
      axLbl.textContent = 'STEP EXECUTION TIME (SAME 4 GPUS · 1 SHORT CLIP S + 1 LONG CLIP L)';

      if (animate && !SHOT) {
        const sweep = el('line', {
          x1: ox, y1: oy, x2: ox, y2: oy + ph,
          stroke: '#d9621c', 'stroke-width': 2,
        }, svg);
        barNodes.forEach(({ g }) => { g.style.opacity = '0.22'; });
        msG.style.opacity = '0';
        if (resizeG) resizeG.style.opacity = '0.2';

        const dur = 1900;
        const start = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - start) / dur);
          const curT = p * cfg.makespan;
          sweep.setAttribute('x1', X(curT));
          sweep.setAttribute('x2', X(curT));
          barNodes.forEach(({ g, t0 }) => {
            if (curT >= t0) g.style.opacity = '1';
          });
          if (resizeG && curT >= cfg.resize.t) resizeG.style.opacity = '1';
          if (p < 1) {
            rafId = requestAnimationFrame(step);
          } else {
            rafId = null;
            sweep.remove();
            msG.style.opacity = '1';
            if (resizeG) resizeG.style.opacity = '1';
            scheduleNext();
          }
        };
        rafId = requestAnimationFrame(step);
      } else {
        scheduleNext();
      }
    }

    function scheduleNext() {
      if (holdTimer) clearTimeout(holdTimer);
      if (!autoCycle || hovered || !visible || SHOT) return;
      holdTimer = setTimeout(() => {
        if (!autoCycle || hovered || !visible) return;
        renderDp((modeIdx + 1) % DP_MODES.length, true);
      }, 2400);
    }

    tabs.forEach((b) => b.addEventListener('click', () => {
      autoCycle = false;
      syncAutoBtn();
      renderDp(+b.dataset.dp, true);
    }));

    if (autoBtn) {
      autoBtn.addEventListener('click', () => {
        autoCycle = !autoCycle;
        syncAutoBtn();
        if (autoCycle) renderDp((modeIdx + 1) % DP_MODES.length, true);
        else if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      });
    }

    function openDp() {
      card.hidden = false;
      visible = true;
      hovered = false;
      autoCycle = !SHOT;
      syncAutoBtn();
      renderDp(0, !SHOT);
      requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 20 || r.top < 76) {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }

    function closeDp() {
      stopTimers();
      visible = false;
      card.hidden = true;
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', closeDp);
    }

    card.addEventListener('mouseenter', () => {
      hovered = true;
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    });
    card.addEventListener('mouseleave', () => {
      hovered = false;
      if (!card.hidden && autoCycle && !rafId) scheduleNext();
    });

    card.hidden = true;
    visible = false;
    syncAutoBtn();

    if (!SHOT) {
      const dpIO = new IntersectionObserver((es) => {
        if (card.hidden) { visible = false; stopTimers(); return; }
        visible = es[0].isIntersecting;
        if (visible && autoCycle && !rafId && !holdTimer) {
          scheduleNext();
        } else if (!visible) {
          stopTimers();
        }
      }, { threshold: 0.2 });
      dpIO.observe(card);
    }

    return {
      isOpen: () => !card.hidden,
      open: openDp,
      close: closeDp,
      toggle: () => (card.hidden ? openDp() : closeDp()),
    };
  })();

  // ------------------------------------------------------------ inline term popovers
  (function initTermPopovers() {
    const TERMS = {
      dp: {
        title: 'Dynamic Parallelism',
        tag: 'Parallelism',
        body: 'Changing parallel strategies or GPU allocations at runtime as workload demands vary, rather than locking one fixed parallel layout for the entire run.',
        ex: '<b>Static parallelism:</b> fixed GPU split &amp; degree<br><b>Dynamic parallelism:</b> adapts GPUs at runtime',
        hasDemo: true,
      },
      vae: {
        title: '3D VAE (Variational Autoencoder)',
        tag: 'Latent encoder',
        body: 'Compresses raw video frames across both space and time into compact latent tokens before diffusion, cutting compute while preserving motion.',
        ex: 'Raw video pixels → compact 3D latent patches',
      },
      dit: {
        title: 'DiT (Diffusion Transformer)',
        tag: 'Diffusion backbone',
        body: 'The transformer backbone that denoises video latents. Self-attention scales quadratically (O(L²)) with sequence length, dominating step time.',
        ex: '2× longer video → ~4× more attention compute',
      },
      bucketing: {
        title: 'Resolution & Frame Bucketing',
        tag: 'Batching',
        body: 'Groups clips of similar resolution and frame count into the same local batch to avoid padding waste—while different buckets still vary sharply in compute.',
        ex: 'Bucket A: 13f (fast) vs Bucket D: 113f (heavy)',
      },
      dpsp: {
        title: 'DP & SP (Data / Sequence Parallelism)',
        tag: 'Parallelism',
        body: 'Data Parallelism (DP) runs different clips on separate GPU groups; Sequence Parallelism (SP) splits one long clip’s token sequence across GPUs in a group.',
        ex: '16 GPUs = 4 DP groups × 4 SP GPUs each',
      },
      cascade: {
        title: 'Cascades',
        tag: 'Arachne unit',
        body: 'Minimal, self-contained execution stages of a sample (Text Encoder, VAE, or DiT) that each pick their own GPU group, SP degree, and launch time.',
        ex: '1 sample → 3 schedulable cascades (TE → VAE → DiT)',
      },
      makespan: {
        title: 'Makespan (Step Wall Time)',
        tag: 'Metric',
        body: 'Total wall-clock time from when a training iteration starts until the slowest GPU finishes and gradient synchronization completes.',
        ex: 'Shorter makespan = higher training throughput',
      },
      exactcover: {
        title: 'Minimum Exact Cover Sync',
        tag: 'Gradient sync',
        body: 'Under dynamic parallelism, GPUs accumulate different subsets of micro-batches. Arachne picks representative GPUs whose union covers every batch once, All-Reduces them, then broadcasts.',
        ex: '{A, C} + {B, D} = full batch G* (zero double-counting)',
      },
      lynx: {
        title: 'Lynx Dataset',
        tag: 'Internal · 1080p',
        body: 'An internal production-scale text-to-video dataset (~10M clips at 1080p) used for high-resolution training.',
        ex: '360p: WebVid · 720p: Koala-36M<br>1080p: <b>Lynx (internal, ~10M clips)</b>',
      },
    };

    const triggers = $$('.term[data-term]');
    if (!triggers.length) return;

    const pop = document.createElement('div');
    pop.id = 'termPopover';
    pop.className = 'term-pop';
    pop.setAttribute('role', 'tooltip');
    pop.hidden = true;
    document.body.appendChild(pop);

    let activeEl = null;
    let pinned = false;
    let hideTimer = null;

    function clearHide() {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    }

    function positionPop(target) {
      const r = target.getBoundingClientRect();
      const pw = pop.offsetWidth;
      const ph = pop.offsetHeight;
      let left = r.left + r.width / 2 - pw / 2;
      left = Math.max(12, Math.min(window.innerWidth - pw - 12, left));
      let top = r.top - ph - 10;
      if (top < 78) top = r.bottom + 10;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }

    function openPop(target, pin = false) {
      const info = TERMS[target.dataset.term];
      if (!info) return;
      clearHide();
      if (activeEl && activeEl !== target) activeEl.classList.remove('term-open');
      activeEl = target;
      pinned = pin;
      target.classList.add('term-open');
      target.setAttribute('aria-describedby', 'termPopover');

      const actionHtml = info.hasDemo && dpCtrl
        ? `<div class="term-pop-actions"><button type="button" class="term-pop-btn" data-dp-toggle="1">${
            dpCtrl.isOpen() ? 'Hide animated demo ×' : '▸ Animated demo · Static vs. Dynamic'
          }</button></div>`
        : '';

      pop.innerHTML =
        `<div class="term-pop-head"><span class="term-pop-title">${info.title}</span><span class="term-pop-tag">${info.tag}</span></div>` +
        `<p class="term-pop-body">${info.body}</p>` +
        `<p class="term-pop-ex">${info.ex}</p>` +
        actionHtml;

      pop.hidden = false;
      pop.classList.remove('show');
      positionPop(target);
      requestAnimationFrame(() => pop.classList.add('show'));
    }

    function closePop(immediate = false) {
      clearHide();
      const doClose = () => {
        if (activeEl) {
          activeEl.classList.remove('term-open');
          activeEl.removeAttribute('aria-describedby');
          activeEl = null;
        }
        pinned = false;
        pop.classList.remove('show');
        pop.hidden = true;
      };
      if (immediate) doClose();
      else hideTimer = setTimeout(doClose, 220);
    }

    triggers.forEach((t) => {
      t.addEventListener('mouseenter', () => {
        if (!pinned || activeEl === t) openPop(t, pinned && activeEl === t);
      });
      t.addEventListener('mouseleave', () => {
        if (!pinned) closePop(false);
      });
      t.addEventListener('focus', () => openPop(t, false));
      t.addEventListener('blur', () => {
        if (!pinned) closePop(false);
      });
      t.addEventListener('click', (e) => {
        e.stopPropagation();
        if (pinned && activeEl === t) closePop(true);
        else openPop(t, true);
      });
      t.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          if (pinned && activeEl === t) closePop(true);
          else openPop(t, true);
        }
      });
    });

    pop.addEventListener('mouseenter', clearHide);
    pop.addEventListener('mouseleave', () => { if (!pinned) closePop(false); });
    pop.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-dp-toggle]');
      if (btn && dpCtrl) {
        closePop(true);
        dpCtrl.toggle();
      }
    });

    document.addEventListener('click', () => { if (activeEl) closePop(true); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && activeEl) closePop(true); });
    window.addEventListener('scroll', () => { if (activeEl) closePop(true); }, { passive: true });
    window.addEventListener('resize', () => { if (activeEl) positionPop(activeEl); });
  })();

  // ------------------------------------------------------------ BibTeX copy
  $('#copyBib').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText($('#bibText').textContent); e.target.textContent = 'Copied'; }
    catch { e.target.textContent = 'Select & copy'; }
    setTimeout(() => (e.target.textContent = 'Copy'), 1600);
  });
})();
