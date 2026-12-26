/* =========================================================================
   Arachne — Interactive Async Inter-Cascade Dataflow Animation
   Empirical data from simulating all 3,531 YAML schedules (1,513 Arachne
   genetic schedules, 7,206 VAE->DiT handoff edges, 1,501 disjoint edges).
   ========================================================================= */
(() => {
  const root = document.getElementById('asyncFlowDemo');
  if (!root) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text = null) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== null) n.textContent = text;
    return n;
  };

  const CASES = [
    {
      id: 'inplace',
      tabNum: '01',
      tabTitle: 'In-Place 0-Copy',
      tabPct: '26.1%',
      shareLabel: '1,877 / 7,206 edges (26.1%)',
      yaml: 'hunyuan/720p/129/64/genetic/schedule_0.yaml',
      title: 'Case 1 · Overlapping Subset → Local GPU DATA_CACHE (Zero Copy)',
      sub: 'Consumer GPUs [0..5] ⊆ Producer GPUs [0..7] — every consumer GPU already holds the encoded latent in local HBM.',
      badge: '0 Network · 0 CPU · 0 H2D',
      badgeTone: 'green',
      prodNode: 'Node 0 · GPUs [0..7]',
      brokerNode: 'CPU Broker (Bypassed)',
      consNode: 'Node 0 · GPUs [0..5]',
      brokerDim: true,
      durationMs: 5200,
      events: [
        { t0: 0.00, t1: 0.42, lane: 'prod_main', active: ['prod_main'], label: 'VAE encodes clip on GPUs [0..7]', phase: '1 · VAE runs on GPUs [0..7] (default_stream) and caches latent locally in DATA_CACHE.' },
        { t0: 0.42, t1: 0.62, lane: 'direct_inplace', active: ['prod_main', 'cons_main'], packet: { from: [262, 102], to: [698, 224], color: '#4e9a46', text: 'DATA_CACHE (0-copy)' }, label: 'Direct HBM pointer handoff', phase: '2 · G_cons ⊆ G_prod detected: Consumer GPUs [0..5] read DATA_CACHE directly with zero transfer.' },
        { t0: 0.62, t1: 1.00, lane: 'cons_main', active: ['cons_main'], label: 'DiT launches immediately on GPUs [0..5]', phase: '3 · DiT begins immediately on [0..5] (while GPUs [6,7] are freed for other cascades). 0 ms handoff stall.' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.42, cls: 'vae', lbl: 'VAE [0..7]' }, { x0: 0.46, x1: 0.96, cls: 'other', lbl: 'GPUs [6,7] → other cascade' }],
        broker: [{ x0: 0.0, x1: 1.0, cls: 'idle', lbl: 'CPU Broker & Gloo completely idle (0-copy local HBM)' }],
        cons: [{ x0: 0.44, x1: 0.56, cls: 'hit', lbl: '0-copy' }, { x0: 0.56, x1: 0.98, cls: 'dit', lbl: 'DiT [0..5] (0 ms wait)' }]
      }
    },
    {
      id: 'bcast',
      tabNum: '02',
      tabTitle: 'Overlap GPU Bcast',
      tabPct: '53.1%',
      shareLabel: '3,828 / 7,206 edges (53.1%)',
      yaml: 'hunyuan/720p/129/64/genetic/schedule_0.yaml',
      title: 'Case 2 · Partial Overlap / Superset → Localized GPU NCCL Broadcast',
      sub: 'Producer GPUs [32..37] overlap Consumer GPUs [32..39] — shared rank min(∩)=32 broadcasts directly over NVLink.',
      badge: 'NVLink Broadcast · 0 CPU',
      badgeTone: 'teal',
      prodNode: 'Node 4 · GPUs [32..37]',
      brokerNode: 'CPU Broker (Bypassed)',
      consNode: 'Node 4 · GPUs [32..39]',
      brokerDim: true,
      durationMs: 5600,
      events: [
        { t0: 0.00, t1: 0.38, lane: 'prod_main', active: ['prod_main'], label: 'VAE finishes on GPUs [32..37]', phase: '1 · VAE completes on GPUs [32..37] and writes latent to local GPU DATA_CACHE.' },
        { t0: 0.38, t1: 0.64, lane: 'direct_bcast', active: ['prod_main', 'cons_main'], packet: { from: [262, 102], to: [698, 224], color: '#0d9488', text: 'NVLink Bcast (src=32)' }, label: 'Rank 32 broadcasts to [38,39]', phase: '2 · Intersection [32..37] ≠ ∅: src=32 runs a localized GPU NCCL Broadcast inside consumer_group [32..39].' },
        { t0: 0.64, t1: 1.00, lane: 'cons_main', active: ['cons_main'], label: 'DiT executes on expanded SP=8 group', phase: '3 · All 8 GPUs [32..39] start DiT seamlessly — zero host memory copy, zero CPU broker involvement.' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.38, cls: 'vae', lbl: 'VAE [32..37]' }],
        broker: [{ x0: 0.0, x1: 1.0, cls: 'idle', lbl: 'CPU Broker bypassed (localized GPU-to-GPU NCCL Broadcast)' }],
        cons: [{ x0: 0.38, x1: 0.60, cls: 'bcast', lbl: 'NVLink Bcast' }, { x0: 0.60, x1: 0.98, cls: 'dit', lbl: 'DiT [32..39] (SP=8)' }]
      }
    },
    {
      id: 'fast_hit',
      tabNum: '03',
      tabTitle: 'Publish Early + Shortcut',
      tabPct: '31.1%*',
      shareLabel: '467 / 1,501 disjoint (31.1%)',
      yaml: 'hunyuan/720p/129/32/genetic/schedule_0.yaml',
      title: 'Case 3 · Disjoint · Publish Early + Consumer-Broker Zero-IPC Shortcut',
      sub: 'Node 2 [16..23] → Broker Rank 8 (Node 1) → DiT Node 1 [8..15]. Multi-Broker pins Broker on Consumer node so GET is 0-IPC.',
      badge: '0 ms Wait · 8× Parallel H2D',
      badgeTone: 'green',
      prodNode: 'Node 2 · GPUs [16..23]',
      brokerNode: 'Node 1 · Rank 8',
      consNode: 'Node 1 · GPUs [8..15]',
      brokerDim: false,
      durationMs: 7400,
      events: [
        { t0: 0.00, t1: 0.22, lane: 'prod_main', active: ['prod_main'], label: 'VAE ends (t=5.37s) → Fire-and-Forget', phase: '1 · Producer Main Thread finishes VAE (t=5.37 s), enqueues item to publish_queue, and immediately launches next DiT.' },
        { t0: 0.20, t1: 0.38, lane: 'prod_pub', active: ['prod_main', 'prod_pub'], packet: { from: [148, 126], to: [148, 184], color: '#0d9488', text: 'Pack uint8 + DMA D2H' }, label: 'publish_stream Pack & DMA D2H', phase: '2 · Publisher thread waits on CUDA event, packs nested dict into contiguous uint8 buffer, and DMAs to Host DRAM.' },
        { t0: 0.38, t1: 0.58, lane: 'gloo_pub', active: ['prod_pub', 'brk_pub', 'brk_store'], packet: { from: [262, 214], to: [360, 102], color: '#1e3a5f', text: 'Gloo 9901+9903 PUB' }, brokerState: 'STORE_READY', label: 'Async Gloo PUBLISH → Rank 8', phase: '3 · Publisher pushes uint8 over CPU Gloo (TAG 9901/9903) to Consumer-node Broker (Rank 8). Lands at t=5.55 s.' },
        { t0: 0.58, t1: 0.76, lane: 'local_hit', active: ['brk_store', 'cons_shm', 'cons_main'], packet: { from: [600, 158], to: [698, 158], color: '#4e9a46', text: '0-IPC Local Hit!' }, brokerState: 'STORE_HIT', label: 'Consumer Leader == Broker (0 Gloo GET)', phase: '4 · Consumer arrives at t=7.82 s: Rank 8 IS the Broker → zero-IPC in-process lookup hits central_data_store immediately!' },
        { t0: 0.76, t1: 1.00, lane: 'cons_h2d', active: ['cons_shm', 'cons_main'], packet: { from: [812, 182], to: [812, 206], color: '#d9621c', text: '8× PCIe H2D + NVLink AG' }, brokerState: 'STORE_HIT', label: '8× Parallel PCIe H2D → DiT', phase: '5 · All 8 GPUs [8..15] attach /dev/shm pinned pool, copy 1/8 slice over 8 PCIe lanes + 1 NVLink AllGather → DiT runs!' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.22, cls: 'vae', lbl: 'VAE' }, { x0: 0.22, x1: 0.96, cls: 'other', lbl: 'Next DiT (unblocked!)' }],
        broker: [{ x0: 0.22, x1: 0.38, cls: 'dma', lbl: 'DMA' }, { x0: 0.38, x1: 0.58, cls: 'gloo', lbl: 'Gloo PUB' }, { x0: 0.58, x1: 0.74, cls: 'hit', lbl: 'Cached (2.3s slack)' }],
        cons: [{ x0: 0.0, x1: 0.62, cls: 'other', lbl: 'Prior task on [8..15]' }, { x0: 0.62, x1: 0.74, cls: 'hit', lbl: '0-IPC' }, { x0: 0.74, x1: 0.84, cls: 'h2d', lbl: '8×H2D' }, { x0: 0.84, x1: 0.98, cls: 'dit', lbl: 'DiT' }]
      }
    },
    {
      id: 'early_prefetch',
      tabNum: '04',
      tabTitle: 'Early GET Hidden',
      tabPct: '15.7%*',
      shareLabel: '236 / 1,501 disjoint (15.7%)',
      yaml: 'hunyuan/720p/129/32/genetic/schedule_10.yaml',
      title: 'Case 4 · Disjoint · Early Prefetch GET vs Late PUBLISH (Fully Hidden!)',
      sub: 'Consumer Prefetch fires GET (9902) at t≈0 (2 tasks ahead) — 14.7 s BEFORE VAE finishes. Broker Event-wait resolves race off critical path.',
      badge: 'Event-Wait · 0 ms Exposed',
      badgeTone: 'indigo',
      prodNode: 'Node 3 · GPUs [26,27]',
      brokerNode: 'Node 1 · Rank 8',
      consNode: 'Node 1+2 · Rank 9',
      brokerDim: false,
      durationMs: 8200,
      events: [
        { t0: 0.00, t1: 0.20, lane: 'early_get', active: ['cons_pre', 'brk_get'], packet: { from: [698, 96], to: [600, 224], color: '#6366f1', text: 'Early GET (TAG 9902)' }, brokerState: 'EVENT_SLEEP', label: 'LOOKAHEAD=2 Prefetch fires early!', phase: '1 · At t=0.001 s, Consumer Prefetch thread fires GET (TAG 9902) 2 tasks ahead — Producer VAE has barely started!' },
        { t0: 0.20, t1: 0.42, lane: 'event_sleep', active: ['prod_main', 'brk_get', 'brk_store'], brokerState: 'EVENT_SLEEP', label: 'Get handler releases lock & sleeps on Event', phase: '2 · Broker Get-Listener spawns handler → cache miss → registers DebuggingEvent → RELEASES broker_lock & sleeps (Publish-Listener stays 100% unblocked!).' },
        { t0: 0.42, t1: 0.62, lane: 'gloo_pub', active: ['prod_pub', 'brk_pub', 'brk_store'], packet: { from: [262, 214], to: [360, 102], color: '#1e3a5f', text: 'Gloo 9901+9903 PUB' }, brokerState: 'EVENT_WAKE', label: 'PUBLISH lands (t=14.75s) → Event.set()!', phase: '3 · Producer finishes VAE & pushes uint8 on TAG 9901/9903 → Publish-Listener stores payload and calls Event.set() to wake sleeping handler!' },
        { t0: 0.62, t1: 0.80, lane: 'gloo_reply', active: ['brk_get', 'cons_pre', 'cons_shm'], packet: { from: [600, 218], to: [698, 152], color: '#4e9a46', text: 'reply_tag 9920 → /dev/shm' }, brokerState: 'STORE_HIT', label: 'Woken handler replies to /dev/shm', phase: '4 · Woken handler streams uint8 over intra-node Gloo (reply_tag 9920) into Consumer /dev/shm pinned pool 15.7 s BEFORE DiT starts!' },
        { t0: 0.80, t1: 1.00, lane: 'cons_main', active: ['cons_shm', 'cons_main'], packet: { from: [812, 182], to: [812, 206], color: '#d9621c', text: 'Prefetch Hit (0 ms wait)' }, brokerState: 'STORE_HIT', label: 'Consumer hits prefetched buffer → DiT', phase: '5 · At t=30.51 s, Consumer Main Thread arrives at DiT, hits prefetched /dev/shm immediately, uploads & starts DiT with 0 ms exposed wait.' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.38, cls: 'vae', lbl: 'VAE [26,27] (14.6s)' }, { x0: 0.38, x1: 0.96, cls: 'other', lbl: 'Next cascade' }],
        broker: [{ x0: 0.04, x1: 0.44, cls: 'sleep', lbl: 'GET arrived early → Event.wait() (lock free)' }, { x0: 0.44, x1: 0.60, cls: 'gloo', lbl: 'PUB+Wake' }, { x0: 0.60, x1: 0.74, cls: 'hit', lbl: 'Reply 9920' }],
        cons: [{ x0: 0.0, x1: 0.78, cls: 'other', lbl: 'Prior 2 tasks on Consumer GPUs (30.5s)' }, { x0: 0.78, x1: 0.98, cls: 'dit', lbl: 'DiT (0 ms wait!)' }]
      }
    },
    {
      id: 'cons_early',
      tabNum: '05',
      tabTitle: 'Consumer Before VAE',
      tabPct: '47.7%*',
      shareLabel: '716 / 1,501 disjoint (47.7%)',
      yaml: 'hunyuan/720p/129/32/genetic/schedule_22.yaml',
      title: 'Case 5 · Disjoint · Consumer Arrives BEFORE Producer Finishes VAE!',
      sub: 'No global step barrier! Consumer [2..7] finishes short work at t=6.45 s while Producer [24..27] is still in VAE until t=8.02 s — proves why dual-listener Event-wait prevents deadlock.',
      badge: '0 Deadlock · Dual-Listener Rescue',
      badgeTone: 'amber',
      prodNode: 'Node 3 · GPUs [24..27]',
      brokerNode: 'Node 0 · Rank 0',
      consNode: 'Node 0 · GPUs [2..7]',
      brokerDim: false,
      durationMs: 8200,
      events: [
        { t0: 0.00, t1: 0.24, lane: 'cons_early_req', active: ['prod_main', 'cons_pre', 'cons_main', 'brk_get'], packet: { from: [698, 96], to: [600, 224], color: '#c92336', text: 'Consumer Arrives Early!' }, brokerState: 'EVENT_SLEEP', label: 'Consumer arrives at t=6.45s (VAE still running!)', phase: '1 · Consumer GPUs [2..7] finish short prior work at t=6.45 s while disjoint Producer [24..27] is still computing VAE until 8.02 s!' },
        { t0: 0.24, t1: 0.48, lane: 'no_deadlock', active: ['prod_main', 'brk_get', 'brk_store', 'cons_main'], brokerState: 'EVENT_SLEEP', label: 'Dual-listener prevents deadlock (unlike sync NCCL)', phase: '2 · Single-threaded broker or synchronous NCCL would deadlock here! Arachne parks Consumer cleanly on Event.wait() while Producer runs unobstructed.' },
        { t0: 0.48, t1: 0.70, lane: 'gloo_pub', active: ['prod_pub', 'brk_pub', 'brk_store'], packet: { from: [262, 214], to: [360, 102], color: '#1e3a5f', text: 'VAE done → Gloo PUB' }, brokerState: 'EVENT_WAKE', label: 'VAE ends (8.02s) → DMA + Gloo PUB → Wake!', phase: '3 · At t=8.02 s, VAE finishes → Publisher packs uint8 + DMA D2H + Gloo PUB to Rank 0 → Publish-Listener calls Event.set()!' },
        { t0: 0.70, t1: 0.85, lane: 'gloo_reply', active: ['brk_get', 'cons_shm'], packet: { from: [600, 218], to: [698, 158], color: '#4e9a46', text: 'Intra-node reply_tag' }, brokerState: 'STORE_HIT', label: 'Fast intra-node loopback to /dev/shm', phase: '4 · Broker Rank 0 is on Consumer Node 0 → ultra-fast intra-node Gloo reply drops uint8 into Consumer /dev/shm.' },
        { t0: 0.85, t1: 1.00, lane: 'cons_h2d', active: ['cons_shm', 'cons_main'], packet: { from: [812, 182], to: [812, 206], color: '#d9621c', text: '6× PCIe H2D + NVLink AG' }, brokerState: 'STORE_HIT', label: '6× Parallel PCIe H2D absorbs tail → DiT', phase: '5 · All 6 GPUs [2..7] upload in parallel over 6 PCIe lanes + NVLink AllGather, minimizing wake-to-DiT latency!' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.50, cls: 'vae', lbl: 'VAE [24..27] (0 → 8.02s)' }, { x0: 0.50, x1: 0.96, cls: 'other', lbl: 'Next cascade' }],
        broker: [{ x0: 0.05, x1: 0.56, cls: 'sleep', lbl: 'Get handler sleeps on Event (lock free)' }, { x0: 0.56, x1: 0.72, cls: 'gloo', lbl: 'PUB+Wake' }, { x0: 0.72, x1: 0.82, cls: 'hit', lbl: 'Reply' }],
        cons: [{ x0: 0.0, x1: 0.34, cls: 'other', lbl: 'Short task (6.45s)' }, { x0: 0.34, x1: 0.78, cls: 'wait', lbl: 'Event.wait (no deadlock)' }, { x0: 0.78, x1: 0.86, cls: 'h2d', lbl: '6×H2D' }, { x0: 0.86, x1: 0.98, cls: 'dit', lbl: 'DiT' }]
      }
    },
    {
      id: 'multi_tag',
      tabNum: '06',
      tabTitle: 'Multi-GET & Multi-Broker',
      tabPct: '17 YAMLs',
      shareLabel: '82 in-flight tails (5.5%) · 17 multi-GET YAMLs',
      yaml: 'hunyuan/720p/129/32/genetic/schedule_11.yaml',
      title: 'Case 6 · Rotating reply_tag Channels & Multi-Broker Locality Advantage',
      sub: 'When 2 remote GETs overlap in the LOOKAHEAD=2 window, isolated rotating reply_tags (9920..9983) prevent frame interleaving, while Multi-Broker cuts third-node double hops from 11.5% → 0%.',
      badge: '0% Double-Hop · 64 reply_tags',
      badgeTone: 'navy',
      prodNode: 'Node 2 & 3 · Producers',
      brokerNode: 'Node 1 · Rank 8',
      consNode: 'Node 1 · Consumer',
      brokerDim: false,
      durationMs: 7800,
      events: [
        { t0: 0.00, t1: 0.26, lane: 'dual_get', active: ['cons_pre', 'brk_get'], packet: { from: [698, 96], to: [600, 224], color: '#6366f1', text: 'GET #1 (tag 9920) & #2 (9921)' }, brokerState: 'DUAL_TAG', label: '2 concurrent GETs in LOOKAHEAD=2 window', phase: '1 · Two disjoint DiTs fall within LOOKAHEAD=2: Consumer assigns distinct rotating reply_tags (9920 & 9921) to prevent Gloo slot collision.' },
        { t0: 0.26, t1: 0.52, lane: 'dual_pub', active: ['prod_pub', 'brk_pub', 'brk_store'], packet: { from: [262, 214], to: [360, 102], color: '#1e3a5f', text: 'In-flight PUBs → Broker' }, brokerState: 'EVENT_WAKE', label: 'Producers push directly to Consumer-node Broker', phase: '2 · Multi-Broker routes both producers directly to Consumer-node Broker Rank 8 — eliminating 100% of third-node double cross-node hops (172 → 0).' },
        { t0: 0.52, t1: 0.78, lane: 'dual_reply', active: ['brk_get', 'cons_pre', 'cons_shm'], packet: { from: [600, 218], to: [698, 158], color: '#4e9a46', text: 'Parallel reply 9920 || 9921' }, brokerState: 'DUAL_TAG', label: 'Two handler threads reply concurrently on separate tags', phase: '3 · Two Broker _handle_get_request threads send 3-frame payloads concurrently on independent Gloo slots (9920 & 9921) — zero frame interleaving!' },
        { t0: 0.78, t1: 1.00, lane: 'cons_h2d', active: ['cons_shm', 'cons_main'], packet: { from: [812, 182], to: [812, 206], color: '#d9621c', text: '8× Parallel PCIe H2D' }, brokerState: 'STORE_HIT', label: '68.5% of disjoint edges accelerate via K× Parallel H2D', phase: '4 · Consumer consumes each PinnedHostMemPool slot via K× parallel PCIe H2D + NVLink AllGather and recycles buffer with a single causal CUDA Event.' }
      ],
      timeline: {
        prod: [{ x0: 0.0, x1: 0.34, cls: 'vae', lbl: 'VAE #1 & #2 (Node 2, 3)' }, { x0: 0.34, x1: 0.96, cls: 'other', lbl: 'Unblocked compute' }],
        broker: [{ x0: 0.10, x1: 0.44, cls: 'gloo', lbl: 'PUB #1/#2 → Rank 8' }, { x0: 0.44, x1: 0.76, cls: 'hit', lbl: 'reply_tag 9920 || 9921 (no mix)' }],
        cons: [{ x0: 0.0, x1: 0.50, cls: 'other', lbl: 'Prior DiT' }, { x0: 0.50, x1: 0.72, cls: 'h2d', lbl: 'In-flight tail / K×H2D' }, { x0: 0.72, x1: 0.98, cls: 'dit', lbl: 'DiT #1 → DiT #2' }]
      }
    }
  ];

  // State
  let activeIdx = 2; // Start on Case 3 (the iconic Disjoint Publish Early + Shortcut)
  let playing = true;
  let autoCycle = false;
  let progress = 0; // 0..1
  let lastTs = null;
  let rafId = null;

  // DOM refs
  const tabWrap = root.querySelector('#afTabs');
  const svg = root.querySelector('#afSvg');
  const titleEl = root.querySelector('#afTitle');
  const subEl = root.querySelector('#afSub');
  const yamlEl = root.querySelector('#afYaml');
  const shareEl = root.querySelector('#afShare');
  const badgeEl = root.querySelector('#afBadge');
  const phaseEl = root.querySelector('#afPhase');
  const playBtn = root.querySelector('#afPlayBtn');
  const replayBtn = root.querySelector('#afReplayBtn');
  const autoBtn = root.querySelector('#afAutoBtn');
  const prevBtn = root.querySelector('#afPrevBtn');
  const nextBtn = root.querySelector('#afNextBtn');

  // Build tabs
  tabWrap.innerHTML = CASES.map((c, i) => `
    <button type="button" class="af-tab${i === activeIdx ? ' active' : ''}" data-af="${i}">
      <span class="af-tab-num mono">${c.tabNum}</span>
      <span class="af-tab-name">${c.tabTitle}</span>
      <span class="af-tab-pct mono">${c.tabPct}</span>
    </button>
  `).join('');

  // Dynamic SVG refs updated each frame
  let dyn = {};

  function buildStage(c) {
    svg.innerHTML = '';

    // Defs (arrowheads & subtle drop shadow)
    const defs = el('defs');
    const mkArrow = (id, color) => {
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
      m.appendChild(el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
      return m;
    };
    defs.appendChild(mkArrow('af-arr-navy', '#1e3a5f'));
    defs.appendChild(mkArrow('af-arr-indigo', '#6366f1'));
    defs.appendChild(mkArrow('af-arr-green', '#4e9a46'));
    defs.appendChild(mkArrow('af-arr-teal', '#0d9488'));
    defs.appendChild(mkArrow('af-arr-orange', '#d9621c'));
    defs.appendChild(mkArrow('af-arr-muted', '#bfb8af'));
    svg.appendChild(defs);

    // Background band
    svg.appendChild(el('rect', { x: 0, y: 0, width: 960, height: 280, rx: 8, fill: '#f7f5f2', stroke: '#e6e0d9', 'stroke-width': 1 }));

    // ---- 3 Node Columns ----
    // 1. Producer Node (x: 12..282)
    svg.appendChild(el('rect', { x: 12, y: 14, width: 270, height: 252, rx: 8, fill: '#fffdfa', stroke: '#d7d2cc', 'stroke-width': 1.2 }));
    svg.appendChild(el('rect', { x: 12, y: 14, width: 270, height: 30, rx: 8, fill: '#eef6f5' }));
    svg.appendChild(el('text', { x: 24, y: 33, class: 'af-node-hdr', fill: '#0f766e' }, 'PRODUCER · ' + c.prodNode));

    // Producer Main Thread
    const prodMainBox = el('rect', { x: 24, y: 56, width: 246, height: 74, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3 });
    svg.appendChild(prodMainBox);
    svg.appendChild(el('text', { x: 34, y: 74, class: 'af-th-title' }, 'Main Thread (default_stream)'));
    svg.appendChild(el('text', { x: 34, y: 92, class: 'af-th-sub' }, 'VAE compute → publish_queue.put()'));
    svg.appendChild(el('text', { x: 34, y: 109, class: 'af-th-sub', fill: '#0d9488' }, 'Fire-and-Forget → Next DiT'));

    // Producer Publisher Thread
    const prodPubBox = el('rect', { x: 24, y: 178, width: 246, height: 74, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3, opacity: c.brokerDim ? 0.32 : 1 });
    svg.appendChild(prodPubBox);
    svg.appendChild(el('text', { x: 34, y: 196, class: 'af-th-title', opacity: c.brokerDim ? 0.4 : 1 }, 'Publisher Thread (publish_stream)'));
    svg.appendChild(el('text', { x: 34, y: 214, class: 'af-th-sub', opacity: c.brokerDim ? 0.4 : 1 }, 'wait_stream · Pack uint8 · DMA D2H'));
    svg.appendChild(el('text', { x: 34, y: 231, class: 'af-th-sub', fill: '#1e3a5f', opacity: c.brokerDim ? 0.4 : 1 }, 'Async Gloo send (TAG 9901 + 9903)'));

    // Internal arrow Producer Main -> Publisher
    svg.appendChild(el('line', { x1: 147, y1: 130, x2: 147, y2: 174, stroke: '#0d9488', 'stroke-width': 1.8, 'stroke-dasharray': '4 3', 'marker-end': 'url(#af-arr-teal)', opacity: c.brokerDim ? 0.2 : 0.8 }));

    // 2. CPU Multi-Broker Column (x: 344..616)
    const brkOpacity = c.brokerDim ? 0.35 : 1;
    svg.appendChild(el('rect', { x: 344, y: 14, width: 272, height: 252, rx: 8, fill: '#fffdfa', stroke: c.brokerDim ? '#e2ddd6' : '#1e3a5f', 'stroke-width': c.brokerDim ? 1 : 1.5, opacity: brkOpacity }));
    svg.appendChild(el('rect', { x: 344, y: 14, width: 272, height: 30, rx: 8, fill: '#edf1f7', opacity: brkOpacity }));
    svg.appendChild(el('text', { x: 356, y: 33, class: 'af-node-hdr', fill: '#1e3a5f', opacity: brkOpacity }, 'BROKER · ' + c.brokerNode));

    // Broker Publish Listener
    const brkPubBox = el('rect', { x: 356, y: 56, width: 248, height: 52, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3, opacity: brkOpacity });
    svg.appendChild(brkPubBox);
    svg.appendChild(el('text', { x: 366, y: 74, class: 'af-th-title', opacity: brkOpacity }, 'Publish-Listener (TAG 9901)'));
    svg.appendChild(el('text', { x: 366, y: 92, class: 'af-th-sub', opacity: brkOpacity }, 'Recv uint8 → store + Event.set()'));

    // Broker Central Store & Lock/Event Box
    const brkStoreBox = el('rect', { x: 356, y: 122, width: 248, height: 62, rx: 6, fill: '#f8fafc', stroke: '#94a3b8', 'stroke-width': 1.3, opacity: brkOpacity });
    svg.appendChild(brkStoreBox);
    svg.appendChild(el('text', { x: 366, y: 140, class: 'af-th-title', opacity: brkOpacity }, 'central_data_store & Event'));
    const brkStatusBg = el('rect', { x: 366, y: 150, width: 228, height: 24, rx: 4, fill: '#e2e8f0', opacity: brkOpacity });
    svg.appendChild(brkStatusBg);
    const brkStatusTxt = el('text', { x: 480, y: 166, 'text-anchor': 'middle', class: 'af-badge-svg', fill: '#334155', opacity: brkOpacity }, c.brokerDim ? 'Bypassed (GPU-only path)' : 'Idle · broker_lock free');
    svg.appendChild(brkStatusTxt);

    // Broker Get Listener
    const brkGetBox = el('rect', { x: 356, y: 198, width: 248, height: 54, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3, opacity: brkOpacity });
    svg.appendChild(brkGetBox);
    svg.appendChild(el('text', { x: 366, y: 216, class: 'af-th-title', opacity: brkOpacity }, 'Get-Listener (TAG 9902) → Handler'));
    svg.appendChild(el('text', { x: 366, y: 234, class: 'af-th-sub', opacity: brkOpacity }, 'Spawn handler · Event wait · reply_tag'));

    // 3. Consumer Node Column (x: 678..948)
    svg.appendChild(el('rect', { x: 678, y: 14, width: 270, height: 252, rx: 8, fill: '#fffdfa', stroke: '#d7d2cc', 'stroke-width': 1.2 }));
    svg.appendChild(el('rect', { x: 678, y: 14, width: 270, height: 30, rx: 8, fill: '#f9eae0' }));
    svg.appendChild(el('text', { x: 690, y: 33, class: 'af-node-hdr', fill: '#b34d11' }, 'CONSUMER · ' + c.consNode));

    // Consumer Prefetch Thread
    const consPreBox = el('rect', { x: 690, y: 56, width: 246, height: 52, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3, opacity: c.brokerDim ? 0.32 : 1 });
    svg.appendChild(consPreBox);
    svg.appendChild(el('text', { x: 700, y: 74, class: 'af-th-title', opacity: c.brokerDim ? 0.4 : 1 }, 'Prefetch Thread (LOOKAHEAD=2)'));
    svg.appendChild(el('text', { x: 700, y: 92, class: 'af-th-sub', opacity: c.brokerDim ? 0.4 : 1 }, 'Early Gloo GET (9902) → reply_tag'));

    // Consumer Pinned Shared Memory Pool
    const consShmBox = el('rect', { x: 690, y: 122, width: 246, height: 54, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3, opacity: c.brokerDim ? 0.32 : 1 });
    svg.appendChild(consShmBox);
    svg.appendChild(el('text', { x: 700, y: 140, class: 'af-th-title', opacity: c.brokerDim ? 0.4 : 1 }, 'PinnedHostMemPool (/dev/shm)'));
    svg.appendChild(el('text', { x: 700, y: 158, class: 'af-th-sub', opacity: c.brokerDim ? 0.4 : 1 }, 'cudaHostRegister · K× PCIe slices'));

    // Consumer Main Thread
    const consMainBox = el('rect', { x: 690, y: 190, width: 246, height: 62, rx: 6, fill: '#fff', stroke: '#cbd5e1', 'stroke-width': 1.3 });
    svg.appendChild(consMainBox);
    svg.appendChild(el('text', { x: 700, y: 208, class: 'af-th-title' }, 'Main Thread (default_stream)'));
    svg.appendChild(el('text', { x: 700, y: 226, class: 'af-th-sub' }, c.brokerDim ? 'In-place / NVLink Bcast → DiT' : 'K× PCIe H2D + NVLink AG → DiT'));
    svg.appendChild(el('text', { x: 700, y: 242, class: 'af-th-sub', fill: '#d9621c' }, 'Zero NCCL interference'));

    // Static guide rails between columns
    if (c.brokerDim) {
      svg.appendChild(el('path', { d: 'M 270 100 C 420 100, 540 220, 690 220', fill: 'none', stroke: c.id === 'inplace' ? '#4e9a46' : '#0d9488', 'stroke-width': 2.2, 'stroke-dasharray': '6 4', 'marker-end': c.id === 'inplace' ? 'url(#af-arr-green)' : 'url(#af-arr-teal)' }));
    } else {
      // Producer Pub -> Broker Pub
      svg.appendChild(el('path', { d: 'M 270 214 C 314 214, 314 84, 354 84', fill: 'none', stroke: '#1e3a5f', 'stroke-width': 1.8, 'stroke-dasharray': '5 4', opacity: 0.55, 'marker-end': 'url(#af-arr-navy)' }));
      // Consumer Prefetch -> Broker Get
      svg.appendChild(el('path', { d: 'M 690 86 C 646 86, 646 226, 606 226', fill: 'none', stroke: '#6366f1', 'stroke-width': 1.8, 'stroke-dasharray': '5 4', opacity: 0.55, 'marker-end': 'url(#af-arr-indigo)' }));
      // Broker Get/Store -> Consumer ShM
      svg.appendChild(el('path', { d: 'M 604 156 L 688 156', fill: 'none', stroke: '#4e9a46', 'stroke-width': 1.8, 'stroke-dasharray': '5 4', opacity: 0.55, 'marker-end': 'url(#af-arr-green)' }));
      // ShM -> Consumer Main
      svg.appendChild(el('line', { x1: 813, y1: 176, x2: 813, y2: 188, stroke: '#d9621c', 'stroke-width': 1.8, 'marker-end': 'url(#af-arr-orange)' }));
    }

    // ---- Lower Synchronized Timeline Strip (y: 294..404) ----
    svg.appendChild(el('rect', { x: 0, y: 294, width: 960, height: 112, rx: 8, fill: '#fffdfa', stroke: '#e6e0d9', 'stroke-width': 1 }));
    const tlX = 118, tlW = 824;
    const laneRows = [
      { key: 'prod', lbl: 'Producer GPU', y: 306 },
      { key: 'broker', lbl: 'CPU Broker', y: 339 },
      { key: 'cons', lbl: 'Consumer GPU', y: 372 }
    ];
    const barColors = {
      vae:   { fill: '#0d9488', txt: '#fff' },
      dit:   { fill: '#d9621c', txt: '#fff' },
      other: { fill: '#e6e0d9', txt: '#56545d' },
      dma:   { fill: '#3b82f6', txt: '#fff' },
      gloo:  { fill: '#1e3a5f', txt: '#fff' },
      hit:   { fill: '#4e9a46', txt: '#fff' },
      h2d:   { fill: '#f59e0b', txt: '#fff' },
      bcast: { fill: '#0d9488', txt: '#fff' },
      sleep: { fill: '#eef2ff', txt: '#4338ca', stroke: '#6366f1' },
      wait:  { fill: '#fee2e2', txt: '#b91c1c', stroke: '#c92336' },
      idle:  { fill: '#f7f5f2', txt: '#6f6c76', stroke: '#e6e0d9' }
    };

    laneRows.forEach(lr => {
      svg.appendChild(el('text', { x: 14, y: lr.y + 17, class: 'af-tl-lbl' }, lr.lbl));
      svg.appendChild(el('rect', { x: tlX, y: lr.y, width: tlW, height: 24, rx: 4, fill: '#f7f5f2' }));
      (c.timeline[lr.key] || []).forEach(seg => {
        const bx = tlX + seg.x0 * tlW;
        const bw = Math.max(24, (seg.x1 - seg.x0) * tlW - 2);
        const col = barColors[seg.cls] || barColors.other;
        svg.appendChild(el('rect', {
          x: bx, y: lr.y + 1, width: bw, height: 22, rx: 4,
          fill: col.fill,
          stroke: col.stroke || 'none',
          'stroke-width': col.stroke ? 1.2 : 0
        }));
        svg.appendChild(el('text', {
          x: bx + bw / 2, y: lr.y + 16, 'text-anchor': 'middle',
          class: 'af-tl-seg', fill: col.txt
        }, seg.lbl));
      });
    });

    // Live vertical playhead cursor on timeline
    const playhead = el('line', { x1: tlX, y1: 298, x2: tlX, y2: 402, stroke: '#d9621c', 'stroke-width': 2, opacity: 0.45 });
    const playDot = el('circle', { cx: tlX, cy: 298, r: 4.5, fill: '#d9621c' });
    svg.appendChild(playhead);
    svg.appendChild(playDot);

    // Clickable scrub overlay over timeline
    const scrub = el('rect', { x: tlX, y: 294, width: tlW, height: 112, fill: 'transparent', style: 'cursor:ew-resize' });
    scrub.addEventListener('pointerdown', (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * 960;
      progress = Math.max(0, Math.min(0.999, (svgX - tlX) / tlW));
      updateFrame();
    });
    svg.appendChild(scrub);

    // Animated packet pill (hidden when no packet active)
    const pktGroup = el('g', { opacity: 0 });
    const pktRect = el('rect', { x: -64, y: -13, width: 128, height: 26, rx: 13, fill: '#d9621c', stroke: '#fff', 'stroke-width': 2 });
    const pktTxt = el('text', { x: 0, y: 4, 'text-anchor': 'middle', class: 'af-pkt-txt', fill: '#fff' }, '');
    pktGroup.appendChild(pktRect);
    pktGroup.appendChild(pktTxt);
    svg.appendChild(pktGroup);

    dyn = {
      boxes: {
        prod_main: prodMainBox,
        prod_pub: prodPubBox,
        brk_pub: brkPubBox,
        brk_store: brkStoreBox,
        brk_get: brkGetBox,
        cons_pre: consPreBox,
        cons_shm: consShmBox,
        cons_main: consMainBox
      },
      brkStatusBg,
      brkStatusTxt,
      playhead,
      playDot,
      pktGroup,
      pktRect,
      pktTxt,
      tlX,
      tlW
    };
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
    // Move playhead
    const px = dyn.tlX + progress * dyn.tlW;
    dyn.playhead.setAttribute('x1', px);
    dyn.playhead.setAttribute('x2', px);
    dyn.playDot.setAttribute('cx', px);

    // Find active event(s)
    const activeEvs = c.events.filter(e => progress >= e.t0 && progress <= e.t1);
    const curEv = activeEvs[activeEvs.length - 1] || c.events[c.events.length - 1];

    // Reset box highlights
    const activeSet = new Set();
    activeEvs.forEach(e => (e.active || []).forEach(a => activeSet.add(a)));
    Object.entries(dyn.boxes).forEach(([key, box]) => {
      const isAct = activeSet.has(key);
      box.setAttribute('stroke', isAct ? '#d9621c' : '#cbd5e1');
      box.setAttribute('stroke-width', isAct ? '2.4' : '1.3');
    });

    // Update Broker state pill
    if (!c.brokerDim) {
      const st = curEv.brokerState || 'IDLE';
      if (st === 'EVENT_SLEEP') {
        dyn.brkStatusBg.setAttribute('fill', '#eef2ff');
        dyn.brkStatusTxt.setAttribute('fill', '#4338ca');
        dyn.brkStatusTxt.textContent = 'Event.wait() sleeping · lock FREE';
      } else if (st === 'EVENT_WAKE') {
        dyn.brkStatusBg.setAttribute('fill', '#dcfce7');
        dyn.brkStatusTxt.setAttribute('fill', '#166534');
        dyn.brkStatusTxt.textContent = 'PUBLISH landed → Event.set() WAKE!';
      } else if (st === 'STORE_READY') {
        dyn.brkStatusBg.setAttribute('fill', '#e0f2fe');
        dyn.brkStatusTxt.setAttribute('fill', '#075985');
        dyn.brkStatusTxt.textContent = 'Cached in central_data_store';
      } else if (st === 'STORE_HIT') {
        dyn.brkStatusBg.setAttribute('fill', '#dcfce7');
        dyn.brkStatusTxt.setAttribute('fill', '#166534');
        dyn.brkStatusTxt.textContent = 'Served & freed (0 deadlock)';
      } else if (st === 'DUAL_TAG') {
        dyn.brkStatusBg.setAttribute('fill', '#f9eae0');
        dyn.brkStatusTxt.setAttribute('fill', '#b34d11');
        dyn.brkStatusTxt.textContent = 'Isolated slots: tag 9920 || 9921';
      } else {
        dyn.brkStatusBg.setAttribute('fill', '#e2e8f0');
        dyn.brkStatusTxt.setAttribute('fill', '#334155');
        dyn.brkStatusTxt.textContent = 'Idle · broker_lock free';
      }
    }

    // Animate moving packet if current event has one
    const pktEv = activeEvs.find(e => e.packet);
    if (pktEv) {
      const u = Math.max(0, Math.min(1, (progress - pktEv.t0) / Math.max(0.01, pktEv.t1 - pktEv.t0)));
      // Smooth ease-in-out
      const s = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const [x0, y0] = pktEv.packet.from;
      const [x1, y1] = pktEv.packet.to;
      const x = x0 + (x1 - x0) * s;
      const y = y0 + (y1 - y0) * s - Math.sin(s * Math.PI) * 18;
      const label = pktEv.packet.text;
      const w = Math.max(122, label.length * 7.2 + 22);
      dyn.pktRect.setAttribute('x', -w / 2);
      dyn.pktRect.setAttribute('width', w);
      dyn.pktRect.setAttribute('fill', pktEv.packet.color);
      dyn.pktTxt.textContent = label;
      dyn.pktGroup.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
      dyn.pktGroup.setAttribute('opacity', '1');
    } else {
      dyn.pktGroup.setAttribute('opacity', '0');
    }

    phaseEl.textContent = curEv.phase;
  }

  function tick(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = ts - lastTs;
    lastTs = ts;
    if (playing) {
      const c = CASES[activeIdx];
      progress += dt / c.durationMs;
      if (progress >= 1) {
        if (autoCycle) {
          applyCaseUI(activeIdx + 1);
        } else {
          progress = 0;
        }
      }
      updateFrame();
    }
    rafId = requestAnimationFrame(tick);
  }

  // Controls
  tabWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('.af-tab');
    if (!btn) return;
    applyCaseUI(Number(btn.dataset.af));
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
  rafId = requestAnimationFrame(tick);
})();
