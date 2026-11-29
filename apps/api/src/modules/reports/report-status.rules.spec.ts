import { ReportStatus as R } from '@prisma/client';
import { canMoveReport, statusesThatCanMoveTo } from './report-status.rules';

describe('report workflow', () => {
  it('open reports can go anywhere forward', () => {
    expect(canMoveReport(R.OPEN, R.IN_REVIEW)).toBe(true);
    expect(canMoveReport(R.OPEN, R.RESOLVED)).toBe(true);
    expect(canMoveReport(R.OPEN, R.DISMISSED)).toBe(true);
  });
  it('in-review reports can be decided but not reopened', () => {
    expect(canMoveReport(R.IN_REVIEW, R.RESOLVED)).toBe(true);
    expect(canMoveReport(R.IN_REVIEW, R.OPEN)).toBe(false);
  });
  it('decided reports are final', () => {
    for (const to of [R.OPEN, R.IN_REVIEW, R.RESOLVED, R.DISMISSED]) {
      expect(canMoveReport(R.RESOLVED, to)).toBe(false);
      expect(canMoveReport(R.DISMISSED, to)).toBe(false);
    }
  });
  it('lists which statuses may move to a target', () => {
    expect(statusesThatCanMoveTo(R.IN_REVIEW)).toEqual([R.OPEN]);
    expect(statusesThatCanMoveTo(R.RESOLVED)).toEqual([R.OPEN, R.IN_REVIEW]);
    expect(statusesThatCanMoveTo(R.OPEN)).toEqual([]);
  });
});
