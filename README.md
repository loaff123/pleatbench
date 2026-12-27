# Pleatbench

[Try Pleatbench · 在线体验](https://loaff123.github.io/pleatbench/)

The same eleven panels can fit in eight levels with a total crease width of 12, or in eleven levels with a total of 7. Pleatbench shows which turns make the difference.

Use it to compare flat paper-strip layouts, test a mountain and valley pattern, or find which undecided creases must face one way to keep the minimum total. Width counts the level slots strictly between neighbouring panels. A width of zero means the panels occupy consecutive slots.

## Try the published example

Run `node cli.mjs` with Node 22.12 or later. Analysis is offline and needs no packages.

```text
Overlap lower bound 8 | Height cap 11 | Assignments 1865
Height / peak / total | optimal count | panel levels
8 / 6 / 12 | 1 | 2 3 4 5 6 7 4 3 8 1 2
9 / 6 / 9 | 1 | 1 2 3 4 5 6 3 2 9 7 8
11 / 4 / 7 | 1 | 1 2 3 4 5 8 7 6 11 9 10
Figure 2 right | total 11 | optimum at those caps 7
```

In the lab, choose **Right** under **Compare with Figure 2**. Then choose **Optimise at these limits**. The widest turn drops from 5 to 4. The paper presents three illustrative layouts. It makes no optimality claim for this drawing. The input is a manual reading of [Figure 2](https://erikdemaine.org/papers/Thickness_WALCOM2015/paper.pdf) in grid units.

Select a numbered panel or use arrow keys on the crease slider to trace its join. Use **Fit strip** for an overview. Each constraint map cell caps the height and the widest turn, and shows the minimum total width. An empty result applies only to those limits. SVG exports the section. JSON stores the problem, cap table and chosen layout. CSV lists the whole table. Refresh restores the default problem. Calculations run in a worker on this device.

## Use your own lengths

Save this as `strip.json`.

```json
{"lengths":[2,1,2],"folds":"??","limit":3}
```

```sh
node cli.mjs --demo strip.json
node cli.mjs --json strip.json > result.json
node cli.mjs --verify result.json
node cli.mjs --csv choice > choices.csv
```

The two legal assignments have directions MV and VM. Both positions show ? because each can vary. Fix both as VV and the strip cannot fold under these constraints. Try `node cli.mjs --demo jam` to reproduce the conflict.

- Use 2–64 positive integer panel lengths, each at most 10,000, in a common unit. Start at the left end and move right. Each crease reverses travel.
- Specify one M (mountain), V (valley) or ? (open) per join. At the first crease, V takes the next panel upward. This convention reverses at each step.
- Set the maximum number of level slots from 2 through 11. All slots are numbered from 1 at the bottom. Translations within the limit count separately. `possibleFolds` and `optimalFolds` describe each position separately. Solve again after fixing a choice.
- Use regular UTF-8 files up to 250,000 bytes, unique keys and exactly the fields above. Built-ins are `study`, `choice`, `stamps`, `long` and `jam`. Report verification checks consistency by recomputation with this version. It cannot establish who produced the input.
- A completed search can return zero layouts. Exit 1 signals an error such as malformed input or failed verification. Exit 2 with `budget` means the search stopped without a conclusion. Reduce the slot limit or specify more directions for a different, smaller search.

## Reproduction

`npm test` runs core and baseline checks without installing anything. The extended suite uses Python 3.12, Chromium and the locked test dependencies. Tested with Node 24.22.3 and Chromium 156 on Linux.

```sh
python3 -m venv .venv
npm ci --ignore-scripts --no-audit --no-fund
FULL=1 PYTHON=.venv/bin/python BROWSER_TESTS=1 CHROMIUM=/usr/bin/chromium sh tests/run.sh
```

Set CHROMIUM to the available executable. Fresh outputs go to `preview/`. To serve a standalone copy from a fresh checkout, run the following and visit [the local lab](http://127.0.0.1:4173/pleatbench/).

```sh
mkdir -p preview
sh tests/static.sh preview/pleatbench
python3 -m http.server 4173 --bind 127.0.0.1 --directory preview
```

The model tests a final discrete arrangement. It does not determine a folding sequence, bend radii, mechanical clearance or stock consumption. See the [report](REPORT.md), [acceptance criteria](ACCEPTANCE.md), [sources](NOTICE.md) and [MIT licence](LICENSE).

## 简体中文

同一条 11 段纸带，压到 8 层时，最小总折痕宽度为 12。允许 11 层时可降到 7。宽度指相邻两段之间隔着的层位数，紧邻时为零。

使用 Node 22.12 以上版本，在源码目录运行 `node cli.mjs` 即可离线复现。网页可切换简中。先选论文图 2 的右图，再按当前限制优化。最宽折痕会由 5 降至 4，总宽度由 11 降至 7。点选纸段或用滑块方向键逐处检查。约束图的行限制层数，列限制最宽折痕，格内为最小总宽度。可下载 SVG 剖面、JSON 复核报告和 CSV 结果表。

自定义纸带含 2–64 段，每段长度为 1 到 10000 的整数，单位一致。层数上限为 2–11。每处连接填写 M 山折、V 谷折或 ? 待定。层位由下向上编号，整体平移单独计数。上面的 `strip.json` 只有 MV 和 VM 两种解。每个位置单独看都可以任选，两个位置同时选 V 则无解。更改符号后请重新求解。执行 `node cli.mjs --verify result.json` 可复核结果。

运行 `npm test` 复算基准，完整测试和本地网页启动方法见上。超出搜索预算会返回 `budget`，此时是否有解仍未知。几何模型只描述最终离散布局，无法推断实际折叠顺序、材料用量和弯折半径。详见[技术报告](REPORT.md)和[资料许可](NOTICE.md)。
