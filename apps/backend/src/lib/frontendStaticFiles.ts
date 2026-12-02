import express from 'express';

const staticDirectory = /^\/(?:[a-z]{2}\/)?(?:assets|media)(?:\/|$)/i;
const staticExtension =
  /(?:\.|%2e)(?:[cm]?js|css|map|woff2?|ttf|otf|webmanifest|json|html|txt|xml|svg|ico|png|jpe?g|gif|webp|avif|mp3|wav)\/?$/i;

export function createFrontendStaticFilesRouter(frontendDist: string): express.Router {
  const router = express.Router();
  router.use(express.static(frontendDist));
  router.get([staticDirectory, staticExtension], (_req, res) => {
    res.set('Cache-Control', 'no-store').status(404).end();
  });
  return router;
}
