/**
 * Real anchors for link-like Pressables on web (inspector-reports-log fix cycle 1, defect 1).
 *
 * react-native-web leaves keyboard activation of `role="link"` to the browser: Enter on an
 * `<a href>` fires `click` (which runs `onPress`), but a `div role="link"` gets nothing. Giving the
 * Pressable an `href` makes react-native-web render an `<a href>`. A plain click or Enter then
 * navigates in the app (the browser's page load is prevented); a modified click (new tab or window)
 * is left to the browser. `Link asChild` is not used here: its Slot merges a function `style` into
 * `{}` and react-native-web's Pressable replaces the Link's `onClick` with its own.
 * On native there is no `href`, and `onPress` just navigates.
 */
import { Link, type Href } from 'expo-router';
import { Platform, type GestureResponderEvent } from 'react-native';

type ClickLike = { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; button?: number; preventDefault?: () => void };

/** `{ href }` (the URL path of `href`) on web, `{}` on native. Spread onto a Pressable. */
export function webHref(href: Href): object {
  return Platform.OS === 'web' ? { href: Link.resolveHref(href) } : {};
}

/** `{ href, hrefAttrs }` for an external link opened in a new tab on web, `{}` on native. */
export function webExternalHref(url: string): object {
  return Platform.OS === 'web' ? { href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } : {};
}

/**
 * The `onPress` of a Pressable that also has `webHref(...)`: runs `navigate` for a plain click or
 * Enter, and leaves modified clicks (Ctrl/Cmd/Shift, other buttons) to the browser.
 */
export function onLinkPress(navigate: () => void): (event?: GestureResponderEvent) => void {
  return (event) => {
    if (Platform.OS === 'web' && event) {
      const click = event as unknown as ClickLike;
      if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey || (click.button ?? 0) !== 0) return;
      click.preventDefault?.();
    }
    navigate();
  };
}
