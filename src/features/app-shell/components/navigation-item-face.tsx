import type { APP_NAVIGATION_ITEMS } from '../constants/app-navigation';

interface NavigationItemFaceProps {
  readonly navigation_item: (typeof APP_NAVIGATION_ITEMS)[number];
}

export function NavigationItemFace({
  navigation_item
}: NavigationItemFaceProps) {
  const NavigationIcon = navigation_item.icon;

  return (
    <>
      <NavigationIcon className="size-5" aria-hidden="true" />
      <span>{navigation_item.label}</span>
    </>
  );
}
