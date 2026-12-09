const OLD_CONVERTER = "/tools/convert";

/**
 * The converter lived at /tools/convert/ until the tools got their groups. Its pages go to
 * /tools/converters/ (licenses to /tools/licenses/). Its service worker file stays: the
 * one now at that address retires the old service worker (cloudflare/sw-retire.js).
 */
export function oldConverterRedirect(url: URL): string | null {
  const path = url.pathname;
  if (path !== OLD_CONVERTER && !path.startsWith(`${OLD_CONVERTER}/`)) return null;
  if (path === `${OLD_CONVERTER}/sw.js`) return null;
  const rest = path.slice(OLD_CONVERTER.length + 1);
  const target = rest.startsWith("licenses") ? "/tools/licenses/" : "/tools/converters/";
  return `${url.origin}${target}${url.search}`;
}
