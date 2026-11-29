'use client';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dash } from '@/constants/fa-dashboard';
import { FormField } from '@/features/auth/form-field';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { reportCreateSchema } from '@/schemas/admin';
import { useAuth } from '@/store/auth';

const t = dash.report;

export function ReportDialog({ targetType, targetId }: { targetType: 'SHOP' | 'PRODUCT'; targetId: string }) {
  const status = useAuth((s) => s.status);
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm({
    resolver: zodResolver(reportCreateSchema), defaultValues: { reason: 'FAKE_INFORMATION' as const, details: '' },
  });

  const send = useMutation({
    mutationFn: (v: { reason: string; details: string }) => api('/reports', { method: 'POST', body: { targetType, targetId, reason: v.reason, ...(v.details ? { details: v.details } : {}) } }),
    onSuccess: () => { toast.success(t.thanks, { id: 'report' }); setOpen(false); reset(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'report' }),
  });

  function start() {
    if (status !== 'authenticated') {
      toast(t.loginNeeded, { id: 'login-needed' });
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={start} className="text-muted-foreground"><Flag aria-hidden="true" />{t.button}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t.title}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit((v) => send.mutate(v))} noValidate className="space-y-4">
            <FormField id="report-reason" label={t.reason}>
              <Select value={watch('reason')} onValueChange={(v) => setValue('reason', v as never)}>
                <SelectTrigger id="report-reason"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(dash.admin.reports.reasons).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </FormField>
            <FormField id="report-details" label={t.details} hint={t.detailsHint} error={errors.details?.message}>
              <Textarea id="report-details" rows={4} maxLength={1000} aria-invalid={!!errors.details} {...register('details')} />
            </FormField>
            <DialogFooter><Button type="submit" disabled={send.isPending}>{send.isPending ? dash.common.saving : t.submit}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
