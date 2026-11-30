import { ElementRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type { AdminProductFeedbackDetail } from '@arsnova/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminProductFeedbackPanelComponent } from './admin-product-feedback-panel.component';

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
