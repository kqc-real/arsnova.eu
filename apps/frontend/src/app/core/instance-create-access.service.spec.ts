import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TRPCClientError } from '@trpc/client';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstanceCreateAccessService } from './instance-create-access.service';
import { getInstanceCreateGrant, setInstanceCreateGrant } from './instance-create-grant';

const query = vi.hoisted(() => vi.fn());
vi.mock('./trpc.client', () => ({ trpc: { instance: { getCreatePolicy: { query } } } }));

const grant = (token: string) => ({
  token,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
});
const unauthorized = (gate: boolean) =>
  new TRPCClientError('Nicht autorisiert', {
    result: {
      error: {
        code: -32_001,
        message: 'Nicht autorisiert',
        data: {
          code: 'UNAUTHORIZED',
          httpStatus: 401,
          ...(gate ? { instanceCreateAccessRequired: true } : {}),
        },
      },
    },
  });

describe('InstanceCreateAccessService', () => {
  let gate: InstanceCreateAccessService;
  let view: DestroyRef;
  let closed: Subject<boolean | undefined>;
  const open = vi.fn();

  beforeEach(() => {
    setInstanceCreateGrant(null);
    query.mockReset();
    open.mockReset();
    closed = new Subject();
    open.mockReturnValue({ afterClosed: () => closed });
    TestBed.configureTestingModule({ providers: [{ provide: MatDialog, useValue: { open } }] });
    gate = TestBed.inject(InstanceCreateAccessService);
    view = TestBed.inject(DestroyRef);
  });

  it('startet an einer offenen Instanz direkt und merkt sich die Policy', async () => {
    query.mockResolvedValue({ publicCreatesRequireUnlock: false });
    const action = vi.fn().mockResolvedValue('created');
    await expect(gate.run(action, view)).resolves.toBe('created');
    await expect(gate.run(action, view)).resolves.toBe('created');
    expect(query).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('wartet auf die Freigabe und startet nach Abbruch keine Mutation', async () => {
    query.mockResolvedValue({ publicCreatesRequireUnlock: true, unlockDurationSeconds: 5_403 });
    const action = vi.fn().mockResolvedValue('created');
    const attempt = gate.run(action, view);
    await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: 5_403 }));
    expect(action).not.toHaveBeenCalled();
    closed.next(undefined);
    await expect(attempt).resolves.toBeUndefined();
    expect(action).not.toHaveBeenCalled();
  });

  it('wiederholt nur den abgelehnten Aufruf nach Erneuerung einer widerrufenen Freigabe', async () => {
    query.mockResolvedValue({ publicCreatesRequireUnlock: true, unlockDurationSeconds: 3_600 });
    setInstanceCreateGrant(grant('a'.repeat(43)));
    const action = vi
      .fn()
      .mockRejectedValueOnce(unauthorized(true))
      .mockResolvedValueOnce('created');
    const attempt = gate.run(action, view);
    await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: 3_600 }));
    expect(getInstanceCreateGrant()).toBeNull();
    expect(action).toHaveBeenCalledOnce();
    setInstanceCreateGrant(grant('b'.repeat(43)));
    closed.next(true);
    await expect(attempt).resolves.toBe('created');
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('reicht andere Autorisierungsfehler weiter', async () => {
    query.mockResolvedValue({ publicCreatesRequireUnlock: false });
    const error = unauthorized(false);
    const action = vi.fn().mockRejectedValue(error);
    await expect(gate.run(action, view)).rejects.toBe(error);
    expect(open).not.toHaveBeenCalled();
    expect(action).toHaveBeenCalledOnce();
  });
});
