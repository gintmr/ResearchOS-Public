RESEARCH_OS_PROJECT_EXPORT_V2

> **FICTIONAL DEMO DATA** — 本文件中的项目、方法、数据集、指标与结果均为产品演示而虚构，不对应任何真实研究或私人项目。

## Project snapshot
```json
{
  "id": "aurora-trace-demo",
  "code": "AT",
  "logoMode": "emoji",
  "logoEmoji": "🔭",
  "name": "AuroraTrace",
  "domain": "Multimodal AI · Scientific Figure Reasoning",
  "question": "在 Synthetic FigureQA 的同一测试协议下，评测 **证据定位、答案正确率与校准误差**；同时检查模型面对遮挡、坐标轴扰动与单位变化时的鲁棒性。",
  "hypothesis": "AuroraTrace 将图表解析为可追溯的证据路径，再由轻量验证器检查答案与证据的一致性；论文故事聚焦 **可验证的科学图表推理**，而不是只提高最终准确率。",
  "conclusion": "最佳预期：主任务准确率超过强视觉语言基线至少 **3 pp**，证据召回率超过 **90%**，并将 ECE 控制在 **5%** 以下。",
  "blocker": "遮挡鲁棒性仍缺少两个随机种子。",
  "nextAction": "补齐 seed 23 / 47，并冻结主结果表。",
  "bestMetric": "86.8%",
  "bestLabel": "Answer Accuracy · AuroraTrace-L",
  "progress": 68,
  "stats": { "runs": 15, "findings": 3, "coverage": 80, "debt": 2 }
}
```

## Research claims
```json
[
  {
    "id": "C-001",
    "text": "显式证据路由能够同时提高答案正确率与证据可追溯性。",
    "type": "primary",
    "status": "supported",
    "scope": "Synthetic FigureQA v1.2 · clean split · seeds 11/23/47",
    "requiredContrastIds": ["CTR-001"],
    "supportingFindingIds": ["F-001"],
    "contraryFindingIds": []
  },
  {
    "id": "C-002",
    "text": "验证器的主要收益来自减少单位与坐标轴读取错误，而不是增加模型容量。",
    "type": "secondary",
    "status": "supported",
    "scope": "Matched-capacity ablation · clean + axis-shift splits",
    "requiredContrastIds": ["CTR-002"],
    "supportingFindingIds": ["F-002"],
    "contraryFindingIds": []
  },
  {
    "id": "C-003",
    "text": "当前方法对重度图例遮挡仍然敏感，鲁棒性收益尚未稳定。",
    "type": "diagnostic",
    "status": "mixed",
    "scope": "Legend-Occlusion hard split · seed 11 complete",
    "requiredContrastIds": ["CTR-003"],
    "supportingFindingIds": ["F-003"],
    "contraryFindingIds": []
  }
]
```

## Method registry
```json
[
  {
    "name": "AuroraTrace-L",
    "kind": "ours",
    "summary": "证据路由器与答案验证器组成的可追溯图表推理模型。",
    "mechanism": "先定位图例、坐标轴与目标数据点，再生成证据路径；验证器检查数值、单位和答案的一致性。",
    "comparison": "主方法；与相同视觉骨干、训练数据和解码预算的基线比较。"
  },
  {
    "name": "VisionText-Base",
    "kind": "internal",
    "summary": "相同视觉语言骨干的直接答案生成基线。",
    "mechanism": "整图编码后直接生成答案，不输出结构化证据。",
    "comparison": "隔离证据路由与验证器的贡献。"
  },
  {
    "name": "Route-Only",
    "kind": "internal",
    "summary": "保留证据路由、移除答案验证器的消融版本。",
    "mechanism": "输出证据路径并直接解码答案。",
    "comparison": "衡量验证器对答案正确率和校准的独立贡献。"
  },
  {
    "name": "Verifier-Only",
    "kind": "internal",
    "summary": "不显式路由证据，仅在最终答案后运行一致性验证器。",
    "mechanism": "整图推理后检查单位、量纲与答案格式。",
    "comparison": "衡量显式证据路径是否不可替代。"
  }
]
```

## Benchmark registry
```json
[
  {
    "name": "FigureQA-Clean",
    "summary": "- **任务**：从单张合成科学图表回答数值或比较问题。\n- **输入**：图表、问题与候选单位。\n- **输出**：答案与对应证据点。\n- **规模**：4,800 train / 800 validation / 1,200 test。\n- **指标**：Answer Accuracy ↑、Evidence Recall ↑、ECE ↓。"
  },
  {
    "name": "AxisShift",
    "summary": "- **任务**：测试坐标轴范围、刻度密度与单位变化下的泛化。\n- **输入**：由 Clean split 生成的受控扰动图表。\n- **输出**：答案、单位与证据路径。\n- **规模**：600 test；每个原样本只改变一种轴属性。\n- **指标**：Accuracy ↑、Unit Error ↓。"
  },
  {
    "name": "Legend-Occlusion",
    "summary": "- **任务**：测试图例部分遮挡时的曲线与系列识别。\n- **输入**：轻度 20% 与重度 45% 两级遮挡。\n- **输出**：答案与系列身份。\n- **规模**：400 easy / 400 hard。\n- **指标**：Accuracy ↑、Series Recall ↑。"
  }
]
```

## Related works registry
```json
[
  {
    "name": "ChartReader-X (fictional)",
    "coreIdea": "将图表转换为序列后直接回答问题。",
    "relationship": "直接答案基线；不显式保存证据路径。",
    "resources": "演示条目 · 无真实代码或权重"
  },
  {
    "name": "EvidenceGraph (fictional)",
    "coreIdea": "把图例、坐标轴与数据点建模为关系图。",
    "relationship": "最接近 AuroraTrace 的结构化证据建模思路。",
    "resources": "演示条目 · 仅用于界面展示"
  },
  {
    "name": "CalibVision (fictional)",
    "coreIdea": "使用后验温度缩放校准视觉问答置信度。",
    "relationship": "提供 ECE 与可靠性图的校准基线。",
    "resources": "演示条目 · 无外部链接"
  },
  {
    "name": "ToolTrace-VL (fictional)",
    "coreIdea": "调用 OCR 与数值读取工具生成可审计轨迹。",
    "relationship": "对应工具式推理方向，但推理延迟更高。",
    "resources": "演示条目 · 未复现"
  }
]
```

## Document registry
```json
[
  {
    "title": "证据路由与答案验证：设计说明",
    "summary": "定义 AuroraTrace 的证据路径、验证目标与最小训练循环。",
    "content": "# 证据路由与答案验证\n\n## 1. 目标\n\n模型不仅输出答案 $y$，还输出证据路径 $E=(e_1, e_2, \\dots, e_k)$。验证器判断答案是否与证据、单位和坐标轴一致。\n\n> 核心原则：**没有证据路径的正确答案仍然是不完整的预测。**\n\n## 2. 数据流\n\n```text\nFigure + Question\n        │\n        ▼\n┌──────────────────┐\n│ Evidence Router  │──► legend / axis / points\n└──────────────────┘\n        │ evidence path E\n        ▼\n┌──────────────────┐\n│ Answer Decoder   │──► answer y\n└──────────────────┘\n        │\n        ▼\n┌──────────────────┐\n│ Consistency Check│──► accept / revise\n└──────────────────┘\n```\n\n## 3. 训练目标\n\n$$\n\\mathcal{L}=\\mathcal{L}_{ans}+\\lambda_e\\mathcal{L}_{evidence}+\\lambda_v\\mathcal{L}_{verify}\n$$\n\n| 项 | 含义 | 当前权重 |\n|---|---|---:|\n| $\\mathcal{L}_{ans}$ | 答案交叉熵 | 1.0 |\n| $\\mathcal{L}_{evidence}$ | 证据点匹配 | 0.4 |\n| $\\mathcal{L}_{verify}$ | 一致性分类 | 0.2 |\n\n## 4. 最小训练循环\n\n```python\nfor figure, question, answer, evidence in loader:\n    route = router(figure, question)\n    prediction = decoder(figure, question, route)\n    verdict = verifier(prediction, route)\n\n    loss = answer_loss(prediction, answer)\n    loss += 0.4 * evidence_loss(route, evidence)\n    loss += 0.2 * verify_loss(verdict, answer)\n    loss.backward()\n```\n\n## 5. 失败检查\n\n- 单位是否与坐标轴一致；\n- 证据点是否属于目标系列；\n- 数值是否落在坐标范围内；\n- 验证器是否只学习答案格式。"
  },
  {
    "title": "实验协议冻结清单",
    "summary": "在比较任何结果前必须保持一致的配置与验证项。",
    "content": "# 实验协议冻结清单\n\n- [x] 固定 train / validation / test split\n- [x] 固定视觉骨干与最大图像分辨率\n- [x] 固定 seeds：`11, 23, 47`\n- [x] 所有方法使用同一解码预算\n- [ ] 补齐 Legend-Occlusion hard 的 seed 23 / 47\n\n只有满足以上约束的行，才允许在主表中直接排序比较。"
  }
]
```

## Experiment combinations
```json
[
  { "name": "Full", "config": "router=on · verifier=on", "purpose": "完整 AuroraTrace 主结果。" },
  { "name": "Route-only", "config": "router=on · verifier=off", "purpose": "隔离答案验证器贡献。" },
  { "name": "Verifier-only", "config": "router=off · verifier=on", "purpose": "隔离显式证据路径贡献。" }
]
```

## Controlled contrasts
```json
[
  {
    "id": "CTR-001",
    "treatment": "AuroraTrace-L",
    "control": "VisionText-Base",
    "question": "显式证据路由是否提高正确率与证据召回？",
    "matchedFields": ["split", "seed", "backbone", "decoder budget"],
    "intendedDifferences": ["evidence router", "consistency verifier"],
    "violations": [],
    "validity": "valid"
  },
  {
    "id": "CTR-002",
    "treatment": "AuroraTrace-L",
    "control": "Route-Only",
    "question": "验证器是否减少单位和坐标轴错误？",
    "matchedFields": ["split", "seed", "router", "backbone"],
    "intendedDifferences": ["consistency verifier"],
    "violations": [],
    "validity": "valid"
  },
  {
    "id": "CTR-003",
    "treatment": "AuroraTrace-L",
    "control": "VisionText-Base",
    "question": "重度图例遮挡下的收益是否稳定？",
    "matchedFields": ["hard split", "seed", "backbone"],
    "intendedDifferences": ["evidence routing"],
    "violations": ["only seed 11 complete"],
    "validity": "pending"
  }
]
```

## Experiment specs
```json
[
  { "id": "SPEC-001", "name": "Clean main table", "claimIds": ["C-001"], "contrastIds": ["CTR-001"], "stages": ["train", "evaluation"], "status": "completed" },
  { "id": "SPEC-002", "name": "Verifier ablation", "claimIds": ["C-002"], "contrastIds": ["CTR-002"], "stages": ["train", "evaluation"], "status": "completed" },
  { "id": "SPEC-003", "name": "Legend occlusion", "claimIds": ["C-003"], "contrastIds": ["CTR-003"], "stages": ["evaluation"], "status": "active" }
]
```

## Experiment runs
```json
[
  { "id": "RUN-011", "model": "AuroraTrace-L", "variant": "full", "dataset": "FigureQA-Clean", "seed": 11, "lr": "2e-5", "primary": "86.8", "secondary": "92.4", "status": "Done", "commit": "demo011" },
  { "id": "RUN-023", "model": "AuroraTrace-L", "variant": "full", "dataset": "FigureQA-Clean", "seed": 23, "lr": "2e-5", "primary": "86.1", "secondary": "91.8", "status": "Done", "commit": "demo023" },
  { "id": "RUN-047", "model": "AuroraTrace-L", "variant": "full", "dataset": "FigureQA-Clean", "seed": 47, "lr": "2e-5", "primary": "86.5", "secondary": "92.1", "status": "Done", "commit": "demo047" }
]
```

## Metric definitions
```json
[
  { "id": "answer-accuracy", "label": "Answer Accuracy", "direction": "maximize", "unit": "%", "aggregation": "macro mean", "protocolVersion": "demo-v1.2" },
  { "id": "evidence-recall", "label": "Evidence Recall", "direction": "maximize", "unit": "%", "aggregation": "macro mean", "protocolVersion": "demo-v1.2" },
  { "id": "ece", "label": "ECE", "direction": "minimize", "unit": "%", "aggregation": "15 bins", "protocolVersion": "demo-v1.2" }
]
```

## Primary metrics
```json
[
  { "label": "Answer Accuracy", "value": 86.5, "baseline": 82.9 },
  { "label": "Evidence Recall", "value": 92.1, "baseline": 76.4 },
  { "label": "ECE ↓", "value": 95.8, "baseline": 89.3 }
]
```

## Replication matrix
```json
{
  "columns": ["11", "23", "47"],
  "rows": [
    { "label": "AuroraTrace-L · Clean", "values": ["done", "done", "done"] },
    { "label": "Route-Only · Clean", "values": ["done", "done", "done"] },
    { "label": "AuroraTrace-L · AxisShift", "values": ["done", "done", "done"] },
    { "label": "AuroraTrace-L · Occlusion hard", "values": ["done", "missing", "missing"] }
  ]
}
```

## Ablations
```json
[
  { "name": "Evidence router", "state": "complete", "effect": "−3.9 Accuracy" },
  { "name": "Consistency verifier", "state": "complete", "effect": "+2.7 ECE" },
  { "name": "Axis tokens", "state": "complete", "effect": "−4.8 AxisShift Accuracy" },
  { "name": "Occlusion augmentation", "state": "partial", "effect": "2 seeds missing" }
]
```

## Findings
```json
[
  {
    "id": "F-001",
    "text": "主结果排序为 **AuroraTrace-L > Route-Only > VisionText-Base > Verifier-Only**；显式路由同时带来答案正确率和证据召回收益。",
    "confidence": "High",
    "evidence": "TAB-MAIN · seeds 11/23/47"
  },
  {
    "id": "F-002",
    "text": "移除验证器后 Accuracy 只下降 1.3 pp，但 ECE 明显恶化，说明验证器更主要地改善可靠性。",
    "confidence": "High",
    "evidence": "TAB-ABL · CTR-002"
  },
  {
    "id": "F-003",
    "text": "重度图例遮挡仍是主要失败模式；当前只有 seed 11，不能形成稳定结论。",
    "confidence": "Medium",
    "evidence": "TAB-ROB · seed 11"
  }
]
```

## Remarks
```json
[
  {
    "id": "REM-001",
    "title": "主结果趋势已经稳定",
    "detail": "三组 seed 的方法排序一致；下一步不再增加普通主表变体。",
    "createdAt": "2026-08-08T10:20:00+04:00"
  },
  {
    "id": "REM-002",
    "title": "验证器主要改善校准",
    "detail": "论文中应将验证器定位为 **可靠性组件**，避免把全部 Accuracy 收益归因给它。",
    "createdAt": "2026-08-09T15:10:00+04:00"
  },
  {
    "id": "REM-003",
    "title": "遮挡实验暂不支持强结论",
    "detail": "当前仅完成 seed 11；图例遮挡部分应标记为进行中。",
    "createdAt": "2026-08-10T18:35:00+04:00"
  }
]
```

## Next actions
```json
[
  {
    "id": "TODO-001",
    "title": "补齐遮挡鲁棒性种子",
    "detail": "运行 seed 23 与 47，并检查 Series Recall 是否保持相同趋势。",
    "createdAt": "2026-08-10T18:40:00+04:00",
    "text": "补齐 Legend-Occlusion hard 的 seed 23 / 47",
    "owner": "Demo researcher",
    "due": "2026-08-13",
    "category": "experiment",
    "status": "doing"
  },
  {
    "id": "TODO-002",
    "title": "冻结主结果表",
    "detail": "核对协议版本与三组 seed 后导出论文表格。",
    "createdAt": "2026-08-09T15:20:00+04:00",
    "text": "核对协议并冻结主结果表",
    "owner": "Demo researcher",
    "due": "2026-08-14",
    "category": "analysis",
    "status": "todo"
  },
  {
    "id": "TODO-003",
    "title": "完成方法图草稿",
    "detail": "把 Router → Decoder → Verifier 画成三阶段流程图。",
    "createdAt": "2026-08-08T11:00:00+04:00",
    "text": "完成论文方法图草稿",
    "owner": "Demo researcher",
    "due": "2026-08-15",
    "category": "writing",
    "status": "done"
  }
]
```

## Document comments
```json
[]
```

## Experiment table groups
```json
[
  {
    "id": "TAB-MAIN",
    "title": "FigureQA-Clean · 主结果",
    "group": "Main results",
    "description": "相同 split、骨干、解码预算与 seeds；可直接比较。",
    "kind": "aggregate-results",
    "protocolId": "demo-v1.2-clean",
    "comparable": true,
    "columns": [
      { "id": "method", "label": "方法" },
      { "id": "seeds", "label": "Seeds" },
      { "id": "accuracy", "label": "Answer Acc ↑" },
      { "id": "evidence", "label": "Evidence Recall ↑" },
      { "id": "ece", "label": "ECE ↓" },
      { "id": "latency", "label": "Latency ↓" }
    ],
    "rows": [
      { "id": "MAIN-001", "cells": { "method": "**AuroraTrace-L**", "seeds": "11 / 23 / 47", "accuracy": "**86.5 ± 0.4**", "evidence": "**92.1 ± 0.3**", "ece": "**4.2 ± 0.2**", "latency": "148 ms" } },
      { "id": "MAIN-002", "cells": { "method": "Route-Only", "seeds": "11 / 23 / 47", "accuracy": "85.2 ± 0.5", "evidence": "90.8 ± 0.4", "ece": "6.9 ± 0.3", "latency": "126 ms" } },
      { "id": "MAIN-003", "cells": { "method": "VisionText-Base", "seeds": "11 / 23 / 47", "accuracy": "82.9 ± 0.6", "evidence": "76.4 ± 0.8", "ece": "10.7 ± 0.5", "latency": "112 ms" } },
      { "id": "MAIN-004", "cells": { "method": "Verifier-Only", "seeds": "11 / 23 / 47", "accuracy": "83.6 ± 0.4", "evidence": "77.1 ± 0.6", "ece": "6.1 ± 0.4", "latency": "134 ms" } }
    ]
  },
  {
    "id": "TAB-ABL",
    "title": "组件消融 · seed 11",
    "group": "Ablations",
    "description": "固定模型容量；每行只改变一个组件。",
    "kind": "ablation",
    "protocolId": "demo-v1.2-ablation-s11",
    "comparable": true,
    "columns": [
      { "id": "variant", "label": "变体" },
      { "id": "router", "label": "Router" },
      { "id": "verifier", "label": "Verifier" },
      { "id": "axis", "label": "Axis tokens" },
      { "id": "accuracy", "label": "Answer Acc ↑" },
      { "id": "ece", "label": "ECE ↓" }
    ],
    "rows": [
      { "id": "ABL-001", "cells": { "variant": "Full", "router": "✓", "verifier": "✓", "axis": "✓", "accuracy": "86.8", "ece": "4.0" } },
      { "id": "ABL-002", "cells": { "variant": "− Router", "router": "—", "verifier": "✓", "axis": "✓", "accuracy": "82.9", "ece": "6.2" } },
      { "id": "ABL-003", "cells": { "variant": "− Verifier", "router": "✓", "verifier": "—", "axis": "✓", "accuracy": "85.4", "ece": "7.1" } },
      { "id": "ABL-004", "cells": { "variant": "− Axis tokens", "router": "✓", "verifier": "✓", "axis": "—", "accuracy": "84.1", "ece": "5.3" } }
    ]
  },
  {
    "id": "TAB-ROB",
    "title": "鲁棒性 · 受控扰动",
    "group": "Robustness",
    "description": "AxisShift 已完成三组 seed；Occlusion hard 仍在补充。",
    "kind": "benchmark-results",
    "protocolId": "demo-v1.2-robustness",
    "comparable": false,
    "columns": [
      { "id": "benchmark", "label": "Benchmark" },
      { "id": "method", "label": "方法" },
      { "id": "seed", "label": "Seed" },
      { "id": "accuracy", "label": "Accuracy ↑" },
      { "id": "series", "label": "Series Recall ↑" },
      { "id": "state", "label": "状态" }
    ],
    "rows": [
      { "id": "ROB-001", "cells": { "benchmark": "AxisShift", "method": "AuroraTrace-L", "seed": "11 / 23 / 47", "accuracy": "81.7 ± 0.5", "series": "90.3 ± 0.4", "state": "完成" } },
      { "id": "ROB-002", "cells": { "benchmark": "AxisShift", "method": "VisionText-Base", "seed": "11 / 23 / 47", "accuracy": "74.8 ± 0.7", "series": "79.5 ± 0.8", "state": "完成" } },
      { "id": "ROB-003", "cells": { "benchmark": "Occlusion hard", "method": "AuroraTrace-L", "seed": "11", "accuracy": "68.2", "series": "71.6", "state": "待补 seed 23 / 47" } },
      { "id": "ROB-004", "cells": { "benchmark": "Occlusion hard", "method": "VisionText-Base", "seed": "11", "accuracy": "66.9", "series": "68.1", "state": "待补 seed 23 / 47" } }
    ]
  }
]
```

## Validation issues
```json
[
  {
    "id": "ISSUE-001",
    "code": "MISSING_SEEDS",
    "severity": "warning",
    "message": "Legend-Occlusion hard 仅完成 seed 11；不得把该结果写成稳定主张。"
  }
]
```

