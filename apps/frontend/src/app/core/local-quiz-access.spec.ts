import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { PublisherOperationSchema } from '@arsnova/shared-types';
import { afterEach, expect, it, vi } from 'vitest';
import { localQuizAccess } from './local-quiz-access';

const query = vi.hoisted(() => vi.fn());
vi.mock('./trpc.client', () => ({ trpc: { publisher: { presentation: { query } } } }));

afterEach(() => {
  localStorage.removeItem('arsnova-editorial-only');
  TestBed.resetTestingModule();
});

it('gibt die lokale Sammlung mit dem offenen Profil auch nach einer früheren Sperre offline frei', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const { snapshot } = TestBed.inject(Router).routerState;
  const check = () => TestBed.runInInjectionContext(() => localQuizAccess(snapshot.root, snapshot));
  const request = PublisherOperationSchema.parse(
    JSON.parse(readFileSync('../../docs/implementation/phase-0c/arsnova.eu.preview.json', 'utf8')),
  );
  if (request.operation !== 'preview') throw new Error('Profilvorschau erwartet');
  const { creation, features } = request.profile;
  query
    .mockResolvedValueOnce({ creation: 'EDITORIAL', editorialAccess: true })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ creation, editorialAccess: features.editorialAccess })
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce({ data: { code: 'FORBIDDEN' } });

  expect(await check()).toBeInstanceOf(UrlTree);
  expect(await check()).toBeInstanceOf(UrlTree);
  expect(await check()).toBe(true);
  expect(await check()).toBe(true);
  expect(await check()).toBeInstanceOf(UrlTree);
});
