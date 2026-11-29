"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Pager } from "@/components/common/pager";
import { EmptyState, ErrorState } from "@/components/common/states";
import {
  PageHeader,
  StatusBadge,
  reportTone,
} from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { dash } from "@/constants/fa-dashboard";
import { fa } from "@/constants/fa";
import { FormField } from "@/features/auth/form-field";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { reportReviewSchema } from "@/schemas/admin";
import type { Paginated } from "@/types/api";
import type { AdminReport } from "@/types/dashboard";

const t = dash.admin.reports;

function ReviewDialog({
  report,
  onClose,
}: {
  report: AdminReport | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(reportReviewSchema),
    defaultValues: { status: "IN_REVIEW" as const, resolution: "" },
  });
  useEffect(() => {
    if (report)
      reset({
        status: report.status === "OPEN" ? "IN_REVIEW" : "RESOLVED",
        resolution: report.resolution ?? "",
      });
  }, [report, reset]);

  const save = useMutation({
    mutationFn: (v: { status: string; resolution: string }) =>
      api(`/admin/reports/${report?.id}`, {
        method: "PATCH",
        body: {
          status: v.status,
          ...(v.resolution ? { resolution: v.resolution } : {}),
        },
      }),
    onSuccess: async () => {
      toast.success(t.done, { id: "report" });
      await qc.invalidateQueries({ queryKey: ["admin", "reports"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e), { id: "report" }),
  });
  // only forward moves exist on the API: an in-review report can be decided but not "re-reviewed"
  const options = (["IN_REVIEW", "RESOLVED", "DISMISSED"] as const).filter(
    (s) => !(report?.status === "IN_REVIEW" && s === "IN_REVIEW"),
  );

  return (
    <Dialog open={!!report} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.review}</DialogTitle>
          <DialogDescription>
            {report?.target?.label ?? t.deleted}
          </DialogDescription>
        </DialogHeader>
        {report && (
          <dl className="space-y-2 rounded-input border p-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t.reason}</dt>
              <dd>{t.reasons[report.reason]}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t.reporter}</dt>
              <dd>{report.reporter.name}</dd>
            </div>
            {report.details && (
              <div>
                <dt className="text-muted-foreground">{t.details}</dt>
                <dd className="mt-1 whitespace-pre-line">{report.details}</dd>
              </div>
            )}
          </dl>
        )}
        <form
          onSubmit={handleSubmit((v) => save.mutate(v))}
          noValidate
          className="space-y-4"
        >
          <Select
            value={watch("status")}
            onValueChange={(v) => setValue("status", v as never)}
          >
            <SelectTrigger aria-label={dash.common.status}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((s) => (
                <SelectItem key={s} value={s}>
                  {t.statuses[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormField
            id="resolution"
            label={t.resolution}
            error={errors.resolution?.message}
          >
            <Textarea id="resolution" rows={3} {...register("resolution")} />
          </FormField>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? dash.common.saving : dash.common.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminReportsPage() {
  const [status, setStatus] = useState("OPEN");
  const [targetType, setTargetType] = useState("all");
  const [page, setPage] = useState(1);
  const [reviewing, setReviewing] = useState<AdminReport | null>(null);

  const q = useQuery({
    queryKey: ["admin", "reports", { status, targetType, page }],
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<Paginated<AdminReport>>("/admin/reports", {
        query: {
          page,
          limit: 20,
          status: status === "all" ? undefined : status,
          targetType: targetType === "all" ? undefined : targetType,
        },
      }),
  });

  return (
    <>
      <PageHeader title={t.title} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-48" aria-label={dash.common.status}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{dash.common.all}</SelectItem>
            {Object.entries(t.statuses).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={targetType}
          onValueChange={(v) => {
            setTargetType(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-48" aria-label={t.target}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{dash.common.all}</SelectItem>
            {Object.entries(t.targets).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {q.isPending ? (
        <Skeleton className="h-80" />
      ) : q.isError ? (
        <ErrorState
          title={fa.common.errorTitle}
          text={fa.common.errorText}
          onRetry={() => void q.refetch()}
          retryLabel={fa.common.retry}
        />
      ) : q.data.data.length === 0 ? (
        <EmptyState title={dash.common.empty} />
      ) : (
        <>
          <Table className="md:min-w-[48rem]">
            <THead>
              <TR>
                <TH>{t.target}</TH>
                <TH>{t.reason}</TH>
                <TH>{t.reporter}</TH>
                <TH>{dash.common.date}</TH>
                <TH>{dash.common.status}</TH>
                <TH>{dash.common.actions}</TH>
              </TR>
            </THead>
            <TBody>
              {q.data.data.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <div className="text-xs text-muted-foreground">
                      {t.targets[r.targetType]}
                    </div>
                    {r.target ? (
                      <Link
                        href={
                          r.target.productSlug
                            ? `/shops/${r.target.shopSlug}/products/${r.target.productSlug}`
                            : `/shops/${r.target.shopSlug}`
                        }
                        target="_blank"
                        className="font-medium hover:underline"
                      >
                        {r.target.label}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{t.deleted}</span>
                    )}
                  </TD>
                  <TD>
                    {t.reasons[r.reason]}
                    {r.details && (
                      <div className="line-clamp-1 max-w-xs text-xs text-muted-foreground">
                        {r.details}
                      </div>
                    )}
                  </TD>
                  <TD>{r.reporter.name}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(r.createdAt)}
                  </TD>
                  <TD>
                    <StatusBadge tone={reportTone(r.status)}>
                      {t.statuses[r.status]}
                    </StatusBadge>
                  </TD>
                  <TD>
                    {r.status === "OPEN" || r.status === "IN_REVIEW" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setReviewing(r)}
                      >
                        {t.review}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t.decidedNote}
                      </span>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <Pager
            page={q.data.page}
            totalPages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
      <ReviewDialog report={reviewing} onClose={() => setReviewing(null)} />
    </>
  );
}
