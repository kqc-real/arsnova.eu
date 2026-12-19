import { version } from '../../../../package.json';
import { DeviceCheckService } from '../../core/device-check.service';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import {
  ProductFeedbackLauncherService,
  resolveProductFeedbackRole,
  resolveProductFeedbackRouteGroup,
} from './product-feedback-launcher.service';

const { challenge, submit } = vi.hoisted(() => ({ challenge: vi.fn(), submit: vi.fn() }));
vi.mock('../../core/trpc.client', () => ({
  trpc: {
    productFeedback: {
      getInAppChallenge: { mutate: challenge },
      submitInAppV2: { mutate: submit },
    },
  },
}));

describe('ProductFeedbackLauncher route context', () => {
  it('sichert den Prüfstand und die Paketversion beim Absenden ohne auf die Prüfung zu warten', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const launcher = TestBed.inject(ProductFeedbackLauncherService);
    const device = TestBed.inject(DeviceCheckService);
    const launch = launcher.resolveLaunchContext();
    expect(launcher.buildContext(launch).deviceCheck).toBeUndefined();
    const report = {
      basics: true,
      live: true,
      storage: true,
      database: null,
      copy: true,
      fullscreen: false,
      download: true,
    };
    device.report.set(report);
    const context = launcher.buildContext(launch);
    device.report.set(null);
    expect(context.deviceCheck).toEqual(report);
    expect(context.appVersion).toBe(version);
    expect(context).not.toHaveProperty('userAgent');
  });
  it('sendet die Prüfung nur nach Zusage und behält bei gemischten Replikaten die Vorgangs-ID', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const launcher = TestBed.inject(ProductFeedbackLauncherService);
    const deviceCheck = {
      basics: true,
      live: true,
      storage: true,
      database: true,
      copy: true,
      fullscreen: false,
      download: true,
    };
    const context = launcher.buildContext(launcher.resolveLaunchContext());
    const draft = {
      role: 'GENERAL' as const,
      idempotencyKey: crypto.randomUUID(),
      message: 'Test',
      context: { ...context, deviceCheck },
    };
    const token = { challengeToken: 'a'.repeat(43) };
    challenge
      .mockResolvedValueOnce(token)
      .mockResolvedValue({ ...token, supportsDeviceCheck: true });
    submit.mockResolvedValue({ ok: true });
    await launcher.submitDraft(draft);
    expect(submit.mock.calls[0][0]).toEqual({ ...draft, ...token, context });
    expect(submit.mock.calls[0][0].context).not.toHaveProperty('deviceCheck');
    submit.mockRejectedValueOnce({ data: { code: 'BAD_REQUEST' } });
    await launcher.submitDraft(draft);
    expect(submit.mock.calls[1][0]).toEqual({ ...draft, ...token });
    expect(submit.mock.calls[2][0]).toEqual(submit.mock.calls[0][0]);
    const error = { data: { code: 'FORBIDDEN' } };
    submit.mockRejectedValueOnce(error);
    await expect(launcher.submitDraft(draft)).rejects.toBe(error);
    expect(submit).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['/de/session/ABC123/vote', 'SESSION_VOTE', 'PARTICIPANT'],
    ['/en/session/ABC123/host', 'SESSION_HOST', 'HOST'],
    ['/quiz/new', 'QUIZ_EDITOR', 'HOST'],
    ['/help', 'HELP', 'GENERAL'],
    ['/feedback/ABC123/vote', 'QUICK_FEEDBACK', 'GENERAL'],
  ] as const)('mappt %s ohne Parameter auf %s / %s', (url, routeGroup, role) => {
    const resolved = resolveProductFeedbackRouteGroup(url);
    expect(resolved).toBe(routeGroup);
    expect(resolveProductFeedbackRole(resolved)).toBe(role);
  });

  it('leitet aus der Presenter-Route keine persönliche Rolle ab', () => {
    const routeGroup = resolveProductFeedbackRouteGroup('/session/ABC123/present');
    expect(routeGroup).toBe('OTHER');
    expect(resolveProductFeedbackRole(routeGroup)).toBe('GENERAL');
  });
});

describe('ProductFeedbackLauncher overlay', () => {
  it('öffnet den In-App-Dialog zentriert mit der Standardfläche und begrenzter Breite', async () => {
    const open = vi.fn().mockReturnValue({ afterClosed: () => ({ subscribe: vi.fn() }) });
    TestBed.configureTestingModule({
      providers: [
        ProductFeedbackLauncherService,
        provideRouter([]),
        { provide: MatDialog, useValue: { open } },
      ],
    });

    await TestBed.inject(ProductFeedbackLauncherService).open();

    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        hasBackdrop: true,
        width: 'min(28rem, calc(100vw - 2rem))',
      }),
    );
    const config = open.mock.calls[0][1];
    expect(config).not.toHaveProperty('position');
    expect(config).not.toHaveProperty('panelClass');
  });
});
