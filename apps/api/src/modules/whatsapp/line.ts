/** A code is waited for with the page open, so it goes ahead of the news. It keeps the pause too. */
export type Lane = 'codes' | 'news'
export type Line = <T>(send: () => Promise<T>, lane?: Lane) => Promise<T>

/**
 * One line for everything that leaves: one send at a time, with a pause of `minMs` to `maxMs` before
 * the next, whoever they are for. The pause is never twice the same, like a person writing.
 */
export function sendingLine(minMs: number, maxMs: number): Line {
  const waiting: Record<Lane, (() => Promise<void>)[]> = { codes: [], news: [] }
  // Counted from the start, so a restart of the API does not cut a pause short.
  let last = Date.now()
  let moving = false

  async function move(): Promise<void> {
    if (moving) return
    moving = true
    while (waiting.codes.length > 0 || waiting.news.length > 0) {
      const wait = last + minMs + Math.random() * (maxMs - minMs) - Date.now()
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      // Chosen after the pause: a code asked for meanwhile is the next to leave.
      await (waiting.codes.shift() ?? waiting.news.shift())?.()
      last = Date.now()
    }
    moving = false
  }

  return (send, lane = 'news') =>
    new Promise((resolve, reject) => {
      waiting[lane].push(async () => {
        try {
          resolve(await send())
        } catch (error) {
          reject(error)
        }
      })
      void move()
    })
}
