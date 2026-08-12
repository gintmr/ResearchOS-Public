# ResearchOS 隔离案例录制指南

## 1. 启动空白录屏环境

在终端中运行：

```bash
cd /Users/gintmr/Downloads/Projects/ResearchOS
npm run dev:recording
```

打开终端显示的本地网址（通常为 `http://localhost:3000`；端口被占用时以终端输出为准）。

录屏模式具有三条隔离规则：

- 不请求 `/api/projects`，因此不会读取正式项目；
- 新建、导入与编辑只保存在当前浏览器内存，不写入正式项目数据库；
- 刷新页面或重启开发服务器，即可回到完全空白的项目列表。

> 评论图片仍会调用图片上传接口。若要保持所有演示素材均为虚构内容，只粘贴专门为演示制作的图片。

## 2. 导入完整虚构项目

准备文件：

```text
/Users/gintmr/Downloads/Projects/ResearchOS/demo/recording/aurora-trace-demo.md
```

操作顺序：

1. 点击空白页中的“导入 Markdown”；
2. 选择“上传文件”；
3. 上传 `aurora-trace-demo.md`；
4. 保持“自动识别”；
5. 点击“解析项目文件”；
6. 在审核页依次查看实验、Insight、Benchmark、Related Work 与 Docs 数量；
7. 点击“创建项目”；
8. 关闭结果窗口，进入 AuroraTrace。

该导入走本地确定性解析，不调用 AI，也不会改写示例内容。这样适合先展示“标准 Markdown 一键建项目”。

## 3. 建议录制路线

### A. 项目初始化

- 从空白页开始，突出“手动新建”和“导入 Markdown”两种入口；
- 打开 Markdown 文件，短暂展示 `RESEARCH_OS_PROJECT_EXPORT_V2` 标记及几个 JSON 面板段落；
- 上传并在审核页停留，强调“确认后才写入当前会话”。

### B. 主面板浏览

- **Overview**：方法定位 / 论文故事、评测任务、最佳预期；
- **Related Work**：四条虚构工作及与当前项目的关系；
- **Docs**：打开“证据路由与答案验证”，展示标题、表格、代码块、流程图和 LaTeX；
- **Benchmark**：依次展示 Clean、AxisShift、Legend-Occlusion；
- **Insight**：展示 supported / mixed 状态与证据关联；
- **Journal**：先看 Cards，再切 Timeline，拖动和缩放；
- **Experiment**：同时勾选主结果与消融表，拖拽并排，调整宽度，再按 Accuracy 排序。

### C. 手动补充

建议选择一个低风险、可即时看见的操作：

1. 在 Benchmark 面板点击“编辑”；
2. 新增 `ColorShift` 卡片；
3. 填写一句任务、输入、输出和指标；
4. 保存并回到预览。

也可在 Journal 中新增：

- Remark 标题：`颜色扰动可能影响证据定位`；
- Todo 标题：`补充 ColorShift seed 23 / 47`。

### D. AI 辅助补充

选择 Experiment 面板的 AI 入口，粘贴下面这段虚构材料：

```text
请在 AuroraTrace 的鲁棒性实验中新增 ColorShift 结果。协议为 demo-v1.2-color，seed 11；AuroraTrace-L Accuracy 79.4、Series Recall 88.2，VisionText-Base Accuracy 72.1、Series Recall 76.8。只生成可审核变更，不要覆盖现有子表。
```

展示 AI 生成的审核提案，再决定是否提交。

### E. 评论

1. 在 Insight 或 Benchmark 中框选一句文字；
2. 点击“添加评论”；
3. 输入：`这里需要补充 seed 23 / 47 后再形成最终结论。`；
4. 如需演示图片，只粘贴不含私人信息的虚构截图；
5. 点击高亮文字，展示右侧评论区与图片查看器。

### F. 导出

依次展示：

- Initialization template：交给项目目录中的 Codex 填写；
- Project context：完整项目上下文；
- Evidence pack：主张、方法、Insight 与缺口；
- Experiment ledger：CSV；
- Project backup：JSON。

## 4. 重新开始

刷新浏览器页面即可清空录屏会话。若需要保留一次录制过程，请在刷新前导出 Project context 或 Project backup；这些文件只包含虚构的 AuroraTrace 数据。

