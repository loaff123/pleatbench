# Decision gates before solver runs

Use the discrete leveled strip model from Demaine et al. (2015 conference version, Fig. 2). Freeze a manual transcription from horizontal distances, in diagram grid units, as [1,1,1,4,4,5,3,4,7,4,1] and VMVMVVMMMM. Replay the three reported layouts and check the optimal envelope is at least as good as each at its own caps. Do not presume the published witnesses are optimal.

1. Solve for every height cap 2 to H and individual crease width cap 0 to h−2. Report minimum total width, count attaining it, total valid level assignments and one replayable layout. Distinguish impossible, resource stop and invalid input. For 2–64 integer panels, H up to 11 and M/V/? directions. Include tied placements and explicit slot translations.
2. Independently compare all cell minima, optimal counts and witnesses on ≥300 small cases. Compare unrestricted equal strips of 2 through 9 panels at height n with published labelled stamp folding counts. Reject ≥6 corrupted reports. Check end touches, nested, opposed and coincident turns, long panels, reflections and impossible folds.
3. Compare exact and first feasible designs, and time a direct enumeration baseline on identical small inputs with 30 CPU seconds per batch. Record limitations and failures. Test the 11-panel example, 9-panel unrestricted equal strip and a 64-panel shallow strip within 10 seconds each and 384 MiB RSS on Linux Node. Fail closed on excessive search.
4. Reproducible offline CLI and accessible bilingual static lab, diagram and evidence downloads. Test keyboard, touch, malformed input, refresh, downloads, console, axe and screens at 1280, 390 and 320 pixels under /pleatbench/. Independent review, audit rights and history, rebuild cleanly and retest. Check remote release and live behaviour separately.

## Extension after the first study run

For unspecified directions, compare which individual directions occur in feasible and minimum-total assignments at every cap. Check both masks against independent strip-order enumeration on all 151 inputs. Include a counterexample where individually possible choices cannot be combined. Show both masks in the lab. Re-run all earlier gates with this extension.
