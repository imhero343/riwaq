/**
 * Colour of the phone's bar above the page. Matches the header (--surface in globals.css)
 * and follows the site's own light/dark switch, not the phone's setting.
 */
export const THEME_COLOR = { light: "#f9f9f9", dark: "#141416" } as const;

export function applyThemeColor(dark: boolean) {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? THEME_COLOR.dark : THEME_COLOR.light);
}
