'use client';
import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { dash } from '@/constants/fa-dashboard';
import { errorMessage } from '@/lib/errors';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Picks a file, does quick checks for fast feedback, and hands it to `onUpload`. The API repeats all checks. */
export function ImageUploadButton({
  onUpload, label = dash.common.upload, disabled, variant = 'outline',
}: { onUpload: (file: File) => Promise<unknown>; label?: string; disabled?: boolean; variant?: 'outline' | 'secondary' }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type)) return void toast.error('فقط تصاویر JPG، PNG یا WEBP مجاز است', { id: 'upload' });
    if (file.size > MAX_BYTES) return void toast.error('حجم تصویر باید کمتر از ۵ مگابایت باشد', { id: 'upload' });
    setBusy(true);
    const t = toast.loading(dash.common.uploading, { id: 'upload' });
    try {
      await onUpload(file);
      toast.success(dash.common.uploaded, { id: t });
    } catch (e) {
      toast.error(errorMessage(e), { id: t });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <>
      <input ref={input} type="file" accept={TYPES.join(',')} className="sr-only" tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
      <Button type="button" variant={variant} size="sm" disabled={busy || disabled} onClick={() => input.current?.click()}>
        <ImagePlus aria-hidden="true" />
        {busy ? dash.common.uploading : label}
      </Button>
    </>
  );
}

export function uploadForm(file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  return form;
}
