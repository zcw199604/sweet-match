import { createGame } from '../duck-core.js'

self.onmessage = ({ data: { level, seed } }) => self.postMessage(createGame(level, seed))
