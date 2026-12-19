import { ElementRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type { AdminProductFeedbackDetail } from '@arsnova/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminProductFeedbackPanelComponent } from './admin-product-feedback-panel.component';

const { list, getDetail, createIssueDraft, publishIssue, updateTriage } = vi.hoisted(() => ({
  list: vi.fn(),
  getDetail: vi.fn(),
  createIssueDraft: vi.fn(),
  publishIssue: vi.fn(),
  updateTriage: vi.fn(),
}));
vi.mock('../../core/trpc.client', () => ({
  trpc: {
    admin: {
      productFeedback: {
        list: { query: list },
        getDetail: { query: getDetail },
        createIssueDraft: { mutate: createIssueDraft },
        publishIssue: { mutate: publishIssue },
        updateTriage: { mutate: updateTriage },
      },
    },
  },
}));

describe('AdminProductFeedbackPanelComponent formatting', () => {
  let component: AdminProductFeedbackPanelComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'de-DE' },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        {
          provide: MatDialog,
          useValue: {
            open: vi.fn(() => ({ afterClosed: () => ({ subscribe: vi.fn() }) })),
          },
        },
      ],
    });
    component = TestBed.runInInjectionContext(() => new AdminProductFeedbackPanelComponent());
  });

  it('zeigt System und Browserhauptversion mit Abstand und lässt unbekannte Angaben weg', () => {
    const detail = {
      routeGroup: 'HELP',
      deviceClass: 'DESKTOP',
      browserFamily: 'FIREFOX',
      osFamily: 'MACOS',
      browserMajorVersion: 146,
    } as const;
    expect(component.contextSummary(detail)).toMatch(/^Hilfe · Computer · macOS · Firefox\s146$/);
    expect(
      component.contextSummary({ ...detail, osFamily: 'UNKNOWN', browserMajorVersion: null }),
    ).toBe('Hilfe · Computer · Firefox');
    expect(
      component.contextSummary({ ...detail, osFamily: 'UNKNOWN', browserFamily: 'UNKNOWN' }),
    ).toBe('Hilfe · Computer');
  });
  it('wertet nur den gespeicherten Gerätestand aus', () => {
    const report = {
      basics: true,
      live: true,
      storage: true,
      database: null,
      copy: true,
      fullscreen: false,
      download: true,
    };
    expect(component.deviceStatus(report)).toBe('unknown');
    expect(component.deviceStatus({ ...report, database: true })).toBe('limited');
    expect(component.deviceStatus({ ...report, database: true, fullscreen: true })).toBe('ready');
    expect(component.deviceStatus({ ...report, storage: false })).toBe('storage');
    expect(component.deviceStatus({ ...report, live: false })).toBe('participation');
  });
  it('übernimmt zur Kurzform die volle Build-ID und findet alle fünf Meldungen', async () => {
    const version = '71d911bd654a4e3f53b869e84348d0a1e2d5a15b';
    const items = Array.from({ length: 5 }, (_, i) => ({ id: String(i), appVersion: version }));
    list.mockImplementationOnce(async ({ appVersion }) => ({
      items: items.filter((i) => i.appVersion === appVersion),
      nextCursor: null,
    }));
    const filters = document.createElement('details');
    const field = document.createElement('input');
    field.scrollIntoView = vi.fn();
    filters.append(field);
    expect(component.compactVersion(version)).toBe('71d911bd654a');
    component.filterByVersion(version, filters, field);
    expect(filters.open).toBe(true);
    expect(component.inboxAppVersionFilter).toBe(version);
    await vi.waitFor(() => expect(component.inbox()).toEqual(items));
  });

  it('kürzt nur lange Build-Hashes in der Übersicht', () => {
    expect(component.compactVersion('0123456789abcdef'.repeat(2) + '01234567')).toBe(
      '0123456789ab',
    );
    expect(component.compactVersion('1.5.0-beta.20261219')).toBe('1.5.0-beta.20261219');
  });
  it('formatiert Anteile mit der aktuellen Locale', () => {
    expect(component.formatShare(1, 8)).toMatch(/^12,5\s?%$/);
    expect(component.formatShare(1, 4)).toMatch(/^25\s?%$/);
  });

  it('verschiebt lokale Kalendertage nicht durch eine vorzeitige UTC-Interpretation', () => {
    const selected = new Date(2026, 8, 6);
    const from = new Date(component['dayBoundIso'](selected, false));
    const to = new Date(component['dayBoundIso'](selected, true));

    expect(from.getFullYear()).toBe(2026);
    expect(from.getMonth()).toBe(8);
    expect(from.getDate()).toBe(6);
    expect(from.getHours()).toBe(0);
    expect(to.getDate()).toBe(6);
    expect(to.getHours()).toBe(23);
    expect(to.getMinutes()).toBe(59);
  });

  it('übernimmt Postfachfilter in den LLM-Export', () => {
    component.fromDate = new Date(2026, 7, 1);
    component.inboxSourceFilter = 'IN_APP';
    component.inboxRoleFilter = 'HOST';
    component.inboxKindFilter = 'NOT_WORKING';
    component.inboxVersionFilter = 2;
    component.inboxTextFilter = 'WITH_TEXT';
    const filters = component.currentLlmExportFilters();
    expect(filters.source).toBe('IN_APP');
    expect(filters.role).toBe('HOST');
    expect(filters.kind).toBe('NOT_WORKING');
    expect(filters.collectionVersion).toBe(2);
    expect(filters.text).toBe('WITH_TEXT');
    expect(filters.from).toBeDefined();
  });

  it('öffnet den Löschdialog mit dem Filterdatum „bis“', () => {
    const dialog = TestBed.inject(MatDialog);
    const open = vi.mocked(dialog.open);
    component.toDate = new Date(2026, 7, 31);
    component.openPurgeDialog();
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: { untilDate: component.toDate },
        panelClass: 'admin-product-feedback-dialog-panel',
      }),
    );
  });
});

describe('AdminProductFeedbackPanelComponent plain text', () => {
  it('renders feedback markup as text in the protected detail', () => {
    TestBed.configureTestingModule({
      imports: [AdminProductFeedbackPanelComponent],
      providers: [provideNativeDateAdapter(), provideNoopAnimations()],
    });
    const init = vi
      .spyOn(AdminProductFeedbackPanelComponent.prototype, 'ngOnInit')
      .mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(AdminProductFeedbackPanelComponent);
    const message = '<b>Formatierung im Text</b>';
    fixture.componentInstance.selected.set({
      id: '11111111-1111-4111-8111-111111111111',
      collectionVersion: 2,
      source: 'IN_APP',
      role: 'GENERAL',
      status: 'NEW',
      locale: 'de',
      quarantineStatus: 'NONE',
      message,
      hasMessage: true,
    } as AdminProductFeedbackDetail);
    try {
      fixture.detectChanges();
      const preview = (fixture.nativeElement as HTMLElement).querySelector('.admin-pf__message');
      expect(preview?.textContent).toBe(message);
      expect(preview?.children).toHaveLength(0);
    } finally {
      init.mockRestore();
    }
  });
});

describe('AdminProductFeedbackPanelComponent Issue-Freigabe', () => {
  it('verwirft verspätete Vorschauen und widerruft die Freigabe bei Änderungen', async () => {
    vi.clearAllMocks();
    const detail = (id: string) => ({
      id,
      collectionVersion: 2,
      source: 'IN_APP',
      role: 'GENERAL',
      status: 'NEW',
      locale: 'de',
      quarantineStatus: 'NONE',
    });
    getDetail.mockImplementation(async ({ id }) => detail(id));
    const draftA = Promise.withResolvers<{ title: string; body: string }>();
    createIssueDraft
      .mockReturnValueOnce(draftA.promise)
      .mockResolvedValueOnce({ title: 'B', body: 'Vorschau B' });
    TestBed.configureTestingModule({
      imports: [AdminProductFeedbackPanelComponent],
      providers: [provideNativeDateAdapter(), provideNoopAnimations()],
    });
    const init = vi
      .spyOn(AdminProductFeedbackPanelComponent.prototype, 'ngOnInit')
      .mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(AdminProductFeedbackPanelComponent);
    try {
      const component = fixture.componentInstance;
      fixture.detectChanges();
      await component.selectFeedback('A');
      const pending = component.createIssueDraft();
      await component.selectFeedback('B');
      await component.createIssueDraft();
      draftA.resolve({ title: 'A', body: 'Vorschau A' });
      await pending;
      await fixture.whenStable();
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      expect(component.issueDraft()).toEqual({ title: 'B', body: 'Vorschau B', feedbackId: 'B' });
      expect(host.textContent).toContain('Vorschau B');
      expect(host.textContent).not.toContain('Vorschau A');
      component.issueTitle = 'Titel B';
      component.issueObservation = 'Beobachtung B';
      component.issueApproved = true;
      fixture.detectChanges();
      const field = host.querySelector<HTMLInputElement>('#pfIssueTitle')!;
      field.value = 'Geänderter Titel B';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();
      expect(component.issueApproved).toBe(false);
      await component.publishIssue();
      expect(publishIssue).not.toHaveBeenCalled();

      component.issueApproved = true;
      vi.spyOn(component, 'reload').mockResolvedValue(undefined);
      const publishing = Promise.withResolvers<{ issueNumber: number; issueUrl: string }>();
      publishIssue.mockReturnValueOnce(publishing.promise);
      const submission = component.publishIssue();
      await component.selectFeedback('C');
      expect(component.selected()?.id).toBe('B');
      expect(publishIssue).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          id: 'B',
          title: 'Geänderter Titel B',
          observation: 'Beobachtung B',
          approved: true,
        }),
      );
      publishing.resolve({
        issueNumber: 123,
        issueUrl: 'https://github.com/owner/repo/issues/123',
      });
      await submission;
      expect(component.issueDraft()).toBeNull();
      expect(component.issueApproved).toBe(false);

      const outdated = Promise.withResolvers<{ title: string; body: string }>();
      createIssueDraft.mockReturnValueOnce(outdated.promise);
      updateTriage.mockResolvedValueOnce({ ok: true });
      const pendingRefresh = component.createIssueDraft();
      await component.saveClassification();
      outdated.resolve({ title: 'B vor Bearbeitung', body: 'Veraltete Vorschau' });
      await pendingRefresh;
      expect(component.selected()?.id).toBe('B');
      expect(component.issueDraft()).toBeNull();
    } finally {
      fixture.destroy();
      // Material can have a floating-label measurement queued outside Angular's stability tracking.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      init.mockRestore();
    }
  });
});
