/**
 * Distance between the mobile bottom navigation and the bottom screen edge.
 * The 1rem minimum matches the navigation's horizontal inset (`inset-x-4`).
 * Subtracting 1rem from the safe-area inset keeps the navigation clear of the
 * iOS home indicator without leaving the full inset as empty space.
 */
export const APP_BOTTOM_NAV_BOTTOM_OFFSET =
  'max(1rem, calc(env(safe-area-inset-bottom) - 1rem))';
export const APP_BOTTOM_NAV_GRID_CLASS_NAME =
  'grid h-16 grid-cols-3 p-1.5 min-[112.5rem]:h-auto min-[112.5rem]:w-20 min-[112.5rem]:grid-cols-1 min-[112.5rem]:grid-rows-[repeat(3,4rem)]';
export const APP_BOTTOM_NAV_ITEM_CLASS_NAME =
  'flex flex-col items-center justify-center gap-1 text-xs';
export const NAVIGATION_LENS_EXPANSION_PIXELS = 12;
