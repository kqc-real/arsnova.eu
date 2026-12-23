import express from 'express';
import { join } from 'node:path';

const staticDirectory = /^\/(?:[a-z]{2}\/)?(?:assets|media)(?:\/|$)/i;
const staticExtension =
  /(?:\.|%2e)(?:[cm]?js|css|map|woff2?|ttf|otf|webmanifest|json|html|txt|xml|svg|ico|png|jpe?g|gif|webp|avif|mp3|wav)\/?$/i;
const fingerprintedDemoImage = /[/\\]assets[/\\]demo[/\\][^/\\]+-[a-f0-9]{12}\.webp$/;

export function createFrontendStaticFilesRouter(
  frontendDist: string,
  fallbackLocale?: string,
  instanceDist?: string,
  videoDirectory = '/app/videos',
): express.Router {
  const router = express.Router();
  const options: Parameters<typeof express.static>[1] = {
    setHeaders(res, file) {
      if (fingerprintedDemoImage.test(file)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  };
  if (instanceDist) router.use(express.static(instanceDist));
  if (fallbackLocale) {
    router.use('/assets', express.static(join(frontendDist, fallbackLocale, 'assets'), options));
  }
  router.use(express.static(frontendDist, options));
  // Prefer current image assets, then fall back to archived media for open tabs.
  router.use(
    /^\/(?:(?:de|en|fr|es|it)\/)?assets\/videos(?=\/[a-z-]+\/[a-z0-9-]+-v[1-9]\d*\.(?:mp4|vtt|webp)$)/,
    express.static(videoDirectory, { index: false, redirect: false }),
  );
  router.get([staticDirectory, staticExtension], (_req, res) => {
    res.set('Cache-Control', 'no-store').status(404).end();
  });
  return router;
}
