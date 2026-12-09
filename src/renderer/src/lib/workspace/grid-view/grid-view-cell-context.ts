import { createContext } from 'react'

/** True inside a grid view cell, whose header takes the title-bar row; its tab strips reserve no app chrome. */
export const GridViewCellContext = createContext(false)
