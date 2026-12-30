export const DEFAULT_INSTANCE_NAME = 'arsnova.eu';
export const DEFAULT_INSTANCE_ORIGIN = `https://${DEFAULT_INSTANCE_NAME}`;
export const DEFAULT_INFO_LANDING_ORIGIN = `https://info.${DEFAULT_INSTANCE_NAME}`;
export const INFO_LANDING_ORIGIN_META_NAME = 'arsnova-info-landing-origin';
export const INSTANCE_MEDIA_PATH = '/instance-assets';

export type InstanceName = string;

export function instanceTitlePrefix(name: InstanceName): string {
  if (name === 'staging.arsnova.eu') return '[STAGING] ';
  return name === 'arsnova.click' || name === 'www.arsnova.click' ? '[TEST] ' : '';
}

/** Liefert den öffentlichen HTTPS-Ursprung. Lokale URLs nutzen die Standardmarke. */
export function resolveInstanceOrigin(publicUrl: string | undefined): string {
  const [primary] = (publicUrl ?? '').split(',', 1);
  if (!primary?.trim()) return DEFAULT_INSTANCE_ORIGIN;
  try {
    const url = new URL(primary.trim());
    const hostname = url.hostname.replace(/\.$/, '');
    if (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      !url.username &&
      !url.password &&
      hostname.length <= 253 &&
      /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(
        hostname,
      ) &&
      /[a-z]/i.test(hostname)
    ) {
      url.hostname = hostname;
      url.protocol = 'https:';
      return url.origin;
    }
  } catch {
    // Invalid local or pre-render context.
  }
  return DEFAULT_INSTANCE_ORIGIN;
}

export function resolveInstanceName(publicUrl: string | undefined): InstanceName {
  return new URL(resolveInstanceOrigin(publicUrl)).hostname;
}

/** Die öffentlichen Instanzen haben eigene Standardziele. Eigenbetrieb kann eine Origin setzen. */
export function resolveInfoLandingOrigin(
  publicUrl: string | undefined,
  configuredInfoUrl?: string,
): string {
  if (configuredInfoUrl?.trim()) {
    try {
      const url = new URL(configuredInfoUrl);
      if (
        url.protocol === 'https:' &&
        url.href === `${url.origin}/` &&
        resolveInstanceOrigin(url.origin) === url.origin
      ) {
        return url.origin;
      }
    } catch {
      // Use the instance default for invalid configuration.
    }
  }
  return resolveInstanceName(publicUrl) === 'arsnova.click'
    ? 'https://info.arsnova.click'
    : DEFAULT_INFO_LANDING_ORIGIN;
}

export function instanceDemoPdfPath(fileName: string): string {
  return `${INSTANCE_MEDIA_PATH}/demo/${fileName}`;
}

export const DEMO_PDF_FILE_PATTERN =
  /^demo-session-results-30(?:\.(de|en|fr|es|it))?(-pdfua)?\.pdf$/;
export const PWA_SCREENSHOT_FILE_PATTERN = /^screenshot-(?:wide|narrow)(?:-[a-z]+)?\.png$/;

const priorAppHosts = new Set([DEFAULT_INSTANCE_NAME, 'arsnova.click']);
const localDemoAsset = /^\/(?:[a-z]{2}\/)?assets\/demo\/([^/]+)$/;
const legacyNewsBrand =
  /https?:\/\/(?:www\.)?arsnova\.(?:eu|click)(?![\w-]|\.[\w-])(?::\d+)?|(?:www\.)?arsnova\.(?:eu|click)(?![\w-]|\.[\w-])/gi;
const legacyImageOrigin = /^https?:\/\/(?:www\.)?arsnova\.(?:eu|click)(?::\d+)?(?=\/|[?#]|$)/i;

/** Apply the current brand to titles and copy while preserving contact addresses. */
export function formatNewsInstanceText(text: string, instanceOrigin: string): string {
  const instanceName = resolveInstanceName(instanceOrigin);
  // Check the prefix outside the regex so Safari 15 can parse the browser bundle.
  return text.replaceAll(legacyNewsBrand, (value, offset: number) => {
    if (/^https?:\/\//i.test(value)) return instanceOrigin;
    return /[@./\w-]/.test(text.charAt(offset - 1)) ? value : instanceName;
  });
}

/** Rebase a News link while preserving its locale, query and fragment. */
function rebaseNewsLink(href: string, instanceOrigin: string): string {
  try {
    const url = new URL(href, `${instanceOrigin}/`);
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username ||
      url.password ||
      (!priorAppHosts.has(url.hostname.replace(/^www\./, '')) && url.origin !== instanceOrigin)
    ) {
      return href;
    }

    const demoFile = url.pathname.match(localDemoAsset)?.[1];
    const useBrandedPdf = demoFile && DEMO_PDF_FILE_PATTERN.test(demoFile);
    if (!useBrandedPdf && !/^https?:\/\//i.test(href)) return href;
    const pathname = useBrandedPdf ? instanceDemoPdfPath(demoFile) : url.pathname;
    return `${instanceOrigin}${pathname}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}

/** Apply the current brand to rendered, sanitized News in the browser or a static document. */
export function formatNewsInstanceHtml(html: string, instanceOrigin: string): string {
  let link: { href: string; branded: string } | undefined;
  // Match a single HTML tag or text run at a time. Never scan across tags for a closing anchor.
  return html.replaceAll(/<(?:[^<>"']|"[^"]*"|'[^']*')*>|[^<]+/g, (part) => {
    if (!part.startsWith('<')) {
      if (link && part === link.href) return link.branded;
      return formatNewsInstanceText(part, instanceOrigin);
    }
    const opensLink = /^<a(?:\s|>)/i.test(part);
    if (opensLink || /^<\/a\s*>/i.test(part)) link = undefined;
    return part.replaceAll(
      /(\s)(href|src|title|alt|aria-label)="([^"]*)"/gi,
      (_match, space: string, name: string, value: string) => {
        let branded = value;
        switch (name.toLowerCase()) {
          case 'href':
            if (opensLink) {
              branded = rebaseNewsLink(value, instanceOrigin);
              link = { href: value, branded };
            }
            break;
          case 'src':
            branded = value.replace(legacyImageOrigin, instanceOrigin);
            break;
          default:
            branded = formatNewsInstanceText(value, instanceOrigin);
        }
        return `${space}${name}="${branded}"`;
      },
    );
  });
}
