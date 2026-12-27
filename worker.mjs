import { solve } from './engine.mjs'
self.onmessage = (e) => {
  try {
    self.postMessage({ result: solve(e.data) })
  } catch (err) {
    self.postMessage({ error: err.message })
  }
}
