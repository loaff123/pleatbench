# Sources and rights

Pleatbench code, diagrams and documentation are available under the accompanying MIT licence. All displayed sections are drawn from level vectors by this project. No paper artwork, external fonts or third-party runtime libraries are bundled.

- Demaine, E. D., Eppstein, D., Hesterberg, A., Ito, H., Lubiw, A., Uehara, R. and Uno, Y. [Folding a Paper Strip to Minimize Thickness](https://doi.org/10.1016/j.jda.2015.09.003), Journal of Discrete Algorithms 36 (2016), 18–26. [Conference paper](https://erikdemaine.org/papers/Thickness_WALCOM2015/paper.pdf), WALCOM 2015, Figure 2 and sections 2 and 4. The example uses relative grid distances read manually from that figure. The four-unknown example changes its instructions. The implementation follows the paper’s leveled folding model and extends the sweep to compute cap tables, multiplicities and direction sets.
- The OEIS Foundation Inc., [A000136](https://oeis.org/A000136), labelled stamp foldings. Small integer totals serve as numerical cross-checks. See also S. Legendre, [Foldings and Meanders](https://arxiv.org/abs/1302.2025). Sources consulted 27 December 2026.

Test-only npm packages are installed separately. Playwright and Playwright Core use Apache-2.0, axe-core uses MPL-2.0 and optional macOS fsevents uses MIT. See package-lock.json in the source distribution. The solver and diagrams require no package installation.

代码、图示和文档使用 MIT 许可。默认示例按上列论文图 2 的相对网格距离读出，由本项目自行绘制剖面。邮票折叠的计数用作小规模数值校验。网页不包含外部库。
