/**
 * haineaux.com answers plain HTTP too, and the zone does not upgrade it ("Always Use HTTPS"
 * is a zone-wide setting, left to the site owner). The Worker upgrades every /tools request
 * itself, keeping path and query. Local previews (wrangler dev on localhost) are left alone.
 * No HSTS header on purpose: it would bind the whole domain, which /tools does not own.
 */
export function httpsRedirect(url: URL): string | null {
  if (url.protocol !== "http:") return null;
  if (url.hostname !== "haineaux.com" && !url.hostname.endsWith(".haineaux.com")) return null;
  return `https://${url.host}${url.pathname}${url.search}`;
}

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
