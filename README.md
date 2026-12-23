# Arachne: Orchestrating Cascades for Efficient Text-to-Video Model Training

Project page for **Arachne** (accepted at **SC ’26**).

- **Project Page:** https://ai-infra-team.github.io/Arachne/
- **Paper (IEEE Computer Society DOI):** https://doi.ieeecomputersociety.org/10.1109/SC51908.2026.00050
- **Artifact & Code:** https://github.com/woshipapa/Arachne_artifact

## Overview

Arachne introduces **cascade-level dynamic parallelism** for distributed Text-to-Video (T2V) diffusion training. Instead of binding whole samples to static GPU groups across an entire step, Arachne decomposes each video bucket into fine-grained **cascades** (`Text Encoder`, `3D VAE`, `DiT`) that dynamically adapt their parallelism degrees, topology-aware GPU placements, and launch times:

- **1.65×** lower average iteration time over Megatron-LM (`44.3 s → 26.8 s` in Stage 3, 1080p)
- **8.1%** average GPU idle ratio (down from `47.0%` in Megatron-LM)
- **1.37×–1.43×** throughput gains scaling across `1.3B–13B` models and up to `64` NVIDIA H100 GPUs

## Local Preview

This site is pure static HTML, CSS, and vanilla JavaScript with zero build step or external runtime dependencies:

```bash
python3 -m http.server 8000
# Visit http://localhost:8000
```

## Citation

```bibtex
@inproceedings{yu2026arachne,
  title     = {Arachne: Orchestrating Cascades for Efficient
               Text-to-Video Model Training},
  author    = {Yu, Peng and Fan, Yuankai and Qiu, Yang and Li, Tian
               and Chen, Bihuan and Chen, Yin and Weng, Qizhen},
  booktitle = {Proc. Int. Conf. for High Performance Computing,
               Networking, Storage and Analysis (SC '26)},
  doi       = {10.1109/SC51908.2026.00050},
  year      = {2026}
}
```
