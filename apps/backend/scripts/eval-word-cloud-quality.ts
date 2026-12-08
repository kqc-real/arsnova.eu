import { resolve } from 'node:path';
import { evaluateWordCloudQuality, readQualityCorpus } from './lib/word-cloud-quality-eval';

const corpusPath = process.argv[2];
const examples = resolve('docs/examples');
const corpus = readQualityCorpus(
  corpusPath ?? resolve(examples, 'word-cloud-quality-classroom.v1.json'),
);
const pilot = corpusPath
  ? []
  : readQualityCorpus(resolve(examples, 'word-cloud-multitopic-corpus.json'));
const image = process.env.WORD_CLOUD_BENCH_IMAGE ?? 'arsnova-wordcloud-encoder:e5-small';

try {
  const report = evaluateWordCloudQuality(corpus, pilot, image);
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
