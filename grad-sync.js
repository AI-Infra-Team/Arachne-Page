/* =========================================================================
   Arachne — Interactive Heterogeneous Gradient Sync Animation
   Empirical data from running build_group_aware_grad_sync_plan across all
   1,513 Arachne genetic YAML schedules (3,441 total analyzed).
   ========================================================================= */
(() => {
  const root = document.getElementById('gradSyncDemo');
  if (!root) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text = null) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== null) n.textContent = text;
    return n;
  };

  const BLOCK_COLORS = {
    A: { bg: '#0d9488', txt: '#fff' },
    B: { bg: '#4774a6', txt: '#fff' },
    C: { bg: '#d9621c', txt: '#fff' },
    D: { bg: '#6366f1', txt: '#fff' }
  };

  const CASES = [
    {
      id: 'exact_reuse',
      tabNum: '01',
      tabTitle: 'Exact Cover + Reuse',
      tabPct: '63.5%',
      shareLabel: '960 / 1,513 schedules (63.5%)',
      yaml: 'hunyuan/720p/105/genetic/schedule_0.yaml',
      title: 'Case 1 · Composite Hetero Ranks → 2-Rep Exact Cover & 100% Subgroup Reuse',
      sub: 'GPUs 0–5 hold {B,D}, GPUs 6–7 hold {D} only, GPUs 8–15 hold {A,C}. Naive AllReduce skews weights (6B vs 8D); Bitmask picks [GPU 0, GPU 8].',
      badge: '|R*|=2 · 1 New Group · 0 Bcast Creates',
      badgeTone: 'green',
      blocks: ['A', 'B', 'C', 'D'],
      // Compact 8-row grouped visual (or exact 16 ranks grouped cleanly in 2 columns of 8!)
      ranks: [
        { r: 0, bs: ['B', 'D'], rep: true, bgrp: 0 },
        { r: 1, bs: ['B', 'D'], rep: false, bgrp: 0 },
        { r: 2, bs: ['B', 'D'], rep: false, bgrp: 0 },
        { r: 3, bs: ['B', 'D'], rep: false, bgrp: 0 },
        { r: 4, bs: ['B', 'D'], rep: false, bgrp: 0 },
        { r: 5, bs: ['B', 'D'], rep: false, bgrp: 0 },
        { r: 6, bs: ['D'],      rep: false, bgrp: 0 },
        { r: 7, bs: ['D'],      rep: false, bgrp: 0 },
        { r: 8, bs: ['A', 'C'], rep: true, bgrp: 1 },
        { r: 9, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 10, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 11, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 12, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 13, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 14, bs: ['A', 'C'], rep: false, bgrp: 1 },
        { r: 15, bs: ['A', 'C'], rep: false, bgrp: 1 }
      ],
      naiveFormula: '8·G_A + 6·G_B + 8·G_C + 8·G_D  (skewed!)',
      exactFormula: 'R0{B,D} + R8{A,C} = G_A+G_B+G_C+G_D = G*',
      maskExpr: '0101 | 1010 = 1111 (Exact Cover)',
      bcastDesc: [
        'Rep 0 → Reused group [0..7] (NVLink)',
        'Rep 8 → Reused group [8..15] (NVLink)'
      ],
      skipPhase1: false,
      durationMs: 8400
    },
    {
      id: 'world_fallback',
      tabNum: '02',
      tabTitle: 'Fragmented + World',
      tabPct: '7.1%',
      shareLabel: '108 / 1,513 schedules (7.1%)',
      yaml: 'hunyuan/720p/129/16/genetic/schedule_11.yaml',
      title: 'Case 2 · Overlapping Ranks Skipped + Zero-Create World Broadcast Fallback',
      sub: 'GPUs 4 & 15 hold {A,C} overlapping both {A,D} and {B,C}. Solver bypasses them, picks [GPU 1, GPU 5], and falls back to world group instead of creating new bcast groups.',
      badge: '|R*|=2 · 0 New Bcast Groups',
      badgeTone: 'indigo',
      blocks: ['A', 'B', 'C', 'D'],
      ranks: [
        { r: 0, bs: ['D'],      rep: false, bgrp: 0 },
        { r: 1, bs: ['A', 'D'], rep: true,  bgrp: 0 },
        { r: 2, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 3, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 4, bs: ['A', 'C'], rep: false, bgrp: 0 },
        { r: 5, bs: ['B', 'C'], rep: true,  bgrp: 1 },
        { r: 6, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 7, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 8, bs: ['D'],      rep: false, bgrp: 0 },
        { r: 9, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 10, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 11, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 12, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 13, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 14, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 15, bs: ['A', 'C'], rep: false, bgrp: 0 }
      ],
      naiveFormula: '8·G_A + 6·G_B + 8·G_C + 8·G_D  (skewed!)',
      exactFormula: 'R1{A,D} + R5{B,C} = G_A+G_B+G_C+G_D = G*',
      maskExpr: '1001 | 0110 = 1111 (Skips {A,C})',
      bcastDesc: [
        'Rep 1 → World fallback (0 new group!)',
        'Rep 5 → Reused [5..7,12..14]'
      ],
      skipPhase1: false,
      durationMs: 8400
    },
    {
      id: 'sparse_idle',
      tabNum: '03',
      tabTitle: 'Sparse 0-DiT Ranks',
      tabPct: '1.9%',
      shareLabel: '28 / 1,513 schedules (1.9%)',
      yaml: 'hunyuan/720p/53/genetic/schedule_47.yaml',
      title: 'Case 3 · VAE-Only GPUs Hold ∅ Gradients → Skip Phase 1, Sync in Phase 2',
      sub: 'GPUs 0–1 ran only VAE cascades (0 DiT gradients!). Naive global AllReduce dilutes & skews gradients (4D vs 8B); Reps [GPU 4, GPU 8] broadcast exact G* to all 16 ranks.',
      badge: '2 Empty Ranks Handled · Exact G*',
      badgeTone: 'amber',
      blocks: ['A', 'B', 'C', 'D'],
      ranks: [
        { r: 0, bs: [],         rep: false, bgrp: 0 },
        { r: 1, bs: [],         rep: false, bgrp: 0 },
        { r: 2, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 3, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 4, bs: ['A', 'D'], rep: true,  bgrp: 0 },
        { r: 5, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 6, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 7, bs: ['A', 'D'], rep: false, bgrp: 0 },
        { r: 8, bs: ['B', 'C'], rep: true,  bgrp: 1 },
        { r: 9, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 10, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 11, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 12, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 13, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 14, bs: ['B', 'C'], rep: false, bgrp: 1 },
        { r: 15, bs: ['B', 'C'], rep: false, bgrp: 1 }
      ],
      naiveFormula: '6·G_A + 8·G_B + 8·G_C + 4·G_D  (2× skew!)',
      exactFormula: 'R4{A,D} + R8{B,C} = G_A+G_B+G_C+G_D = G*',
      maskExpr: '1001 | 0110 = 1111 (∅ skips AR)',
      bcastDesc: [
        'Rep 4 → Broadcasts G* to [0..7] (incl. ∅)',
        'Rep 8 → Reused group [8..15]'
      ],
      skipPhase1: false,
      durationMs: 8400
    },
    {
      id: 'single_rep',
      tabNum: '04',
      tabTitle: 'Single-Rep (0 AR)',
      tabPct: '1.6%',
      shareLabel: '24 / 1,513 schedules (1.6%)',
      yaml: 'hunyuan/720p/129/8/genetic/schedule_13.yaml',
      title: 'Case 4 · Single-Rank Superset Full Cover → Zero AllReduce!',
      sub: 'On high-frame 8-GPU batches, GPUs 2–7 already hold {A,B} = full universe U while GPUs 0–1 hold {A}. |R*|=1 eliminates Phase-1 AllReduce completely.',
      badge: '|R*|=1 · 0 AllReduce · 1 Broadcast',
      badgeTone: 'teal',
      blocks: ['A', 'B'],
      ranks: [
        { r: 0, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 1, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 2, bs: ['A', 'B'], rep: true,  bgrp: 0 },
        { r: 3, bs: ['A', 'B'], rep: false, bgrp: 0 },
        { r: 4, bs: ['A', 'B'], rep: false, bgrp: 0 },
        { r: 5, bs: ['A', 'B'], rep: false, bgrp: 0 },
        { r: 6, bs: ['A', 'B'], rep: false, bgrp: 0 },
        { r: 7, bs: ['A', 'B'], rep: false, bgrp: 0 }
      ],
      naiveFormula: '8·G_A + 6·G_B  (A over-counted!)',
      exactFormula: 'R2{A,B} = G_A + G_B = G*  (No AllReduce!)',
      maskExpr: '11 = 11 (1 Rep covers full U)',
      bcastDesc: [
        'Phase 1 AllReduce: SKIPPED (0 traffic!)',
        'Rep 2 → Single NVLink Broadcast [0..7]'
      ],
      skipPhase1: true,
      durationMs: 7400
    },
    {
      id: 'disjoint_tie',
      tabNum: '05',
      tabTitle: 'Exact vs Overlap',
      tabPct: '26.0%',
      shareLabel: '393 / 1,513 composite-overlap schedules',
      yaml: 'hunyuan/720p/105/genetic/schedule_21.yaml',
      title: 'Case 5 · Why Pairwise-Disjoint Exact Cover Matters on Composite Ranks',
      sub: 'GPUs hold {A}, {C}, {B,D}, and {C,D}. Picking [0,8,14] double-counts D ({B,D}+{C,D}); Exact Cover enforces disjointness and picks [GPU 0, GPU 4, GPU 8] = {A}+{C}+{B,D}.',
      badge: '|R*|=3 · Pairwise Disjoint Check',
      badgeTone: 'navy',
      blocks: ['A', 'B', 'C', 'D'],
      ranks: [
        { r: 0, bs: ['A'],      rep: true,  bgrp: 0 },
        { r: 1, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 2, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 3, bs: ['A'],      rep: false, bgrp: 0 },
        { r: 4, bs: ['C'],      rep: true,  bgrp: 1 },
        { r: 5, bs: ['C'],      rep: false, bgrp: 1 },
        { r: 6, bs: ['C'],      rep: false, bgrp: 1 },
        { r: 7, bs: ['C'],      rep: false, bgrp: 1 },
        { r: 8, bs: ['B', 'D'], rep: true,  bgrp: 2 },
        { r: 9, bs: ['B', 'D'], rep: false, bgrp: 2 },
        { r: 10, bs: ['B', 'D'], rep: false, bgrp: 2 },
        { r: 11, bs: ['B', 'D'], rep: false, bgrp: 2 },
        { r: 12, bs: ['B', 'D'], rep: false, bgrp: 2 },
        { r: 13, bs: ['B', 'D'], rep: false, bgrp: 2 },
        { r: 14, bs: ['C', 'D'], rep: false, bgrp: 1 },
        { r: 15, bs: ['C', 'D'], rep: false, bgrp: 1 }
      ],
      naiveFormula: '4·G_A + 6·G_B + 6·G_C + 8·G_D  (2× skew!)',
      exactFormula: 'R0{A} + R4{C} + R8{B,D} = G* (Skips R14{C,D})',
      maskExpr: '1000 | 0010 | 0101 = 1111 (Disjoint!)',
      bcastDesc: [
        'Rep 0 → [0..3], Rep 4 → [4..7,14..15]',
        'Rep 8 → Reused group [8..13]'
      ],
      skipPhase1: false,
      durationMs: 8400
    }
  ];

  let activeIdx = 0;
  let playing = true;
  let autoCycle = false;
  let progress = 0;
  let lastTs = null;

  const tabWrap = root.querySelector('#gsTabs');
  const svg = root.querySelector('#gsSvg');
  const titleEl = root.querySelector('#gsTitle');
  const subEl = root.querySelector('#gsSub');
  const yamlEl = root.querySelector('#gsYaml');
  const shareEl = root.querySelector('#gsShare');
  const badgeEl = root.querySelector('#gsBadge');
  const phaseEl = root.querySelector('#gsPhase');
  const playBtn = root.querySelector('#gsPlayBtn');
  const replayBtn = root.querySelector('#gsReplayBtn');
  const autoBtn = root.querySelector('#gsAutoBtn');
  const prevBtn = root.querySelector('#gsPrevBtn');
  const nextBtn = root.querySelector('#gsNextBtn');

  tabWrap.innerHTML = CASES.map((c, i) => `
    <button type="button" class="af-tab${i === activeIdx ? ' active' : ''}" data-gs="${i}">
      <span class="af-tab-num mono">${c.tabNum}</span>
      <span class="af-tab-name">${c.tabTitle}</span>
      <span class="af-tab-pct mono">${c.tabPct}</span>
    </button>
  `).join('');

  let dyn = {};

  function buildStage(c) {
    svg.innerHTML = '';

    // Background panels
    // Left panel: Rank x Sample Gradient Matrix (x: 0..456, y: 0..294)
    svg.appendChild(el('rect', { x: 0, y: 0, width: 456, height: 294, rx: 8, fill: '#f7f5f2', stroke: '#e6e0d9', 'stroke-width': 1 }));
    svg.appendChild(el('text', { x: 14, y: 22, class: 'af-node-hdr', fill: '#232328' }, `GPU GRADIENTS (${c.ranks.length} GPUs)`));
    const matStatus = el('text', { x: 442, y: 22, 'text-anchor': 'end', class: 'af-node-hdr', fill: '#d9621c' }, '');
    svg.appendChild(matStatus);

    // Draw ranks in 2 neat columns of up to 8 rows
    const rankRows = [];
    const cols = c.ranks.length > 8 ? 2 : 1;
    const colW = cols === 2 ? 210 : 428;
    const rowH = 30;
    c.ranks.forEach((rk, i) => {
      const col = cols === 2 ? Math.floor(i / 8) : 0;
      const row = cols === 2 ? (i % 8) : i;
      const x = 14 + col * 220;
      const y = 34 + row * (rowH + 2);

      const g = el('g');
      const rect = el('rect', { x, y, width: colW, height: rowH - 2, rx: 5, fill: '#fffdfa', stroke: '#d7d2cc', 'stroke-width': 1.2 });
      g.appendChild(rect);
      const rTxt = el('text', { x: x + 8, y: y + 18, class: 'af-th-sub', fill: '#232328', 'font-weight': 600 }, `GPU ${String(rk.r).padStart(2, '0')}`);
      g.appendChild(rTxt);

      // Sample chips
      if (rk.bs.length === 0) {
        g.appendChild(el('rect', { x: x + 60, y: y + 5, width: 48, height: 18, rx: 4, fill: '#f1f5f9', stroke: '#cbd5e1', 'stroke-dasharray': '3 2' }));
        g.appendChild(el('text', { x: x + 84, y: y + 17, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: '#64748b' }, '∅ VAE'));
      } else {
        rk.bs.forEach((b, bi) => {
          const cx = x + 60 + bi * 28;
          const colr = BLOCK_COLORS[b] || { bg: '#64748b', txt: '#fff' };
          g.appendChild(el('rect', { x: cx, y: y + 5, width: 24, height: 18, rx: 4, fill: colr.bg }));
          g.appendChild(el('text', { x: cx + 12, y: y + 17, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: colr.txt }, b));
        });
      }

      // Role / status badge on right side of rank row
      const badgeBg = el('rect', { x: x + colW - 64, y: y + 5, width: 58, height: 18, rx: 4, fill: 'transparent' });
      const badgeTxt = el('text', { x: x + colW - 35, y: y + 17, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: 'transparent' }, '');
      g.appendChild(badgeBg);
      g.appendChild(badgeTxt);

      svg.appendChild(g);
      rankRows.push({ rk, g, rect, badgeBg, badgeTxt });
    });

    // Right Panel Top: Formula & Exact Cover Solver (x: 472..960, y: 0..136)
    svg.appendChild(el('rect', { x: 472, y: 0, width: 488, height: 136, rx: 8, fill: '#fffdfa', stroke: '#d7d2cc', 'stroke-width': 1.2 }));
    svg.appendChild(el('text', { x: 486, y: 22, class: 'af-node-hdr', fill: '#1e3a5f' }, 'MATHEMATICAL EQUIVALENCE & BITMASK SOLVER'));

    // Naive box
    const naiveBox = el('rect', { x: 486, y: 32, width: 460, height: 28, rx: 5, fill: '#fef2f2', stroke: '#fca5a5', 'stroke-width': 1.2 });
    svg.appendChild(naiveBox);
    svg.appendChild(el('text', { x: 496, y: 50, class: 'af-th-sub', fill: '#b91c1c' }, 'Naive AllReduce: ' + c.naiveFormula));

    // Exact Cover box
    const exactBox = el('rect', { x: 486, y: 66, width: 460, height: 28, rx: 5, fill: '#ecfdf5', stroke: '#86efac', 'stroke-width': 1.2 });
    svg.appendChild(exactBox);
    svg.appendChild(el('text', { x: 496, y: 84, class: 'af-th-sub', fill: '#166534' }, 'Exact Cover: ' + c.exactFormula));

    // Bitmask + Broadcast reuse line
    svg.appendChild(el('text', { x: 486, y: 112, class: 'af-th-sub', fill: '#1e3a5f', 'font-weight': 600 }, 'Bitmask: ' + c.maskExpr));
    svg.appendChild(el('text', { x: 486, y: 128, class: 'af-th-sub', fill: '#56545d' }, c.bcastDesc[0] + '  ·  ' + c.bcastDesc[1]));

    // Right Panel Bottom: Bucket-Pipelined Phase-1 AllReduce + Phase-2 Broadcast (x: 472..960, y: 148..294)
    svg.appendChild(el('rect', { x: 472, y: 148, width: 488, height: 146, rx: 8, fill: '#fffdfa', stroke: '#d7d2cc', 'stroke-width': 1.2 }));
    svg.appendChild(el('text', { x: 486, y: 170, class: 'af-node-hdr', fill: '#b34d11' }, c.skipPhase1 ? 'ZERO-ALLREDUCE DIRECT BROADCAST PIPELINE' : 'BUCKET-PIPELINED ALLREDUCE + BROADCAST'));

    const pipeX = 548, pipeW = 396;
    const buckets = [0, 1, 2, 3];
    const bucketBars = [];
    buckets.forEach((bi) => {
      const by = 182 + bi * 26;
      svg.appendChild(el('text', { x: 486, y: by + 15, class: 'af-th-sub', fill: '#56545d' }, `Bucket ${bi}`));
      svg.appendChild(el('rect', { x: pipeX, y: by, width: pipeW, height: 20, rx: 4, fill: '#f7f5f2' }));

      if (c.skipPhase1) {
        const bx = pipeX + bi * 74;
        const bw = 96;
        const bcRect = el('rect', { x: bx, y: by + 1, width: bw, height: 18, rx: 3, fill: '#0d9488', opacity: 0.25 });
        svg.appendChild(bcRect);
        svg.appendChild(el('text', { x: bx + bw / 2, y: by + 14, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: '#fff' }, `Bcast B${bi}`));
        bucketBars.push({ arRect: null, bcRect, startP: 0.52 + bi * 0.11 });
      } else {
        const arX = pipeX + bi * 54;
        const arW = 86;
        const bcX = arX + arW + 4;
        const bcW = 86;
        const arRect = el('rect', { x: arX, y: by + 1, width: arW, height: 18, rx: 3, fill: '#1e3a5f', opacity: 0.25 });
        const bcRect = el('rect', { x: bcX, y: by + 1, width: bcW, height: 18, rx: 3, fill: '#0d9488', opacity: 0.25 });
        svg.appendChild(arRect);
        svg.appendChild(el('text', { x: arX + arW / 2, y: by + 14, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: '#fff' }, `AR B${bi}`));
        svg.appendChild(bcRect);
        svg.appendChild(el('text', { x: bcX + bcW / 2, y: by + 14, 'text-anchor': 'middle', class: 'gs-chip-txt', fill: '#fff' }, `Bcast B${bi}`));
        bucketBars.push({ arRect, bcRect, arStart: 0.50 + bi * 0.08, bcStart: 0.62 + bi * 0.08 });
      }
    });

    // Bottom 4-Stage Scrubbable Progress Strip (y: 306..370)
    svg.appendChild(el('rect', { x: 0, y: 306, width: 960, height: 64, rx: 8, fill: '#fffdfa', stroke: '#e6e0d9', 'stroke-width': 1 }));
    const stages = [
      { x0: 0.00, x1: 0.25, lbl: '1 · Naive AllReduce (Skewed!)', fill: '#fee2e2', stroke: '#ef4444', txt: '#b91c1c' },
      { x0: 0.25, x1: 0.50, lbl: '2 · Bitmask Exact Cover',       fill: '#f9eae0', stroke: '#d9621c', txt: '#b34d11' },
      { x0: 0.50, x1: 0.75, lbl: c.skipPhase1 ? '3 · Phase-1 Skipped!' : '3 · Phase-1 Rep AllReduce', fill: '#eff6ff', stroke: '#1e3a5f', txt: '#1e3a5f' },
      { x0: 0.75, x1: 1.00, lbl: '4 · Phase-2 Bucket Bcast → G*', fill: '#ecfdf5', stroke: '#4e9a46', txt: '#166534' }
    ];
    const tlX = 14, tlW = 932;
    stages.forEach(st => {
      const sx = tlX + st.x0 * tlW;
      const sw = (st.x1 - st.x0) * tlW - 6;
      svg.appendChild(el('rect', { x: sx, y: 320, width: sw, height: 34, rx: 5, fill: st.fill, stroke: st.stroke, 'stroke-width': 1.2 }));
      svg.appendChild(el('text', { x: sx + sw / 2, y: 341, 'text-anchor': 'middle', class: 'af-tl-seg', fill: st.txt }, st.lbl));
    });

    const playhead = el('line', { x1: tlX, y1: 312, x2: tlX, y2: 364, stroke: '#d9621c', 'stroke-width': 2.2, opacity: 0.55 });
    const playDot = el('circle', { cx: tlX, cy: 312, r: 4.5, fill: '#d9621c' });
    svg.appendChild(playhead);
    svg.appendChild(playDot);

    const scrub = el('rect', { x: tlX, y: 306, width: tlW, height: 64, fill: 'transparent', style: 'cursor:ew-resize' });
    scrub.addEventListener('pointerdown', (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * 960;
      progress = Math.max(0, Math.min(0.999, (svgX - tlX) / tlW));
      updateFrame();
    });
    svg.appendChild(scrub);

    dyn = { rankRows, matStatus, naiveBox, exactBox, bucketBars, playhead, playDot, tlX, tlW };
  }

  function applyCaseUI(idx) {
    activeIdx = (idx + CASES.length) % CASES.length;
    const c = CASES[activeIdx];
    progress = 0;
    lastTs = null;

    tabWrap.querySelectorAll('.af-tab').forEach((b, i) => b.classList.toggle('active', i === activeIdx));
    titleEl.textContent = c.title;
    subEl.textContent = c.sub;
    yamlEl.textContent = c.yaml;
    shareEl.textContent = c.shareLabel;
    badgeEl.textContent = c.badge;
    badgeEl.className = 'af-pill mono tone-' + c.badgeTone;

    buildStage(c);
    updateFrame();
  }

  function updateFrame() {
    const c = CASES[activeIdx];
    const px = dyn.tlX + progress * dyn.tlW;
    dyn.playhead.setAttribute('x1', px);
    dyn.playhead.setAttribute('x2', px);
    dyn.playDot.setAttribute('cx', px);

    const stage = progress < 0.25 ? 0 : progress < 0.50 ? 1 : progress < 0.75 ? 2 : 3;

    // Highlight formula boxes
    dyn.naiveBox.setAttribute('stroke-width', stage === 0 ? '2.5' : '1');
    dyn.naiveBox.setAttribute('opacity', stage === 0 ? '1' : '0.55');
    dyn.exactBox.setAttribute('stroke-width', stage >= 1 ? '2.2' : '1');
    dyn.exactBox.setAttribute('opacity', stage >= 1 ? '1' : '0.45');

    // Update each GPU row
    dyn.rankRows.forEach(({ rk, g, rect, badgeBg, badgeTxt }) => {
      if (stage === 0) {
        g.setAttribute('opacity', '1');
        rect.setAttribute('stroke', rk.bs.length === 0 ? '#ef4444' : '#fca5a5');
        rect.setAttribute('stroke-width', '1.4');
        badgeBg.setAttribute('fill', '#fee2e2');
        badgeTxt.setAttribute('fill', '#b91c1c');
        badgeTxt.textContent = rk.bs.length === 0 ? '0× Skew' : 'Dup!';
      } else if (stage === 1) {
        g.setAttribute('opacity', rk.rep ? '1' : '0.45');
        rect.setAttribute('stroke', rk.rep ? '#d9621c' : '#d7d2cc');
        rect.setAttribute('stroke-width', rk.rep ? '2.4' : '1');
        badgeBg.setAttribute('fill', rk.rep ? '#f9eae0' : 'transparent');
        badgeTxt.setAttribute('fill', rk.rep ? '#b34d11' : 'transparent');
        badgeTxt.textContent = rk.rep ? '★ REP' : '';
      } else if (stage === 2) {
        g.setAttribute('opacity', rk.rep ? '1' : '0.38');
        rect.setAttribute('stroke', rk.rep ? '#1e3a5f' : '#d7d2cc');
        rect.setAttribute('stroke-width', rk.rep ? '2.4' : '1');
        badgeBg.setAttribute('fill', rk.rep ? '#1e3a5f' : 'transparent');
        badgeTxt.setAttribute('fill', rk.rep ? '#fff' : 'transparent');
        badgeTxt.textContent = rk.rep ? (c.skipPhase1 ? 'Skip AR' : 'AR → G*') : '';
      } else {
        g.setAttribute('opacity', '1');
        rect.setAttribute('stroke', rk.rep ? '#0d9488' : '#4e9a46');
        rect.setAttribute('stroke-width', rk.rep ? '2.2' : '1.4');
        badgeBg.setAttribute('fill', rk.rep ? '#0d9488' : '#dcfce7');
        badgeTxt.setAttribute('fill', rk.rep ? '#fff' : '#166534');
        badgeTxt.textContent = rk.rep ? 'Bcast →' : 'G* OK';
      }
    });

    // Animate bucket pipeline bars
    dyn.bucketBars.forEach(bb => {
      if (c.skipPhase1) {
        bb.bcRect.setAttribute('opacity', progress >= bb.startP ? '1' : '0.22');
      } else {
        bb.arRect.setAttribute('opacity', progress >= bb.arStart ? '1' : '0.22');
        bb.bcRect.setAttribute('opacity', progress >= bb.bcStart ? '1' : '0.22');
      }
    });

    // Status & narrator text
    if (stage === 0) {
      dyn.matStatus.textContent = 'STEP 1 · NAIVE ALLREDUCE BUG';
      dyn.matStatus.setAttribute('fill', '#b91c1c');
      phaseEl.textContent = `1 · Naive Global AllReduce sums every GPU blindly → ${c.naiveFormula} — mathematically inconsistent with static DP!`;
    } else if (stage === 1) {
      dyn.matStatus.textContent = 'STEP 2 · BITMASK EXACT COVER';
      dyn.matStatus.setAttribute('fill', '#d9621c');
      phaseEl.textContent = `2 · Bitmask memoized backtracking selects minimal disjoint representatives (${c.maskExpr}), preferring ranks inside existing execution groups.`;
    } else if (stage === 2) {
      dyn.matStatus.textContent = c.skipPhase1 ? 'STEP 3 · ALLREDUCE SKIPPED' : 'STEP 3 · PHASE-1 REP ALLREDUCE';
      dyn.matStatus.setAttribute('fill', '#1e3a5f');
      phaseEl.textContent = c.skipPhase1
        ? `3 · Because |R*| = 1 already covers full batch U, Phase-1 AllReduce is completely skipped (0 traffic, 0 new groups).`
        : `3 · Only representatives run Phase-1 AllReduce (${c.exactFormula}) — creating at most 1 NCCL group per step while non-reps skip Phase 1.`;
    } else {
      dyn.matStatus.textContent = 'STEP 4 · BUCKET-PIPELINED BCAST';
      dyn.matStatus.setAttribute('fill', '#166534');
      phaseEl.textContent = `4 · Phase-2 Broadcast overlaps Bucket i Broadcast with Bucket i+1 AllReduce (${c.bcastDesc.join('; ')}) → all GPUs reach bit-exact G* for DistributedOptimizer.`;
    }
  }

  function tick(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = ts - lastTs;
    lastTs = ts;
    if (playing) {
      progress += dt / CASES[activeIdx].durationMs;
      if (progress >= 1) {
        if (autoCycle) applyCaseUI(activeIdx + 1);
        else progress = 0;
      }
      updateFrame();
    }
    requestAnimationFrame(tick);
  }

  tabWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('.af-tab');
    if (!btn) return;
    applyCaseUI(Number(btn.dataset.gs));
  });
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
  });
  replayBtn.addEventListener('click', () => {
    progress = 0;
    playing = true;
    playBtn.textContent = 'Pause';
    updateFrame();
  });
  autoBtn.addEventListener('click', () => {
    autoCycle = !autoCycle;
    autoBtn.setAttribute('aria-pressed', String(autoCycle));
    autoBtn.classList.toggle('primary', autoCycle);
    autoBtn.textContent = autoCycle ? 'Auto-Tour: On' : 'Auto-Tour: Off';
  });
  prevBtn.addEventListener('click', () => applyCaseUI(activeIdx - 1));
  nextBtn.addEventListener('click', () => applyCaseUI(activeIdx + 1));

  applyCaseUI(activeIdx);
  requestAnimationFrame(tick);
})();
