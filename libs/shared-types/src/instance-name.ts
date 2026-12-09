export const DEFAULT_INSTANCE_NAME = 'arsnova.eu';
export const DEFAULT_INSTANCE_ORIGIN = `https://${DEFAULT_INSTANCE_NAME}`;
export const INSTANCE_MEDIA_PATH = '/instance-assets';

export type InstanceName = string;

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

export function instanceDemoPdfPath(fileName: string): string {
  return `${INSTANCE_MEDIA_PATH}/demo/${fileName}`;
}

export const DEMO_PDF_FILE_PATTERN =
  /^demo-session-results-30(?:\.(de|en|fr|es|it))?(-pdfua)?\.pdf$/;
export const PWA_SCREENSHOT_FILE_PATTERN = /^screenshot-(?:wide|narrow)(?:-[a-z]+)?\.png$/;

const priorAppHosts = new Set([DEFAULT_INSTANCE_NAME, 'arsnova.click']);
const localDemoAsset = /^\/(?:[a-z]{2}\/)?assets\/demo\/([^/]+)$/;
const legacyNewsBrand =
  /https?:\/\/(?:www\.)?arsnova\.(?:eu|click)(?![\w-]|\.[\w-])(?::\d+)?|(?<![@./\w-])(?:www\.)?arsnova\.(?:eu|click)(?![\w-]|\.[\w-])/gi;
const legacyImageOrigin = /^https?:\/\/(?:www\.)?arsnova\.(?:eu|click)(?::\d+)?(?=\/|[?#]|$)/i;

/** Apply the current brand to titles and copy while preserving contact addresses. */
export function formatNewsInstanceText(text: string, instanceOrigin: string): string {
  const instanceName = resolveInstanceName(instanceOrigin);
  return text.replaceAll(legacyNewsBrand, (value) =>
    /^https?:\/\//i.test(value) ? instanceOrigin : instanceName,
  );
}

/** Rebase News links while preserving their labels, locale, query and fragment. */
function rebaseNewsLinks(html: string, instanceOrigin: string): string {
  return html.replaceAll(
    /(<a\b[^>]*?\shref=")([^"]+)("[^>]*>)([\s\S]*?)(<\/a>)/gi,
    (match, before: string, href: string, after: string, label: string, close: string) => {
      try {
        const url = new URL(href, `${instanceOrigin}/`);
        if (
          (url.protocol !== 'https:' && url.protocol !== 'http:') ||
          url.username ||
          url.password ||
          (!priorAppHosts.has(url.hostname.replace(/^www\./, '')) && url.origin !== instanceOrigin)
        ) {
          return match;
        }

        const demoFile = url.pathname.match(localDemoAsset)?.[1];
        const useBrandedPdf = demoFile && DEMO_PDF_FILE_PATTERN.test(demoFile);
        if (!useBrandedPdf && !/^https?:\/\//i.test(href)) return match;
        const pathname = useBrandedPdf ? instanceDemoPdfPath(demoFile) : url.pathname;
        const target = `${instanceOrigin}${pathname}${url.search}${url.hash}`;
        return `${before}${target}${after}${label === href ? target : label}${close}`;
      } catch {
        return match;
      }
    },
  );
}

/** Apply the current brand to rendered, sanitized News in the browser or a static document. */
export function formatNewsInstanceHtml(html: string, instanceOrigin: string): string {
  return rebaseNewsLinks(html, instanceOrigin).replaceAll(
    /<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+/g,
    (part) => {
      if (!part.startsWith('<')) return formatNewsInstanceText(part, instanceOrigin);
      return part.replaceAll(
        /(\s)(src|title|alt|aria-label)="([^"]*)"/gi,
        (_match, space: string, name: string, value: string) => {
          const branded =
            name === 'src'
              ? value.replace(legacyImageOrigin, instanceOrigin)
              : formatNewsInstanceText(value, instanceOrigin);
          return `${space}${name}="${branded}"`;
        },
      );
    },
  );
}
