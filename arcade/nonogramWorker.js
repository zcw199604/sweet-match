import { createGame } from '../nonogram-core.js'

self.onmessage = ({ data: { level, seed } }) => self.postMessage(createGame(level, seed))
