import { z } from 'zod';
import { APP_LOCALES } from './app-locale';

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const image = z.string().regex(/^\/publisher-assets\/[a-z0-9-]{1,64}\.(?:png|webp)$/);
const icon = z.string().regex(/^\/publisher-assets\/[a-z0-9-]{1,64}\.png$/);
const text = z.string().trim().min(1).max(200);
const font = z.strictObject({
  family: z.enum(['SYSTEM', 'SERIF', 'HUMANIST', 'SANS']),
  file: z
    .string()
    .regex(/^\/publisher-assets\/[a-z0-9-]{1,64}\.woff2$/)
    .optional(),
  weight: z.int().min(400).max(800).multipleOf(100),
  scale: z.number().min(1).max(1.25),
});

function luminance(value: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, factor, i) => {
    const v = parseInt(value.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return sum + factor * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
}
export function publisherContrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const colors = z
  .strictObject({
    primary: color,
    onPrimary: color,
    primaryContainer: color,
    onPrimaryContainer: color,
    secondary: color,
    onSecondary: color,
    secondaryContainer: color,
    onSecondaryContainer: color,
    tertiary: color,
    onTertiary: color,
    tertiaryContainer: color,
    onTertiaryContainer: color,
    error: color,
    onError: color,
    errorContainer: color,
    onErrorContainer: color,
    background: color,
    onBackground: color,
    surface: color,
    onSurface: color,
    surfaceDim: color,
    surfaceBright: color,
    surfaceVariant: color,
    onSurfaceVariant: color,
    surfaceContainerLowest: color,
    surfaceContainerLow: color,
    surfaceContainer: color,
    surfaceContainerHigh: color,
    surfaceContainerHighest: color,
    inverseSurface: color,
    inverseOnSurface: color,
    inversePrimary: color,
    outline: color,
    outlineVariant: color,
    surfaceTint: color,
    scrim: color,
    shadow: color,
    primaryFixed: color,
    primaryFixedDim: color,
    onPrimaryFixed: color,
    onPrimaryFixedVariant: color,
    secondaryFixed: color,
    secondaryFixedDim: color,
    onSecondaryFixed: color,
    onSecondaryFixedVariant: color,
    tertiaryFixed: color,
    tertiaryFixedDim: color,
    onTertiaryFixed: color,
    onTertiaryFixedVariant: color,
  })
  .superRefine((roles, ctx) => {
    const pairs: [keyof typeof roles, keyof typeof roles][] = [
      ['primary', 'onPrimary'],
      ['secondary', 'onSecondary'],
      ['tertiary', 'onTertiary'],
      ['error', 'onError'],
      ['primaryContainer', 'onPrimaryContainer'],
      ['secondaryContainer', 'onSecondaryContainer'],
      ['tertiaryContainer', 'onTertiaryContainer'],
      ['errorContainer', 'onErrorContainer'],
      ['background', 'onBackground'],
      ['surface', 'onSurface'],
      ['surface', 'onSurfaceVariant'],
      ['surface', 'primary'],
      ['surface', 'error'],
      ['surfaceVariant', 'onSurfaceVariant'],
      ['inverseSurface', 'inverseOnSurface'],
      ['inverseSurface', 'inversePrimary'],
      ['surfaceContainerLowest', 'onSurface'],
      ['surfaceContainerLow', 'onSurface'],
      ['surfaceContainer', 'onSurface'],
      ['surfaceContainerHigh', 'onSurface'],
      ['surfaceContainerHighest', 'onSurface'],
    ];
    for (const [bg, fg] of pairs) {
      if (publisherContrast(roles[bg], roles[fg]) < 4.5)
        ctx.addIssue({ code: 'custom', path: [fg], message: 'Contrast < 4.5:1 on ' + bg });
    }
  });

export const PublisherDesignSchema = z.strictObject({
  colors: z.strictObject({ light: colors, dark: colors }).optional(),
  typography: z.strictObject({ body: font, heading: font }).optional(),
  logoDarkPath: image.optional(),
  shareImagePath: image.optional(),
  seo: z
    .record(
      z.enum(APP_LOCALES),
      z.strictObject({
        title: text.max(120),
        description: text.optional(),
      }),
    )
    .optional(),
  poweredByArsnova: z.boolean().optional(),
  homeBrand: z.strictObject({ light: image, dark: image }).optional(),
  favicon: icon.optional(),
  background: image.optional(),
  whiteLabel: z.boolean().optional(),
  navigation: z
    .strictObject({
      channels: z
        .array(z.enum(['CLASSROOM', 'EVENT', 'QUICK']))
        .nonempty()
        .refine((v) => new Set(v).size === v.length),
      productInfo: z.boolean(),
      feedback: z.boolean(),
      announcements: z.boolean(),
      presetSwitcher: z.boolean().optional(),
      themeSwitcher: z.boolean().optional(),
    })
    .optional(),
  pwa: z
    .strictObject({
      name: text,
      shortName: text.max(30),
      icon192: icon,
      icon512: icon,
      themeColor: color,
      backgroundColor: color,
    })
    .optional(),
  classroom: z.strictObject({ showLogo: z.boolean(), showName: z.boolean() }).optional(),
  report: z
    .strictObject({
      showLogo: z.boolean(),
      logoPath: image.optional(),
      accent: color.refine((v) => publisherContrast(v, '#ffffff') >= 4.5),
    })
    .optional(),
  texts: z
    .partialRecord(
      z.enum(APP_LOCALES),
      z.strictObject({
        learner: z
          .strictObject({
            joinTitle: text.max(65),
            codePrompt: text.max(75),
            teacherTitle: text.max(75),
            teacherHint: text,
            live: z
              .strictObject({
                bothHint: text,
                qaHint: text,
                quickFeedbackHint: text,
                qaHeading: text.max(75),
                quickFeedbackHeading: text.max(75),
                questionLabel: text.max(75),
              })
              .optional(),
          })
          .optional(),
        title: text.max(90),
        subtitle: text,
        welcome: text.optional(),
        editorialNote: text.optional(),
        reportHeader: text.max(70).optional(),
        reportFooter: text.max(90).optional(),
        links: z
          .array(
            z.strictObject({ label: text.max(55), url: z.url({ protocol: /^https$/ }).max(500) }),
          )
          .max(4)
          .optional(),
      }),
    )
    .optional(),
});
export type PublisherDesign = z.infer<typeof PublisherDesignSchema>;
