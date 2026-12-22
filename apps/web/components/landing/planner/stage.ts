import { createContext, useContext } from 'react'

/** The planner's own screen: pop-ups are drawn into it, and steps ask it how much room they have. */
export type Stage = {
  node: HTMLElement | null
  /** "sheet": the step rises from the bottom over the scene. "side": it stands beside it. */
  mode: 'sheet' | 'side'
}
export const StageContext = createContext<Stage>({ node: null, mode: 'sheet' })
export const useStage = () => useContext(StageContext)
