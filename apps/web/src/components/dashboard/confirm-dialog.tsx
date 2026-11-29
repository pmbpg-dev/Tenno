'use client';
import { useState } from 'react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { dash } from '@/constants/fa-dashboard';
import { cn } from '@/lib/utils';

/**
 * Confirmation for consequential actions. Optionally collects a note (required for rejections/suspensions, so the
 * reason is always recorded). The dialog stays open if the action fails.
 */
export function ConfirmDialog({
  trigger, title, text, confirmLabel, destructive = false, note = 'none', onConfirm,
}: {
  trigger: React.ReactNode; title: string; text?: string; confirmLabel: string; destructive?: boolean;
  note?: 'none' | 'optional' | 'required'; onConfirm: (note: string) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const missing = note === 'required' && value.trim().length < 3;

  async function run() {
    setBusy(true);
    try {
      await onConfirm(value.trim());
      setOpen(false);
      setValue('');
    } catch {
      /* the caller already showed an error toast; keep the dialog open so nothing is lost */
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {text && <AlertDialogDescription>{text}</AlertDialogDescription>}
        </AlertDialogHeader>
        {note !== 'none' && (
          <div className="space-y-2">
            <label htmlFor="confirm-note" className="text-sm font-medium">
              {note === 'required' ? dash.common.noteRequired : dash.common.noteOptional}
            </label>
            <Textarea id="confirm-note" value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} rows={3} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{dash.common.cancel}</AlertDialogCancel>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            className={cn(destructive && 'text-white')}
            disabled={busy || missing}
            onClick={() => void run()}
          >
            {busy ? dash.common.saving : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
