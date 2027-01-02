import { useContext } from 'react'
import { ShellContext } from '../app-shell-context'

export function useAppShell() {
  return useContext(ShellContext)
}
