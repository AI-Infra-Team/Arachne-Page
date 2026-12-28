/* =========================================================================
   Arachne — Interactive 5-Tier Hardware Topology-Aware Mapper Animation
   Visualizes Spine Switches -> Multi-Rail Leaf Switches -> Dual-Socket
   NUMA Domains (CPU 0 / CPU 1 + UPI Inter-Socket Link + PCIe Gen5) ->
   8 GPUs/Server + NVSwitch 900 GB/s across Paper §IV-C (Fig. 5a/b/c,
   Priority 1–4, NUMA_Dist tie-breaking, and Inter-Cascade co-design).
   ========================================================================= */
(() => {
  const root = document.getElementById('topoMapperDemo');
  if (!root) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text = null) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== null) n.textContent = text;
    return n;
  };

  // Exact polyline interpolation so animated packet orbs glide smoothly
  // along physical hardware links (GPU -> PCIe -> CPU -> UPI -> NIC -> Leaf -> Spine)
  function pointOnPolyline(pts, uRaw) {
    const u = Math.max(0, Math.min(1, uRaw));
    if (pts.length === 1) return pts[0];
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dx, dy);
      segs.push(len);
      total += len;
    }
    if (total < 1e-6) return pts[0];
    let target = u * total;
    for (let i = 0; i < segs.length; i++) {
      if (target <= segs[i] || i === segs.length - 1) {
        const f = segs[i] < 1e-6 ? 0 : target / segs[i];
        return [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f
        ];
      }
      target -= segs[i];
    }
    return pts[pts.length - 1];
  }

  // Fixed symmetric hardware geometry on a 960 x 478 canvas
  const SRV_X = [14, 488]; // Server 1 (Node 0) and Server 2 (Node 1)
  const SPINE_POS = [
    { id: 'SP0', lbl: 'Spine 1', x: 340, y: 58 },
    { id: 'SP1', lbl: 'Spine 2', x: 620, y: 58 }
  ];
  const LEAF_POS = [
    { id: 'L0', lbl: 'Leaf 0', rail: 'Rail A', x: 215, y: 122 },
    { id: 'L1', lbl: 'Leaf 1', rail: 'Rail B', x: 392, y: 122 },
    { id: 'L2', lbl: 'Leaf 2', rail: 'Rail C', x: 568, y: 122 },
    { id: 'L3', lbl: 'Leaf 3', rail: 'Rail D', x: 745, y: 122 }
  ];

  // Build exact node coordinate lookup P[key] = [x, y]
  const P = {};
  SPINE_POS.forEach(s => { P[s.id] = [s.x, s.y]; });
  LEAF_POS.forEach(l => { P[l.id] = [l.x, l.y]; });

  const GPU_LOCAL_DX = [37, 83, 137, 183, 275, 321, 375, 421];
  const NIC_LOCAL_DX = [60, 160, 298, 398];
  const CPU_LOCAL_DX = [106, 352];
  const RAIL_NAMES = ['A', 'B', 'C', 'D'];

  for (let s = 0; s < 2; s++) {
    const sx = SRV_X[s];
    for (let r = 0; r < 4; r++) {
      P[`S${s}N${r}`] = [sx + NIC_LOCAL_DX[r], 229];
      P[`S${s}N${r}_TOP`] = [sx + NIC_LOCAL_DX[r], 216];
      P[`S${s}N${r}_BOT`] = [sx + NIC_LOCAL_DX[r], 242];
    }
    for (let c = 0; c < 2; c++) {
      P[`S${s}C${c}`] = [sx + CPU_LOCAL_DX[c], 271];
    }
    P[`S${s}UPI_L`] = [sx + 196, 271];
    P[`S${s}UPI_R`] = [sx + 262, 271];
    P[`S${s}UPI_MID`] = [sx + 229, 271];
    for (let g = 0; g < 8; g++) {
      const gid = s * 8 + g;
      P[`G${gid}`] = [sx + GPU_LOCAL_DX[g], 324];
      P[`G${gid}_TOP`] = [sx + GPU_LOCAL_DX[g], 304];
      P[`G${gid}_BOT`] = [sx + GPU_LOCAL_DX[g], 344];
      P[`G${gid}_NV`] = [sx + GPU_LOCAL_DX[g], 373];
    }
  }

  const CASES = [
    {
      id: 'p1_nvlink',
      tabNum: '01',
      tabTitle: 'P1 · Intra-Node NVLink',
      tabPct: '67.2%',
      shareLabel: '8,976 / 13,356 cascades (67.2% confined in 1 node)',
      yaml: 'hunyuan/1080p/57/genetic/schedule_0.yaml',
      title: 'Priority 1 · Within-Node Localization → Pure NVSwitch 900 GB/s (0 Network Hops)',
      sub: 'Whenever one server holds ≥ k available GPUs, Mapper confines the entire cascade inside that node so All-to-All / All-Reduce never touches PCIe, NICs, Leaf, or Spine.',
      badge: 'P_intra = 1.000× · NUMA = 0 · 0 NIC Hops',
      badgeTone: 'green',
      durationMs: 7200,
      getState(p) {
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        return {
          stage,
          hudMode: 'P1 · SINGLE-NODE NVSWITCH',
          hudColor: '#166534',
          metrics: [
            ['Split', '0 + 8 (1 Node)'],
            ['Overlap', '1.00 (Local)'],
            ['P_intra', '1.000×'],
            ['NUMA_Dist', '0']
          ],
          spineBypassed: true,
          leafBypassed: true,
          activeGpus: { 8: 'ok', 9: 'ok', 10: 'ok', 11: 'ok', 12: 'ok', 13: 'ok', 14: 'ok', 15: 'ok' },
          activeNics: {},
          activeCpus: {},
          activeUpi: {},
          activeLeaves: {},
          activeSpines: {},
          nvlinkActive: [false, true],
          ibPaths: [],
          intraPaths: [
            { pts: [P.G8_BOT, P.G8_NV, P.G15_NV, P.G15_BOT], col: '#0d9488', w: 3.0, orbs: 3, speed: 1.4 },
            { pts: [P.G14_BOT, P.G14_NV, P.G9_NV, P.G9_BOT], col: '#16a34a', w: 2.6, orbs: 3, speed: 1.25 }
          ],
          callouts: [
            { x: 717, y: 292, txt: '900 GB/s NVSwitch All-to-All (0 PCIe / NIC)', bg: '#ecfdf5', stroke: '#16a34a', fg: '#166534' }
          ],
          stages: [
            { lbl: '1 · Check Node (8 ≥ SP=8)', fill: '#f0fdf4', stroke: '#16a34a', txt: '#166534' },
            { lbl: '2 · Lock S2 GPUs [8..15]', fill: '#ecfdf5', stroke: '#0d9488', txt: '#115e59' },
            { lbl: '3 · Bypass NIC & Switches', fill: '#eff6ff', stroke: '#3b82f6', txt: '#1e3a8a' },
            { lbl: '4 · 900 GB/s NVSwitch', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' }
          ],
          narrator: [
            '1 · Mapper scans per-server availability first: Server 2 has all 8 GPUs [G8..G15] free at t_start, satisfying SP=8 locally.',
            '2 · Priority 1 locks the cascade onto Server 2 [G8..G15] (67.2% of all cascades across the 1,435-schedule corpus stay intra-node).',
            '3 · Both CPU sockets (NUMA 0/1), all 4 PCIe roots/NICs, Leaf 0–3, and Spine 1–2 are 100% bypassed — zero fabric contention.',
            '4 · Ulysses All-to-All runs exclusively across the 900 GB/s NVSwitch backplane at baseline penalty P_intra = 1.000× and NUMA_Dist = 0.'
          ][stage]
        };
      }
    },
    {
      id: 'fig5a_unbal',
      tabNum: '02',
      tabTitle: 'Fig. 5a · Unbalanced 1+3',
      tabPct: 'Hotspot 🔥',
      shareLabel: 'Paper Fig. 5(a) Anti-Pattern · Asymmetric 1+3 Cross-Node Funnel',
      yaml: 'Paper §IV-C Example 4 · Fig. 5(a)',
      title: 'Anti-Pattern (Paper Fig. 5a) · Unbalanced 1+3 Placement Funnels 3× Traffic into One NIC',
      sub: 'Placing 1 rail on Server 1 (G0 → NIC 0) and 3 rails on Server 2 (G10, G12, G14 → NICs 1, 2, 3) concentrates all egress/ingress onto NIC 0 → Leaf 0 → Spine 1.',
      badge: 'overlap = 0.00 · P_intra = 1.211× · 🔥 Bottleneck',
      badgeTone: 'amber',
      durationMs: 7800,
      getState(p) {
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        return {
          stage,
          hudMode: 'FIG. 5(a) · 1+3 FUNNEL HOTSPOT',
          hudColor: '#b91c1c',
          metrics: [
            ['Split', '1 + 3 (Asym!)'],
            ['Overlap', '0 / 3 = 0.00'],
            ['P_intra', '1.211× (+21%)'],
            ['NUMA_Dist', '∞ (I = ∅)']
          ],
          spineBypassed: false,
          leafBypassed: false,
          activeGpus: { 0: 'hot', 10: 'warn', 12: 'warn', 14: 'warn' },
          activeNics: { S0N0: 'hot', S1N1: 'warn', S1N2: 'warn', S1N3: 'warn' },
          activeCpus: { S0C0: 'hot', S1C0: 'warn', S1C1: 'warn' },
          activeUpi: {},
          activeLeaves: { L0: 'hot', L1: 'warn', L2: 'warn', L3: 'warn' },
          activeSpines: { SP0: 'hot', SP1: 'warn' },
          nvlinkActive: [false, true],
          ibPaths: [
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.SP0, P.L1, P.S1N1_TOP, [P.S1N1[0], 271], [P.G10[0], 271], P.G10_TOP], col: '#dc2626', w: 3.0, orbs: 3, speed: 0.78 },
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.SP0, P.L2, P.S1N2_TOP, [P.S1N2[0], 271], [P.G12[0], 271], P.G12_TOP], col: '#ef4444', w: 2.6, orbs: 2, speed: 0.72 },
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.SP1, P.L3, P.S1N3_TOP, [P.S1N3[0], 271], [P.G14[0], 271], P.G14_TOP], col: '#f97316', w: 2.4, orbs: 2, speed: 0.68 }
          ],
          intraPaths: [
            { pts: [P.G10_BOT, P.G10_NV, P.G14_NV, P.G14_BOT], col: '#64748b', w: 1.8, orbs: 1, speed: 1.15 }
          ],
          callouts: [
            { x: 145, y: 162, txt: '🔥 3× Traffic Funnel on PCIe / NIC 0 / Leaf 0!', bg: '#fef2f2', stroke: '#dc2626', fg: '#991b1b' },
            { x: 242, y: 84,  txt: '🔥 Uplink Hotspot', bg: '#fef2f2', stroke: '#dc2626', fg: '#991b1b' }
          ],
          stages: [
            { lbl: '1 · Greedy 1+3 GPU Split', fill: '#fef2f2', stroke: '#ef4444', txt: '#b91b1b' },
            { lbl: '2 · 3× Funnel on S1 NIC 0', fill: '#fee2e2', stroke: '#dc2626', txt: '#991b1b' },
            { lbl: '3 · Leaf 0 → Spine Hotspot', fill: '#ffedd5', stroke: '#ea580c', txt: '#9a3412' },
            { lbl: '4 · Pruned by Priority 2', fill: '#fef3c7', stroke: '#d97706', txt: '#92400e' }
          ],
          narrator: [
            '1 · Topology-blind greedy placement grabs 1 GPU on Server 1 (G0, Rail A) and 3 GPUs across Rails B, C, D on Server 2.',
            '2 · In All-to-All, G0 must send/receive to all 3 remote GPUs simultaneously — funneling 3× bandwidth through one PCIe bus and NIC 0 (🔥).',
            '3 · Because S_0={A} and S_1={B,C,D} share zero rails (I=∅), Leaf 0 must push all 3 flows up to Spine 1/2 before fanning down to Leaf 1–3.',
            '4 · Denominator max(|S_0|,|S_1|)=3 drives overlap=0.00 and P_intra=1.211× (+21.1% step slowdown) — rejected by Priority 2!'
          ][stage]
        };
      }
    },
    {
      id: 'fig5b_bal_mis',
      tabNum: '03',
      tabTitle: 'Fig. 5b · 2+2 Misaligned',
      tabPct: 'Spine Hop',
      shareLabel: 'Paper Fig. 5(b) · Balanced 2+2 Split but Disjoint NIC Rails {A,B} vs {C,D}',
      yaml: 'Paper §IV-C Example 5 · Fig. 5(b)',
      title: 'Priority 2 Only (Paper Fig. 5b) · Balanced 2+2 Relieves NIC Hotspot, Still Hits Spine',
      sub: 'Server 1 uses NUMA 0 Rails {A,B} (G0–G3 → NIC 0,1) while Server 2 uses NUMA 1 Rails {C,D} (G12–G15 → NIC 2,3). Balanced egress, but 100% of cross-node traffic climbs Spine.',
      badge: 'overlap = 0.00 · P_intra = 1.211× · 2-Tier Spine Hop',
      badgeTone: 'amber',
      durationMs: 7600,
      getState(p) {
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        return {
          stage,
          hudMode: 'FIG. 5(b) · 2+2 MISALIGNED RAILS',
          hudColor: '#b45309',
          metrics: [
            ['Split', '4 + 4 (2+2)'],
            ['Overlap', '0 / 2 = 0.00'],
            ['P_intra', '1.211×'],
            ['NUMA_Dist', '∞ (I = ∅)']
          ],
          spineBypassed: false,
          leafBypassed: false,
          activeGpus: { 0: 'warn', 1: 'warn', 2: 'warn', 3: 'warn', 12: 'warn', 13: 'warn', 14: 'warn', 15: 'warn' },
          activeNics: { S0N0: 'warn', S0N1: 'warn', S1N2: 'warn', S1N3: 'warn' },
          activeCpus: { S0C0: 'warn', S1C1: 'warn' },
          activeUpi: {},
          activeLeaves: { L0: 'warn', L1: 'warn', L2: 'warn', L3: 'warn' },
          activeSpines: { SP0: 'warn', SP1: 'warn' },
          nvlinkActive: [true, true],
          ibPaths: [
            { pts: [P.G1_TOP, [P.G1[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.SP0, P.L2, P.S1N2_TOP, [P.S1N2[0], 271], [P.G12[0], 271], P.G12_TOP], col: '#d97706', w: 2.6, orbs: 2, speed: 0.9 },
            { pts: [P.G2_TOP, [P.G2[0], 271], [P.S0N1[0], 271], P.S0N1_TOP, P.L1, P.SP1, P.L3, P.S1N3_TOP, [P.S1N3[0], 271], [P.G15[0], 271], P.G15_TOP], col: '#ea580c', w: 2.6, orbs: 2, speed: 0.85 }
          ],
          intraPaths: [
            { pts: [P.G0_BOT, P.G0_NV, P.G3_NV, P.G3_BOT], col: '#64748b', w: 2.0, orbs: 1, speed: 1.2 },
            { pts: [P.G12_BOT, P.G12_NV, P.G15_NV, P.G15_BOT], col: '#64748b', w: 2.0, orbs: 1, speed: 1.2 }
          ],
          callouts: [
            { x: 480, y: 24, txt: '', bg: 'transparent', stroke: 'transparent', fg: 'transparent' },
            { x: 480, y: 90, txt: 'Rail Mismatch {A,B} vs {C,D} → Forced Spine Traversal!', bg: '#fffbeb', stroke: '#d97706', fg: '#92400e' }
          ],
          stages: [
            { lbl: '1 · Symmetric 4+4 Split', fill: '#fffbeb', stroke: '#d97706', txt: '#92400e' },
            { lbl: '2 · Rails {A,B} vs {C,D}', fill: '#ffedd5', stroke: '#ea580c', txt: '#9a3412' },
            { lbl: '3 · Forced Spine Detour', fill: '#fef2f2', stroke: '#ef4444', txt: '#b91c1c' },
            { lbl: '4 · Outranked by Rail-Align', fill: '#f3f4f6', stroke: '#6b7280', txt: '#374151' }
          ],
          narrator: [
            '1 · Priority 2 enforces a balanced 4+4 GPU split (2 NIC rails per server), eliminating the single-NIC fire bottleneck of Fig. 5(a).',
            '2 · However, Server 1 uses NICs {0,1} (Leaf 0, Leaf 1) while Server 2 uses NICs {2,3} (Leaf 2, Leaf 3) — intersection I = {A,B} ∩ {C,D} = ∅.',
            '3 · Because Leaf 0/1 have no direct downlink to Server 2 NICs 2/3, 100% of inter-node All-to-All traffic must climb through Spine 1 & Spine 2.',
            '4 · Spine traversal incurs higher hop latency and cross-job contention (overlap=0.00, P_intra=1.211×), motivating Priority 3 NIC coordination.'
          ][stage]
        };
      }
    },
    {
      id: 'fig5c_nic_coord',
      tabNum: '04',
      tabTitle: 'P3 / Fig. 5c · NIC-Aligned',
      tabPct: '−13.7% Step',
      shareLabel: 'hunyuan/360p/129/genetic/schedule_1.yaml · GPUs [0..3, 8..11] (overlap=1.00)',
      yaml: 'hunyuan/360p/129/genetic/schedule_1.yaml',
      title: 'Priority 3 (Paper Fig. 5c) · NIC-Coordinated Placement Confines Traffic to Leaf 0–1',
      sub: 'Both servers select GPUs [0..3] & [8..11] on Rails {A,B} (NUMA 0). Same-numbered NICs share the same Leaf switch — 1-hop Leaf-direct routing, 0 Spine traffic!',
      badge: 'overlap = 1.00 · P_intra = 1.048× · 0 Spine Hops',
      badgeTone: 'green',
      durationMs: 7600,
      getState(p) {
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        return {
          stage,
          hudMode: 'P3 / FIG. 5(c) · LEAF-DIRECT RAILS',
          hudColor: '#166534',
          metrics: [
            ['Split', '4 + 4 (Aligned)'],
            ['Overlap', '2 / 2 = 1.00'],
            ['P_intra', '1.048× ★'],
            ['NUMA_Dist', '0']
          ],
          spineBypassed: true,
          leafBypassed: false,
          activeGpus: { 0: 'ok', 1: 'ok', 2: 'ok', 3: 'ok', 8: 'ok', 9: 'ok', 10: 'ok', 11: 'ok' },
          activeNics: { S0N0: 'ok', S0N1: 'ok', S1N0: 'ok', S1N1: 'ok' },
          activeCpus: { S0C0: 'ok', S1C0: 'ok' },
          activeUpi: {},
          activeLeaves: { L0: 'ok', L1: 'ok' },
          activeSpines: {},
          nvlinkActive: [true, true],
          ibPaths: [
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.S1N0_TOP, [P.S1N0[0], 271], [P.G8[0], 271], P.G8_TOP], col: '#16a34a', w: 2.8, orbs: 3, speed: 1.3 },
            { pts: [P.G10_TOP, [P.G10[0], 271], [P.S1N1[0], 271], P.S1N1_TOP, P.L1, P.S0N1_TOP, [P.S0N1[0], 271], [P.G2[0], 271], P.G2_TOP], col: '#0d9488', w: 2.8, orbs: 3, speed: 1.25 }
          ],
          intraPaths: [
            { pts: [P.G0_BOT, P.G0_NV, P.G3_NV, P.G3_BOT], col: '#0d9488', w: 2.2, orbs: 2, speed: 1.35 },
            { pts: [P.G8_BOT, P.G8_NV, P.G11_NV, P.G11_BOT], col: '#0d9488', w: 2.2, orbs: 2, speed: 1.35 }
          ],
          callouts: [
            { x: 304, y: 158, txt: '1-Hop Leaf 0/1 Turnaround · Spine 100% Bypassed!', bg: '#ecfdf5', stroke: '#16a34a', fg: '#166534' }
          ],
          stages: [
            { lbl: '1 · Match Mask 0011 & 0011', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
            { lbl: '2 · Co-locate in NUMA 0', fill: '#f0fdfa', stroke: '#0d9488', txt: '#115e59' },
            { lbl: '3 · 1-Hop Leaf 0/1 Switch', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
            { lbl: '4 · P_intra → 1.048×', fill: '#f0fdf4', stroke: '#15803d', txt: '#14532d' }
          ],
          narrator: [
            '1 · score_bitmask() intersects Server 1 mask 0b0011 {A,B} & Server 2 mask 0b0011 {A,B} → overlap = 2/2 = 1.00.',
            '2 · Inside each server, GPUs [0..3] and [8..11] all reside under CPU 0 (NUMA 0), keeping PCIe Gen5 paths strictly local (NUMA_Dist = 0).',
            '3 · Server 1 NIC 0 ↔ Leaf 0 ↔ Server 2 NIC 0 and NIC 1 ↔ Leaf 1 ↔ NIC 1 resolve in 1 switch hop — Spine 1 & 2 carry 0 packets!',
            '4 · Cross-node penalty drops from 1.211× to 1.048× (saving 13.7% end-to-end 1080p iteration time when intra-cascade mapping is enabled).'
          ][stage]
        };
      }
    },
    {
      id: 'p4_numa_tie',
      tabNum: '05',
      tabTitle: 'P4 · NUMA & CPU Tie-Break',
      tabPct: 'd=1 vs d=2',
      shareLabel: 'Priority 4 Tie-Breaker · Same overlap=0.50 (P_intra=1.101×) → NUMA_Dist 4 vs 3',
      yaml: 'TopologyModel.calculate_numa_distance (L132–177)',
      title: 'Priority 4 · Intra-Server CPU Socket / NUMA Tie-Breaker When NIC Overlap Ties',
      sub: 'Watch Server 2 compare two overlap=0.50 candidates (Core I={A} on NUMA 0): Candidate B picks Rail D on CPU 1 (crosses UPI d=2 → Dist=4) vs Winner A picking Rail B on CPU 0 (same NUMA d=1 → Dist=3)!',
      badge: 'Tied overlap=0.50 → (1.101×, Dist=3) Wins!',
      badgeTone: 'indigo',
      durationMs: 9200,
      getState(p) {
        const isWinner = p >= 0.50;
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        if (!isWinner) {
          // First half: Candidate B (Server 1 {A,C} + Server 2 {A,D} -> BOTH overflow rails cross UPI d=2 -> NUMA_Dist = 2 + 2 = 4)
          return {
            stage,
            hudMode: 'CANDIDATE B (PRUNED) · CROSS-UPI',
            hudColor: '#b91c1c',
            metrics: [
              ['Core I', '{A} (Leaf 0)'],
              ['Overlap', '1 / 2 = 0.50'],
              ['P_intra', '1.101× (Tied)'],
              ['NUMA_Dist', '2 + 2 = 4']
            ],
            spineBypassed: true,
            leafBypassed: false,
            activeGpus: { 0: 'ok', 1: 'ok', 4: 'warn', 5: 'warn', 8: 'ok', 9: 'ok', 14: 'hot', 15: 'hot' },
            activeNics: { S0N0: 'ok', S0N2: 'warn', S1N0: 'ok', S1N3: 'hot' },
            activeCpus: { S0C0: 'ok', S0C1: 'warn', S1C0: 'hot', S1C1: 'hot' },
            activeUpi: { 0: 'warn', 1: 'hot' },
            activeLeaves: { L0: 'ok' },
            activeSpines: {},
            nvlinkActive: [true, true],
            ibPaths: [
              // Core Leaf 0 direct highway between Rail A (S0N0) and Rail A (S1N0)
              { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.S1N0_TOP, [P.S1N0[0], 271], [P.G8[0], 271], P.G8_TOP], col: '#0d9488', w: 2.6, orbs: 2, speed: 1.2 },
              // Server 2 Cross-NUMA path: G14/15 (Rail D, CPU 1) -> UPI (d=2) -> CPU 0 -> Core NIC 0 (Rail A) -> Leaf 0!
              { pts: [P.G14_TOP, [P.G14[0], 271], P.S1UPI_R, P.S1UPI_L, [P.S1N0[0], 271], P.S1N0_TOP, P.L0], col: '#dc2626', w: 3.0, orbs: 3, speed: 0.82 },
              // Server 1 Cross-NUMA path: G4/5 (Rail C, CPU 1) -> UPI (d=2) -> CPU 0 -> Core NIC 0
              { pts: [P.G4_TOP, [P.G4[0], 271], P.S0UPI_R, P.S0UPI_L, [P.S0N0[0], 271], P.S0N0_TOP], col: '#d97706', w: 2.4, orbs: 2, speed: 0.85 }
            ],
            intraPaths: [
              { pts: [P.G0_BOT, P.G0_NV, P.G5_NV, P.G5_BOT], col: '#64748b', w: 1.8, orbs: 1, speed: 1.2 },
              { pts: [P.G8_BOT, P.G8_NV, P.G15_NV, P.G15_BOT], col: '#64748b', w: 1.8, orbs: 1, speed: 1.2 }
            ],
            callouts: [
              { x: 717, y: 249, txt: '✗ Rail D (NUMA 1) → UPI (d=2) → Core Rail A (NUMA 0)', bg: '#fef2f2', stroke: '#dc2626', fg: '#991b1b' },
              { x: 243, y: 249, txt: 'S1: Rail C → A (d=2)', bg: '#fffbeb', stroke: '#d97706', fg: '#92400e' }
            ],
            stages: [
              { lbl: '1 · Cand B: S2 Rails {A,D}', fill: '#fef2f2', stroke: '#dc2626', txt: '#991b1b' },
              { lbl: '2 · Cross-UPI (Dist = 4)', fill: '#fee2e2', stroke: '#dc2626', txt: '#991b1b' },
              { lbl: '3 · Win A: S2 Rails {A,B}', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
              { lbl: '4 · Same CPU 0 (Dist = 3 ★)', fill: '#ecfdf5', stroke: '#0d9488', txt: '#115e59' }
            ],
            narrator: stage === 0
              ? '1 · Fragmented cluster state: Server 1 only has {Rail A, Rail C} free, fixing Core Intersection I = {A} (Leaf 0 on NUMA 0) and overlap = 0.50.'
              : '2 · Candidate B picks Server 2 [G8,G9 (Rail A) + G14,G15 (Rail D on CPU 1)] → overflow Rail D crosses CPU 1 ↔ UPI (d=2) ↔ CPU 0! NUMA_Dist = 2 + 2 = 4.'
          };
        }
        // Second half: Candidate A Winner (Server 1 {A,C} + Server 2 {A,B} -> Server 2 stays 100% inside CPU 0 / NUMA 0, d=1 -> NUMA_Dist = 2 + 1 = 3!)
        return {
          stage,
          hudMode: 'WINNER A ★ · SAME-SOCKET CPU 0',
          hudColor: '#166534',
          metrics: [
            ['Core I', '{A} (Leaf 0)'],
            ['Overlap', '1 / 2 = 0.50'],
            ['P_intra', '1.101× (Tied)'],
            ['NUMA_Dist', '2 + 1 = 3 ★']
          ],
          spineBypassed: true,
          leafBypassed: false,
          activeGpus: { 0: 'ok', 1: 'ok', 4: 'warn', 5: 'warn', 8: 'ok', 9: 'ok', 10: 'ok', 11: 'ok', 14: 'ghost', 15: 'ghost' },
          activeNics: { S0N0: 'ok', S0N2: 'warn', S1N0: 'ok', S1N1: 'ok' },
          activeCpus: { S0C0: 'ok', S0C1: 'warn', S1C0: 'ok' },
          activeUpi: { 0: 'warn' },
          activeLeaves: { L0: 'ok' },
          activeSpines: {},
          nvlinkActive: [true, true],
          ibPaths: [
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.S1N0_TOP, [P.S1N0[0], 271], [P.G8[0], 271], P.G8_TOP], col: '#16a34a', w: 2.8, orbs: 2, speed: 1.3 },
            // Server 2 Intra-NUMA path: G10/11 (Rail B, CPU 0) -> CPU 0 PCIe Switch (d=1, NO UPI!) -> Core NIC 0 (Rail A) -> Leaf 0!
            { pts: [P.G10_TOP, [P.G10[0], 271], [P.S1N0[0], 271], P.S1N0_TOP, P.L0], col: '#16a34a', w: 3.0, orbs: 3, speed: 1.35 },
            { pts: [P.G4_TOP, [P.G4[0], 271], P.S0UPI_R, P.S0UPI_L, [P.S0N0[0], 271], P.S0N0_TOP], col: '#d97706', w: 2.2, orbs: 2, speed: 0.88 }
          ],
          intraPaths: [
            { pts: [P.G0_BOT, P.G0_NV, P.G5_NV, P.G5_BOT], col: '#64748b', w: 1.8, orbs: 1, speed: 1.2 },
            { pts: [P.G8_BOT, P.G8_NV, P.G11_NV, P.G11_BOT], col: '#0d9488', w: 2.0, orbs: 2, speed: 1.3 }
          ],
          callouts: [
            { x: 632, y: 249, txt: '★ Same CPU 0 / NUMA 0 (Rail B → A, d=1 · 0 UPI!)', bg: '#ecfdf5', stroke: '#16a34a', fg: '#166534' },
            { x: 243, y: 249, txt: 'S1: Rail C → A (d=2)', bg: '#fffbeb', stroke: '#d97706', fg: '#92400e' }
          ],
          stages: [
            { lbl: '1 · Cand B: S2 Rails {A,D}', fill: '#fef2f2', stroke: '#dc2626', txt: '#991b1b' },
            { lbl: '2 · Cross-UPI (Dist = 4)', fill: '#fee2e2', stroke: '#dc2626', txt: '#991b1b' },
            { lbl: '3 · Win A: S2 Rails {A,B}', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
            { lbl: '4 · Same CPU 0 (Dist = 3 ★)', fill: '#ecfdf5', stroke: '#0d9488', txt: '#115e59' }
          ],
          narrator: stage === 2
            ? '3 · Candidate A instead picks Server 2 [G8,G9 (Rail A) + G10,G11 (Rail B)] — both inside CPU 0 (NUMA 0), shutting off Server 2 UPI completely!'
            : '4 · Lexicographic sort (P_intra, NUMA_Dist): (1.101×, 3) < (1.101×, 4) → Winner A eliminates Server 2 cross-socket traversal via 4-bit score_bitmask().'
        };
      }
    },
    {
      id: 'inter_cascade',
      tabNum: '06',
      tabTitle: 'Inter · Cache & CPU Broker',
      tabPct: '79.2% Hit',
      shareLabel: '5,705 / 7,206 VAE→DiT edges overlap in-place; 1,501 disjoint co-locate CPU Broker',
      yaml: 'scheduler.py:1798–1845 (_inter_affinity_candidates)',
      title: 'Inter-Cascade Placement · 1st: GPU Cache Overlap (0-Copy); 2nd: Consumer-Node CPU Broker',
      sub: 'Phase 1–2 shows in-place expansion (VAE [G0..G5] → DiT [G0..G7] via NVSwitch, Δ_inter ≈ 0). Phase 3–4 shows disjoint fallback pinning Gloo Broker on Server 2 CPU 0 for 8× intra-node PCIe H2D!',
      badge: '79.2% In-Place Hit · 58.4% 0-IPC CPU Broker',
      badgeTone: 'teal',
      durationMs: 9200,
      getState(p) {
        const isDisjoint = p >= 0.50;
        const stage = p < 0.25 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        if (!isDisjoint) {
          return {
            stage,
            hudMode: 'INTER PRIMARY · 0-COPY HBM CACHE',
            hudColor: '#0f766e',
            metrics: [
              ['VAE→DiT', '[0..5]→[0..7]'],
              ['Overlap', '6 / 8 Cached'],
              ['Miss M', '{G6, G7} Local'],
              ['Δ_inter', '0.005 · T_prod']
            ],
            spineBypassed: true,
            leafBypassed: true,
            activeGpus: { 0: 'cache', 1: 'cache', 2: 'cache', 3: 'cache', 4: 'cache', 5: 'cache', 6: 'ok', 7: 'ok' },
            activeNics: {},
            activeCpus: {},
            activeUpi: {},
            activeLeaves: {},
            activeSpines: {},
            nvlinkActive: [true, false],
            ibPaths: [],
            intraPaths: [
              { pts: [P.G0_BOT, P.G0_NV, P.G6_NV, P.G6_BOT], col: '#0d9488', w: 3.0, orbs: 3, speed: 1.4 },
              { pts: [P.G3_BOT, P.G3_NV, P.G7_NV, P.G7_BOT], col: '#16a34a', w: 2.8, orbs: 2, speed: 1.35 }
            ],
            callouts: [
              { x: 243, y: 292, txt: 'G0–G5: 0-Copy HBM Cache Hit · G6–G7: NVSwitch Fill!', bg: '#f0fdfa', stroke: '#0d9488', fg: '#115e59' }
            ],
            stages: [
              { lbl: '1 · Affinity Fill [G0..7]', fill: '#f0fdfa', stroke: '#0d9488', txt: '#115e59' },
              { lbl: '2 · 0-Copy + NVSwitch Fill', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
              { lbl: '3 · Disjoint → S2 Broker', fill: '#eff6ff', stroke: '#2563eb', txt: '#1e3a8a' },
              { lbl: '4 · 8× Parallel PCIe H2D', fill: '#fff7ed', stroke: '#d9621c', txt: '#9a3412' }
            ],
            narrator: stage === 0
              ? '1 · Primary Inter-Cascade Rule: _inter_affinity_candidates() keeps VAE GPUs [G0..G5] and fills expansion slots [G6,G7] on Server 1 first.'
              : '2 · GPUs [G0..G5] act as a distributed HBM cache (0-copy), broadcasting to [G6,G7] over 900 GB/s NVSwitch (Δ_inter = 0.02·T_prod·2/8, 0 NIC traffic).'
          };
        }
        return {
          stage,
          hudMode: 'INTER 2ND · CO-LOCATED S2 BROKER',
          hudColor: '#1e3a8a',
          metrics: [
            ['VAE→DiT', 'S1→S2 [8..15]'],
            ['Broker', 'S2 CPU 0 ★'],
            ['GET Path', '0-IPC Local'],
            ['H2D', '8× PCIe Gen5']
          ],
          spineBypassed: true,
          leafBypassed: false,
          activeGpus: { 0: 'cache', 1: 'cache', 8: 'ok', 9: 'ok', 10: 'ok', 11: 'ok', 12: 'ok', 13: 'ok', 14: 'ok', 15: 'ok' },
          activeNics: { S0N0: 'ok', S1N0: 'ok' },
          activeCpus: { S0C0: 'ok', S1C0: 'broker', S1C1: 'broker' },
          activeUpi: {},
          activeLeaves: { L0: 'ok' },
          activeSpines: {},
          nvlinkActive: [false, true],
          ibPaths: [
            // Async Gloo publish from Server 1 CPU 0 -> NIC 0 -> Leaf 0 -> Server 2 NIC 0 -> Server 2 CPU 0 Pinned Host Pool
            { pts: [P.G0_TOP, [P.G0[0], 271], [P.S0N0[0], 271], P.S0N0_TOP, P.L0, P.S1N0_TOP, [P.S1N0[0], 271], P.S1C0], col: '#2563eb', w: 2.8, orbs: 3, speed: 1.15 }
          ],
          intraPaths: [
            // 8x parallel intra-node PCIe H2D from Server 2 CPU 0 / CPU 1 ShM down into G8..G15!
            { pts: [P.S1C0, [P.G8[0], 271], P.G8_TOP], col: '#d9621c', w: 2.4, orbs: 2, speed: 1.4 },
            { pts: [P.S1C0, [P.G11[0], 271], P.G11_TOP], col: '#d9621c', w: 2.4, orbs: 2, speed: 1.4 },
            { pts: [P.S1C1, [P.G12[0], 271], P.G12_TOP], col: '#d9621c', w: 2.4, orbs: 2, speed: 1.4 },
            { pts: [P.S1C1, [P.G15[0], 271], P.G15_TOP], col: '#d9621c', w: 2.4, orbs: 2, speed: 1.4 }
          ],
          callouts: [
            { x: 642, y: 249, txt: '★ Broker Co-located on S2 CPU (/dev/shm → 8× PCIe H2D)', bg: '#eff6ff', stroke: '#2563eb', fg: '#1e3a8a' }
          ],
          stages: [
            { lbl: '1 · Affinity Fill [G0..7]', fill: '#f0fdfa', stroke: '#0d9488', txt: '#115e59' },
            { lbl: '2 · 0-Copy + NVSwitch Fill', fill: '#ecfdf5', stroke: '#16a34a', txt: '#166534' },
            { lbl: '3 · Disjoint → S2 Broker', fill: '#eff6ff', stroke: '#2563eb', txt: '#1e3a8a' },
            { lbl: '4 · 8× Parallel PCIe H2D', fill: '#fff7ed', stroke: '#d9621c', txt: '#9a3412' }
          ],
          narrator: stage === 2
            ? '3 · Secondary Rule (when disjoint): Producer on S1 [G0,G1] streams async CPU Gloo over Leaf 0 directly into the Broker co-located on Server 2 CPU 0.'
            : '4 · When DiT [G8..G15] launches on Server 2, Consumer Leader == Broker (0-IPC hit) and all 8 GPUs pull slices in parallel over local PCIe Gen5!'
        };
      }
    }
  ];

  // DOM Elements
  const tabWrap = document.getElementById('tmTabs');
  const svg = document.getElementById('tmSvg');
  const titleEl = document.getElementById('tmTitle');
  const subEl = document.getElementById('tmSub');
  const yamlEl = document.getElementById('tmYaml');
  const shareEl = document.getElementById('tmShare');
  const badgeEl = document.getElementById('tmBadge');
  const phaseEl = document.getElementById('tmPhase');
  const playBtn = document.getElementById('tmPlayBtn');
  const replayBtn = document.getElementById('tmReplayBtn');
  const autoBtn = document.getElementById('tmAutoBtn');
  const prevBtn = document.getElementById('tmPrevBtn');
  const nextBtn = document.getElementById('tmNextBtn');

  CASES.forEach((c, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'af-tab' + (idx === 3 ? ' active' : '');
    b.setAttribute('role', 'tab');
    b.dataset.tm = String(idx);
    b.innerHTML = `<span class="af-tab-num mono">${c.tabNum}</span><span class="af-tab-name">${c.tabTitle}</span><span class="af-tab-pct mono">${c.tabPct}</span>`;
    tabWrap.appendChild(b);
  });

  // Start on Tab 05 (idx 4: NUMA & CPU Tie-Breaker) or Tab 04? Let's start on Tab 05 (idx 4) or Tab 04 (idx 3)?
  // Wait: starting on Tab 05 (idx=4, P4 NUMA & CPU Tie-Break) immediately showcases ALL 5 layers (Leaf + NUMA + CPU + UPI + GPU) moving right out of the box!
  let activeIdx = 4;
  let progress = 0;
  let orbClock = 0;
  let playing = true;
  let autoCycle = false;
  let lastTs = null;
  let els = null;

  // Build static 5-tier SVG skeleton once, then smoothly update styles & flowing packet orbs at 60 fps!
  function initSkeleton() {
    svg.innerHTML = '';

    // Background canvas
    svg.appendChild(el('rect', { x: 0, y: 0, width: 960, height: 478, rx: 8, fill: '#fcfbf9' }));

    // -----------------------------------------------------------------
    // 0. Top Live Telemetry & Formula HUD (y = 6..36)
    // -----------------------------------------------------------------
    svg.appendChild(el('rect', { x: 10, y: 6, width: 940, height: 30, rx: 6, fill: '#fffdfa', stroke: '#e6e0d9', 'stroke-width': 1 }));
    const hudTitle = el('text', { x: 22, y: 25, class: 'af-node-hdr', fill: '#166534' }, '');
    svg.appendChild(hudTitle);

    const metricChips = [];
    const chipXs = [350, 500, 650, 800];
    for (let i = 0; i < 4; i++) {
      const bx = chipXs[i];
      const rect = el('rect', { x: bx, y: 10, width: 142, height: 22, rx: 4, fill: '#f5f2ec', stroke: '#e2dcd3', 'stroke-width': 1 });
      const txt = el('text', { x: bx + 71, y: 24.5, 'text-anchor': 'middle', class: 'tm-hud-kv', fill: '#232328' }, '');
      svg.appendChild(rect);
      svg.appendChild(txt);
      metricChips.push({ rect, txt });
    }

    // Left-edge subtle tier labels so the 5 hardware tiers read instantly
    const tierTags = [
      [14, 61, 'SPINE'],
      [14, 125, 'LEAF']
    ];
    tierTags.forEach(([tx, ty, lbl]) => {
      svg.appendChild(el('text', { x: tx, y: ty, class: 'tm-tier-tag', fill: '#9c968e' }, lbl));
    });

    // -----------------------------------------------------------------
    // 1. Base Passive Multi-Rail Fat-Tree Wires (Spine <-> Leaf <-> NIC)
    // -----------------------------------------------------------------
    const baseWireGroup = el('g', {});
    SPINE_POS.forEach(sp => {
      LEAF_POS.forEach(lf => {
        baseWireGroup.appendChild(el('line', {
          x1: sp.x, y1: sp.y + 14, x2: lf.x, y2: lf.y - 15,
          stroke: '#ded8cf', 'stroke-width': 1.25, 'stroke-dasharray': '3 3'
        }));
      });
    });
    for (let s = 0; s < 2; s++) {
      for (let r = 0; r < 4; r++) {
        const lf = LEAF_POS[r];
        const nicTop = P[`S${s}N${r}_TOP`];
        baseWireGroup.appendChild(el('line', {
          x1: lf.x, y1: lf.y + 15, x2: nicTop[0], y2: nicTop[1],
          stroke: '#dcd6cd', 'stroke-width': 1.3
        }));
      }
    }
    svg.appendChild(baseWireGroup);

    // Layer for glowing active wires (drawn above passive wires, below switch/chip boxes)
    const activeWireLayer = el('g', {});
    svg.appendChild(activeWireLayer);

    // -----------------------------------------------------------------
    // 2. Spine Switches (y = 44..72) & Leaf Switches (y = 107..137)
    // -----------------------------------------------------------------
    const spineBoxes = {};
    SPINE_POS.forEach(sp => {
      const g = el('g', {});
      const rect = el('rect', { x: sp.x - 58, y: sp.y - 14, width: 116, height: 28, rx: 6, fill: '#fff', stroke: '#bfb8ae', 'stroke-width': 1.3 });
      const txt = el('text', { x: sp.x, y: sp.y + 4, 'text-anchor': 'middle', class: 'tm-sw-lbl', fill: '#27272a' }, `${sp.lbl} (Core)`);
      g.appendChild(rect);
      g.appendChild(txt);
      svg.appendChild(g);
      spineBoxes[sp.id] = { g, rect, txt };
    });

    const spineBypassBadge = el('g', { opacity: 0 });
    spineBypassBadge.appendChild(el('rect', { x: 398, y: 45, width: 164, height: 24, rx: 12, fill: '#ecfdf5', stroke: '#16a34a', 'stroke-width': 1.3 }));
    spineBypassBadge.appendChild(el('text', { x: 480, y: 60.5, 'text-anchor': 'middle', class: 'tm-pill-lbl', fill: '#166534' }, '✓ SPINE BYPASSED (0 Hops)'));
    svg.appendChild(spineBypassBadge);

    const leafBoxes = {};
    LEAF_POS.forEach(lf => {
      const g = el('g', {});
      const rect = el('rect', { x: lf.x - 58, y: lf.y - 15, width: 116, height: 30, rx: 6, fill: '#fff', stroke: '#a8a196', 'stroke-width': 1.3 });
      const txt = el('text', { x: lf.x, y: lf.y - 1, 'text-anchor': 'middle', class: 'tm-sw-lbl', fill: '#18181b' }, lf.lbl);
      const sub = el('text', { x: lf.x, y: lf.y + 10.5, 'text-anchor': 'middle', class: 'tm-rail-sub', fill: '#78716c' }, `Multi-Rail · ${lf.rail}`);
      g.appendChild(rect);
      g.appendChild(txt);
      g.appendChild(sub);
      svg.appendChild(g);
      leafBoxes[lf.id] = { g, rect, txt, sub };
    });

    // -----------------------------------------------------------------
    // 3. Dual-Server Containers -> NUMA 0 / NUMA 1 -> NICs -> CPUs + UPI -> GPUs -> NVSwitch
    // -----------------------------------------------------------------
    const nicBoxes = {};
    const cpuBoxes = {};
    const upiBoxes = {};
    const gpuBoxes = {};
    const nvBoxes = [];

    for (let s = 0; s < 2; s++) {
      const sx = SRV_X[s];
      // Outer Server Card
      svg.appendChild(el('rect', { x: sx, y: 176, width: 458, height: 216, rx: 8, fill: '#f6f3ee', stroke: '#cfc8be', 'stroke-width': 1.4 }));
      svg.appendChild(el('text', { x: sx + 12, y: 192, class: 'af-node-hdr', fill: '#27272a' }, `SERVER ${s + 1} (NODE ${s} · GPUs ${s * 8}–${s * 8 + 7})`));
      svg.appendChild(el('text', { x: sx + 446, y: 192, 'text-anchor': 'end', class: 'tm-rail-sub', fill: '#78716c' }, 'Dual-Socket · 2 NUMA Domains'));

      // Two NUMA Domain Containers inside Server
      for (let numa = 0; numa < 2; numa++) {
        const nx = numa === 0 ? sx + 8 : sx + 242;
        svg.appendChild(el('rect', {
          x: nx, y: 199, width: 208, height: 154, rx: 6,
          fill: numa === 0 ? '#fcfdff' : '#fffcf9',
          stroke: numa === 0 ? '#cbd5e1' : '#e2d5c8',
          'stroke-width': 1.1, 'stroke-dasharray': '4 2'
        }));
        svg.appendChild(el('text', {
          x: nx + 8, y: 211, class: 'tm-numa-tag',
          fill: numa === 0 ? '#475569' : '#7c5e42'
        }, `NUMA ${numa} · Socket ${numa} (Rails ${numa === 0 ? 'A, B' : 'C, D'})`));
      }

      // Passive intra-server orange PCIe Gen5 wires (NIC <-> CPU/PCIe Root <-> GPUs) & NVLink taps
      for (let r = 0; r < 4; r++) {
        const nicX = sx + NIC_LOCAL_DX[r];
        svg.appendChild(el('line', { x1: nicX, y1: 242, x2: nicX, y2: 258, stroke: '#e59866', 'stroke-width': 1.8 }));
      }
      for (let g = 0; g < 8; g++) {
        const gx = sx + GPU_LOCAL_DX[g];
        // CPU/PCIe Root -> GPU orange PCIe wire
        svg.appendChild(el('line', { x1: gx, y1: 284, x2: gx, y2: 304, stroke: '#e59866', 'stroke-width': 1.6 }));
        // GPU -> NVSwitch vertical tap
        svg.appendChild(el('line', { x1: gx, y1: 344, x2: gx, y2: 363, stroke: '#99cfc9', 'stroke-width': 1.6 }));
      }

      // Inter-Socket CPU 0 <-> UPI (d=2) <-> CPU 1 Bridge
      const upiLine = el('line', { x1: sx + 196, y1: 271, x2: sx + 262, y2: 271, stroke: '#cbd5e1', 'stroke-width': 2.4, 'stroke-dasharray': '3 2' });
      const upiPill = el('rect', { x: sx + 205, y: 261, width: 48, height: 20, rx: 4, fill: '#f1f5f9', stroke: '#94a3b8', 'stroke-width': 1.1 });
      const upiTxt = el('text', { x: sx + 229, y: 274, 'text-anchor': 'middle', class: 'tm-upi-lbl', fill: '#475569' }, 'UPI d=2');
      svg.appendChild(upiLine);
      svg.appendChild(upiPill);
      svg.appendChild(upiTxt);
      upiBoxes[s] = { upiLine, upiPill, upiTxt };

      // 4 NICs (NIC 0..3 -> Rail A..D)
      for (let r = 0; r < 4; r++) {
        const key = `S${s}N${r}`;
        const cx = sx + NIC_LOCAL_DX[r];
        const rect = el('rect', { x: cx - 43, y: 217, width: 86, height: 25, rx: 5, fill: '#eef2f7', stroke: '#94a3b8', 'stroke-width': 1.2 });
        const txt = el('text', { x: cx, y: 233, 'text-anchor': 'middle', class: 'tm-chip-lbl', fill: '#334155' }, `NIC ${r} · ${RAIL_NAMES[r]}`);
        svg.appendChild(rect);
        svg.appendChild(txt);
        nicBoxes[key] = { rect, txt };
      }

      // 2 CPUs + PCIe Root Complexes (CPU 0 on NUMA 0, CPU 1 on NUMA 1)
      for (let c = 0; c < 2; c++) {
        const key = `S${s}C${c}`;
        const cx = sx + CPU_LOCAL_DX[c];
        const rect = el('rect', { x: cx - 90, y: 258, width: 180, height: 26, rx: 5, fill: '#fff', stroke: '#94a3b8', 'stroke-width': 1.25 });
        const txt = el('text', { x: cx, y: 274.5, 'text-anchor': 'middle', class: 'tm-chip-lbl', fill: '#1e293b' }, `CPU ${c} · PCIe Gen5 Root`);
        svg.appendChild(rect);
        svg.appendChild(txt);
        cpuBoxes[key] = { rect, txt, baseText: `CPU ${c} · PCIe Gen5 Root` };
      }

      // 8 Individual GPUs
      for (let g = 0; g < 8; g++) {
        const gid = s * 8 + g;
        const cx = sx + GPU_LOCAL_DX[g];
        const rail = RAIL_NAMES[Math.floor(g / 2)];
        const rect = el('rect', { x: cx - 20, y: 304, width: 40, height: 40, rx: 5, fill: '#fff', stroke: '#b5aea4', 'stroke-width': 1.2 });
        const t1 = el('text', { x: cx, y: 322, 'text-anchor': 'middle', class: 'tm-gpu-id', fill: '#27272a' }, `G${gid}`);
        const t2 = el('text', { x: cx, y: 336, 'text-anchor': 'middle', class: 'tm-gpu-rail', fill: '#78716c' }, `R:${rail}`);
        svg.appendChild(rect);
        svg.appendChild(t1);
        svg.appendChild(t2);
        gpuBoxes[gid] = { rect, t1, t2 };
      }

      // Bottom NVSwitch / NVLink 900 GB/s Intra-Node Fabric Bar
      const nvRect = el('rect', { x: sx + 16, y: 363, width: 426, height: 22, rx: 5, fill: '#eef7f6', stroke: '#99cfc9', 'stroke-width': 1.2 });
      const nvTxt = el('text', { x: sx + 229, y: 377.5, 'text-anchor': 'middle', class: 'tm-nv-lbl', fill: '#0f766e' }, 'NVSwitch · NVLink Intra-Node Interconnect (900 GB/s)');
      svg.appendChild(nvRect);
      svg.appendChild(nvTxt);
      nvBoxes.push({ nvRect, nvTxt });
    }

    // Dynamic layers on top of chips: Intra-server active paths, Flowing packet orbs, Callout pills
    const intraWireLayer = el('g', {});
    const orbLayer = el('g', {});
    const calloutLayer = el('g', {});
    svg.appendChild(intraWireLayer);
    svg.appendChild(orbLayer);
    svg.appendChild(calloutLayer);

    // -----------------------------------------------------------------
    // 4. Bottom 4-Stage Scrubbable Progress Strip (y = 406..470)
    // -----------------------------------------------------------------
    svg.appendChild(el('rect', { x: 10, y: 406, width: 940, height: 64, rx: 8, fill: '#fffdfa', stroke: '#e6e0d9', 'stroke-width': 1 }));
    const tlX = 22, tlW = 916;
    const stageEls = [];
    for (let i = 0; i < 4; i++) {
      const sx = tlX + (i * 0.25) * tlW;
      const sw = 0.25 * tlW - 6;
      const rect = el('rect', { x: sx, y: 420, width: sw, height: 34, rx: 5, fill: '#f5f2ec', stroke: '#d6d0c7', 'stroke-width': 1.2 });
      const txt = el('text', { x: sx + sw / 2, y: 441, 'text-anchor': 'middle', class: 'af-tl-seg', fill: '#44403c' }, '');
      svg.appendChild(rect);
      svg.appendChild(txt);
      stageEls.push({ rect, txt });
    }

    const playhead = el('line', { x1: tlX, y1: 412, x2: tlX, y2: 464, stroke: '#d9621c', 'stroke-width': 2.2, opacity: 0.65 });
    const playDot = el('circle', { cx: tlX, cy: 412, r: 4.5, fill: '#d9621c' });
    svg.appendChild(playhead);
    svg.appendChild(playDot);

    const scrub = el('rect', { x: tlX, y: 406, width: tlW, height: 64, fill: 'transparent', style: 'cursor:ew-resize' });
    scrub.addEventListener('pointerdown', (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * 960;
      progress = Math.max(0, Math.min(0.999, (svgX - tlX) / tlW));
      renderFrame();
    });
    svg.appendChild(scrub);

    els = {
      hudTitle, metricChips, activeWireLayer, intraWireLayer, orbLayer, calloutLayer,
      spineBoxes, spineBypassBadge, leafBoxes, nicBoxes, cpuBoxes, upiBoxes, gpuBoxes, nvBoxes,
      stageEls, playhead, playDot, tlX, tlW
    };
  }

  const PALETTE = {
    ok:     { fill: '#dcfce7', stroke: '#16a34a', fg: '#14532d', sub: '#166534', sw: 2.1 },
    cache:  { fill: '#ccfbf1', stroke: '#0d9488', fg: '#134e4a', sub: '#0f766e', sw: 2.1 },
    broker: { fill: '#dbeafe', stroke: '#2563eb', fg: '#1e3a8a', sub: '#1d4ed8', sw: 2.2 },
    warn:   { fill: '#ffedd5', stroke: '#ea580c', fg: '#7c2d12', sub: '#9a3412', sw: 2.0 },
    hot:    { fill: '#fee2e2', stroke: '#dc2626', fg: '#7f1d1d', sub: '#991b1b', sw: 2.4 },
    ghost:  { fill: '#f8fafc', stroke: '#cbd5e1', fg: '#94a3b8', sub: '#cbd5e1', sw: 1.2 }
  };

  function renderFrame() {
    const c = CASES[activeIdx];
    const st = c.getState(progress);

    // Playhead
    const px = els.tlX + progress * els.tlW;
    els.playhead.setAttribute('x1', px);
    els.playhead.setAttribute('x2', px);
    els.playDot.setAttribute('cx', px);

    // HUD
    els.hudTitle.textContent = st.hudMode;
    els.hudTitle.setAttribute('fill', st.hudColor);
    st.metrics.forEach(([k, v], idx) => {
      els.metricChips[idx].txt.textContent = `${k}: ${v}`;
    });

    // Stage boxes
    st.stages.forEach((sg, idx) => {
      const box = els.stageEls[idx];
      const active = idx === st.stage;
      box.rect.setAttribute('fill', sg.fill);
      box.rect.setAttribute('stroke', sg.stroke);
      box.rect.setAttribute('stroke-width', active ? '2.2' : '1.1');
      box.rect.setAttribute('opacity', active ? '1' : '0.68');
      box.txt.setAttribute('fill', sg.txt);
      box.txt.textContent = sg.lbl;
    });

    phaseEl.textContent = st.narrator;

    // Spine switches
    els.spineBypassBadge.setAttribute('opacity', st.spineBypassed ? '1' : '0');
    Object.entries(els.spineBoxes).forEach(([id, b]) => {
      const mode = st.activeSpines[id];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        b.g.setAttribute('opacity', '1');
        b.rect.setAttribute('fill', p.fill);
        b.rect.setAttribute('stroke', p.stroke);
        b.rect.setAttribute('stroke-width', p.sw);
        b.rect.removeAttribute('stroke-dasharray');
        b.txt.setAttribute('fill', p.fg);
      } else {
        b.g.setAttribute('opacity', st.spineBypassed ? '0.32' : '0.62');
        b.rect.setAttribute('fill', '#fff');
        b.rect.setAttribute('stroke', '#bfb8ae');
        b.rect.setAttribute('stroke-width', '1.2');
        if (st.spineBypassed) b.rect.setAttribute('stroke-dasharray', '4 3');
        else b.rect.removeAttribute('stroke-dasharray');
        b.txt.setAttribute('fill', '#57534e');
      }
    });

    // Leaf switches
    Object.entries(els.leafBoxes).forEach(([id, b]) => {
      const mode = st.activeLeaves[id];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        b.g.setAttribute('opacity', '1');
        b.rect.setAttribute('fill', p.fill);
        b.rect.setAttribute('stroke', p.stroke);
        b.rect.setAttribute('stroke-width', p.sw);
        b.txt.setAttribute('fill', p.fg);
        b.sub.setAttribute('fill', p.sub);
      } else {
        b.g.setAttribute('opacity', st.leafBypassed ? '0.36' : '0.58');
        b.rect.setAttribute('fill', '#fff');
        b.rect.setAttribute('stroke', '#b5aea4');
        b.rect.setAttribute('stroke-width', '1.1');
        b.txt.setAttribute('fill', '#57534e');
        b.sub.setAttribute('fill', '#a8a29e');
      }
    });

    // NICs
    Object.entries(els.nicBoxes).forEach(([id, b]) => {
      const mode = st.activeNics[id];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        b.rect.setAttribute('fill', p.fill);
        b.rect.setAttribute('stroke', p.stroke);
        b.rect.setAttribute('stroke-width', p.sw);
        b.txt.setAttribute('fill', p.fg);
      } else {
        b.rect.setAttribute('fill', '#f1f5f9');
        b.rect.setAttribute('stroke', '#cbd5e1');
        b.rect.setAttribute('stroke-width', '1.1');
        b.txt.setAttribute('fill', '#94a3b8');
      }
    });

    // CPUs / PCIe Roots
    Object.entries(els.cpuBoxes).forEach(([id, b]) => {
      const mode = st.activeCpus[id];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        b.rect.setAttribute('fill', p.fill);
        b.rect.setAttribute('stroke', p.stroke);
        b.rect.setAttribute('stroke-width', p.sw);
        b.txt.setAttribute('fill', p.fg);
        b.txt.textContent = mode === 'broker' ? `${b.baseText.split('·')[0].trim()} · Gloo Broker ★` : b.baseText;
      } else {
        b.rect.setAttribute('fill', '#fff');
        b.rect.setAttribute('stroke', '#cbd5e1');
        b.rect.setAttribute('stroke-width', '1.1');
        b.txt.setAttribute('fill', '#94a3b8');
        b.txt.textContent = b.baseText;
      }
    });

    // Inter-Socket UPI bridges
    for (let s = 0; s < 2; s++) {
      const u = els.upiBoxes[s];
      const mode = st.activeUpi[s];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        u.upiLine.setAttribute('stroke', p.stroke);
        u.upiLine.setAttribute('stroke-width', '3.0');
        u.upiPill.setAttribute('fill', p.fill);
        u.upiPill.setAttribute('stroke', p.stroke);
        u.upiPill.setAttribute('stroke-width', '1.8');
        u.upiTxt.setAttribute('fill', p.fg);
        u.upiTxt.textContent = 'UPI d=2!';
      } else {
        u.upiLine.setAttribute('stroke', '#cbd5e1');
        u.upiLine.setAttribute('stroke-width', '1.6');
        u.upiPill.setAttribute('fill', '#f8fafc');
        u.upiPill.setAttribute('stroke', '#cbd5e1');
        u.upiPill.setAttribute('stroke-width', '1');
        u.upiTxt.setAttribute('fill', '#94a3b8');
        u.upiTxt.textContent = 'UPI d=2';
      }
    }

    // GPUs (0..15)
    for (let g = 0; g < 16; g++) {
      const b = els.gpuBoxes[g];
      const mode = st.activeGpus[g];
      if (mode && PALETTE[mode]) {
        const p = PALETTE[mode];
        b.rect.setAttribute('fill', p.fill);
        b.rect.setAttribute('stroke', p.stroke);
        b.rect.setAttribute('stroke-width', p.sw);
        b.t1.setAttribute('fill', p.fg);
        b.t2.setAttribute('fill', p.sub);
      } else {
        b.rect.setAttribute('fill', '#fff');
        b.rect.setAttribute('stroke', '#d6d0c7');
        b.rect.setAttribute('stroke-width', '1');
        b.t1.setAttribute('fill', '#a8a29e');
        b.t2.setAttribute('fill', '#c7c0b8');
      }
    }

    // NVSwitch bars
    for (let s = 0; s < 2; s++) {
      const nb = els.nvBoxes[s];
      if (st.nvlinkActive[s]) {
        nb.nvRect.setAttribute('fill', '#ccfbf1');
        nb.nvRect.setAttribute('stroke', '#0d9488');
        nb.nvRect.setAttribute('stroke-width', '2.0');
        nb.nvTxt.setAttribute('fill', '#115e59');
      } else {
        nb.nvRect.setAttribute('fill', '#f3f7f6');
        nb.nvRect.setAttribute('stroke', '#cbd5e1');
        nb.nvRect.setAttribute('stroke-width', '1.1');
        nb.nvTxt.setAttribute('fill', '#94a3b8');
      }
    }

    // Active polylines & flowing packet orbs
    els.activeWireLayer.innerHTML = '';
    els.intraWireLayer.innerHTML = '';
    els.orbLayer.innerHTML = '';
    els.calloutLayer.innerHTML = '';

    const drawAnimatedPath = (pathObj, targetLayer, idxOffset) => {
      const dStr = pathObj.pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(' ');
      targetLayer.appendChild(el('path', {
        d: dStr, fill: 'none', stroke: pathObj.col,
        'stroke-width': pathObj.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        'stroke-dasharray': '6 4', 'stroke-dashoffset': (-orbClock * 36 * pathObj.speed).toFixed(1),
        opacity: '0.88'
      }));
      const count = pathObj.orbs || 2;
      for (let k = 0; k < count; k++) {
        const u = ((orbClock * 0.42 * pathObj.speed) + (k / count) + idxOffset * 0.17) % 1.0;
        const [ox, oy] = pointOnPolyline(pathObj.pts, u);
        els.orbLayer.appendChild(el('circle', {
          cx: ox.toFixed(1), cy: oy.toFixed(1), r: '5.2',
          fill: pathObj.col, stroke: '#fff', 'stroke-width': '1.6'
        }));
      }
    };

    st.ibPaths.forEach((po, idx) => drawAnimatedPath(po, els.activeWireLayer, idx));
    st.intraPaths.forEach((po, idx) => drawAnimatedPath(po, els.intraWireLayer, idx + 5));

    // Callout pills
    st.callouts.forEach(co => {
      if (!co.txt) return;
      const w = Math.max(124, co.txt.length * 6.8 + 26);
      const x0 = Math.max(14, Math.min(946 - w, co.x - w / 2));
      const y0 = co.y - 11;
      const g = el('g', {});
      g.appendChild(el('rect', {
        x: x0, y: y0, width: w, height: 22, rx: 11,
        fill: co.bg, stroke: co.stroke, 'stroke-width': 1.5
      }));
      g.appendChild(el('text', {
        x: x0 + w / 2, y: y0 + 14.5, 'text-anchor': 'middle',
        class: 'tm-pill-lbl', fill: co.fg
      }, co.txt));
      els.calloutLayer.appendChild(g);
    });
  }

  function applyCase(idx) {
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

    renderFrame();
  }

  function tick(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (playing && root.offsetParent !== null) {
      orbClock += dt / 1000;
      progress += dt / CASES[activeIdx].durationMs;
      if (progress >= 1) {
        if (autoCycle) {
          applyCase(activeIdx + 1);
        } else {
          progress = progress % 1;
        }
      }
      renderFrame();
    }
    requestAnimationFrame(tick);
  }

  tabWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('.af-tab');
    if (!btn) return;
    applyCase(Number(btn.dataset.tm));
  });
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
  });
  replayBtn.addEventListener('click', () => {
    progress = 0;
    playing = true;
    playBtn.textContent = 'Pause';
    renderFrame();
  });
  autoBtn.addEventListener('click', () => {
    autoCycle = !autoCycle;
    autoBtn.setAttribute('aria-pressed', String(autoCycle));
    autoBtn.classList.toggle('primary', autoCycle);
    autoBtn.textContent = autoCycle ? 'Auto-Tour: On' : 'Auto-Tour: Off';
  });
  prevBtn.addEventListener('click', () => applyCase(activeIdx - 1));
  nextBtn.addEventListener('click', () => applyCase(activeIdx + 1));

  // Jump button inside accordion Pane 1 if clicked
  const jumpBtn = document.getElementById('topoJumpBtn');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', () => {
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  initSkeleton();
  applyCase(activeIdx);
  requestAnimationFrame(tick);
})();
