const KEY = 'sidebarSections'

export type SidebarSections = {
  notebooks: boolean
  status: boolean
  tags: boolean
  /** Ids of the expanded notebooks. */
  expanded: string[]
}

export const DEFAULT_SIDEBAR_SECTIONS: SidebarSections = {
  notebooks: true,
  status: true,
  tags: true,
  expanded: []
}

export function parseSidebarSections(value: string | null): SidebarSections {
  try {
    const { notebooks, status, tags, expanded } = JSON.parse(value ?? '')
    if (
      typeof notebooks === 'boolean' &&
      typeof status === 'boolean' &&
      typeof tags === 'boolean' &&
      Array.isArray(expanded) &&
      expanded.every((id) => typeof id === 'string')
    ) {
      return { notebooks, status, tags, expanded }
    }
  } catch {
    // Fall through to the default
  }
  return DEFAULT_SIDEBAR_SECTIONS
}

export function loadSidebarSections(): SidebarSections {
  try {
    return parseSidebarSections(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_SIDEBAR_SECTIONS
  }
}

export function saveSidebarSections(state: SidebarSections): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Open sections and notebooks just won't be remembered
  }
}
