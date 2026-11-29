import { ReportStatus } from '@prisma/client';

/** A report moves forward only. RESOLVED and DISMISSED are final, so the history of a decision cannot be rewritten. */
export const REPORT_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  OPEN: [ReportStatus.IN_REVIEW, ReportStatus.RESOLVED, ReportStatus.DISMISSED],
  IN_REVIEW: [ReportStatus.RESOLVED, ReportStatus.DISMISSED],
  RESOLVED: [],
  DISMISSED: [],
};

export const canMoveReport = (from: ReportStatus, to: ReportStatus): boolean => REPORT_TRANSITIONS[from].includes(to);

/** Statuses a report may currently have for it to be allowed to move to `to`. */
export const statusesThatCanMoveTo = (to: ReportStatus): ReportStatus[] =>
  (Object.keys(REPORT_TRANSITIONS) as ReportStatus[]).filter((from) => canMoveReport(from, to));
