import { describe, expect, it } from 'vitest';
import { actionsFor, isDestructive, noteModeFor } from './seller-actions';

describe('seller actions', () => {
  it('offers only valid actions for each status', () => {
    expect(actionsFor('PENDING')).toEqual(['approve', 'reject']);
    expect(actionsFor('APPROVED')).toEqual(['suspend']);
    expect(actionsFor('REJECTED')).toEqual(['approve']);
    expect(actionsFor('SUSPENDED')).toEqual(['reactivate']);
    expect(actionsFor(null)).toEqual([]);
  });
  it('requires a note for rejecting and suspending', () => {
    expect(noteModeFor('reject')).toBe('required');
    expect(noteModeFor('suspend')).toBe('required');
    expect(noteModeFor('approve')).toBe('optional');
    expect(isDestructive('suspend')).toBe(true);
    expect(isDestructive('reactivate')).toBe(false);
  });
});
