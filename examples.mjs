export const samples = {
  study: { lengths: [1, 1, 1, 4, 4, 5, 3, 4, 7, 4, 1], folds: 'VMVMVVMMMM', limit: 11 },
  stamps: { lengths: Array(8).fill(1), folds: '???????', limit: 8 },
  jam: { lengths: [2, 1, 2], folds: 'VV', limit: 5 },
}
// Manual grid reading of Fig. 2, Demaine et al., WALCOM 2015.
export const studyLevels = [
  [1, 2, 3, 4, 5, 6, 3, 2, 9, 7, 8],
  [2, 3, 4, 5, 6, 7, 4, 3, 8, 1, 2],
  [1, 2, 3, 4, 7, 10, 9, 8, 11, 5, 6],
]
samples.long = {
  lengths: Array.from({ length: 64 }, (_, i) => (i % 2 ? 1 : 3)),
  folds: '?'.repeat(63),
  limit: 6,
}

samples.choice = { lengths: samples.study.lengths.slice(), folds: 'V?VM?V??MM', limit: 9 }
