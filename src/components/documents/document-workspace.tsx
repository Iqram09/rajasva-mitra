"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Eye, FileText, ImageIcon, Loader2, Upload, ExternalLink, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentStatusBadge } from "@/components/common/badges";
import { setDocumentStatusAction, uploadDocumentAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/format";
import { MAX_UPLOAD_BYTES } from "@/lib/validation/files";
import type { DocumentCategory, DocumentStatus } from "@/generated/prisma/enums";

export interface DocView {
  id: string;
  category: DocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  version: number;
  isCurrent: boolean;
  replacesId: string | null;
  verificationStatus: DocumentStatus;
  officerRemarks: string | null;
  uploadedAt: Date;
  uploadedBy: { name: string };
  verifiedBy: { name: string } | null;
}

const CATEGORIES: DocumentCategory[] = ["IDENTITY_PROOF", "ADDRESS_PROOF", "INCOME_PROOF", "SELF_DECLARATION", "AGE_PROOF", "OTHER"];
const STATUSES: DocumentStatus[] = ["VERIFIED", "NEEDS_CLARIFICATION", "INVALID", "PENDING"];
const selectCls = "h-10 w-full rounded-md border border-input bg-white px-2.5 text-sm";

function fileUrl(id: string, download = false) {
  return `/api/documents/${id}${download ? "?download=1" : ""}`;
}

function UploadForm({ applicationId, replace, onDone }: { applicationId: string; replace?: DocView; onDone?: () => void }) {
  const t = useTranslations();
  const { pending, run } = useServerAction();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      ref={formRef}
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const file = fd.get("file");
        if (!(file instanceof File) || file.size === 0) return setError(t("validation.fileRequired"));
        if (file.size > MAX_UPLOAD_BYTES) return setError(t("errors.FILE_TOO_LARGE"));
        setError(null);
        fd.set("applicationId", applicationId);
        if (replace) fd.set("replacesId", replace.id);
        run(() => uploadDocumentAction(fd), {
          success: t("documents.uploadedOk"),
          onSuccess: () => {
            formRef.current?.reset();
            onDone?.();
          },
        });
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={`cat-${replace?.id ?? "new"}`}>{t("documents.category")}</Label>
        <select id={`cat-${replace?.id ?? "new"}`} name="category" defaultValue={replace?.category ?? "INCOME_PROOF"} className={selectCls}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`docCategory.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`title-${replace?.id ?? "new"}`}>{t("documents.docTitle")}</Label>
        <Input
          id={`title-${replace?.id ?? "new"}`}
          name="title"
          required
          maxLength={120}
          defaultValue={replace?.title ?? ""}
          className="h-10"
        />
      </div>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor={`file-${replace?.id ?? "new"}`}>{t("documents.file")}</Label>
        <Input
          id={`file-${replace?.id ?? "new"}`}
          name="file"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          className="h-11 py-2"
          data-testid="upload-file"
        />
        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" disabled={pending} data-testid="upload-submit">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
          {pending ? t("documents.uploading") : replace ? t("documents.replace") : t("documents.upload")}
        </Button>
      </div>
    </form>
  );
}

function StatusForm({ doc }: { doc: DocView }) {
  const t = useTranslations();
  const { pending, run } = useServerAction();
  const [status, setStatus] = useState<DocumentStatus>(doc.verificationStatus);
  const [remarks, setRemarks] = useState(doc.officerRemarks ?? "");
  const needsRemarks = status !== "VERIFIED" && status !== "PENDING" && !remarks.trim();
  return (
    <div className="bg-muted/50 mt-2 grid gap-2 rounded-md p-2 sm:grid-cols-[180px_1fr_auto] sm:items-start">
      <select
        aria-label={t("documents.status")}
        value={status}
        onChange={(e) => setStatus(e.target.value as DocumentStatus)}
        className={selectCls}
        data-testid={`docstatus-${doc.id}`}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`docStatus.${s}`)}
          </option>
        ))}
      </select>
      <Textarea
        rows={1}
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
        placeholder={t("documents.remarks")}
        aria-label={t("documents.remarks")}
        className="min-h-10 text-sm"
      />
      <Button
        size="lg"
        variant="outline"
        disabled={pending || needsRemarks || (status === doc.verificationStatus && remarks === (doc.officerRemarks ?? ""))}
        onClick={() => run(() => setDocumentStatusAction({ documentId: doc.id, status, remarks: remarks.trim() || undefined }))}
      >
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {t("documents.setStatus")}
      </Button>
      {needsRemarks && <p className="text-muted-foreground text-xs sm:col-span-3">{t("documents.remarksRequired")}</p>}
    </div>
  );
}

export function DocumentWorkspace({
  applicationId,
  documents,
  canWork,
  canUpload,
}: {
  applicationId: string;
  documents: DocView[];
  canWork: boolean;
  canUpload: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [preview, setPreview] = useState<DocView | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const current = documents.filter((d) => d.isCurrent);
  const previous = documents.filter((d) => !d.isCurrent);

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-xs">{t("documents.watermark")}</p>
      {current.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("documents.empty")}</p>
      ) : (
        <ul className="divide-y rounded-md border" data-testid="documents">
          {current.map((d) => {
            const Icon = d.mimeType === "application/pdf" ? FileText : ImageIcon;
            return (
              <li key={d.id} className="p-3" data-testid="document-item">
                <div className="flex flex-wrap items-start gap-3">
                  <Icon className="text-navy mt-0.5 size-5 shrink-0" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{d.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {t(`docCategory.${d.category}`)} · {t("documents.version", { version: d.version })} · {(d.fileSize / 1024).toFixed(0)}{" "}
                      KB
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {t("documents.uploaded", { date: formatDateTime(locale, d.uploadedAt), name: d.uploadedBy.name })}
                    </p>
                    {d.officerRemarks && (
                      <p className="mt-1 text-sm">
                        {t("documents.remarks")}: {d.officerRemarks}
                      </p>
                    )}
                  </div>
                  <DocumentStatusBadge status={d.verificationStatus} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="lg" variant="outline" onClick={() => setPreview(d)} data-testid="preview-doc">
                    <Eye aria-hidden /> {t("common.preview")}
                  </Button>
                  <Button size="lg" variant="ghost" asChild>
                    <a href={fileUrl(d.id, true)}>
                      <Download aria-hidden /> {t("common.download")}
                    </a>
                  </Button>
                  {canUpload && (
                    <Button size="lg" variant="ghost" onClick={() => setReplacing(replacing === d.id ? null : d.id)}>
                      <Upload aria-hidden /> {t("documents.replace")}
                    </Button>
                  )}
                </div>
                {canWork && <StatusForm doc={d} />}
                {replacing === d.id && (
                  <div className="mt-3 rounded-md border p-3">
                    <UploadForm applicationId={applicationId} replace={d} onDone={() => setReplacing(null)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {previous.length > 0 && (
        <details className="rounded-md border px-3 py-2">
          <summary className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
            <History className="size-4" aria-hidden /> {t("documents.previousVersions")} ({previous.length})
          </summary>
          <ul className="mt-2 space-y-1 text-sm">
            {previous.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {d.title} · {t("documents.version", { version: d.version })} ·{" "}
                  <span className="text-muted-foreground">{t("documents.replaced")}</span>
                </span>
                <a className="text-brand hover:underline" href={fileUrl(d.id)} target="_blank" rel="noopener noreferrer">
                  {t("common.view")}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}

      {canUpload && (
        <details className="rounded-md border px-3 py-2">
          <summary className="text-navy flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
            <Upload className="size-4" aria-hidden /> {t("documents.upload")}
          </summary>
          <div className="mt-3">
            <UploadForm applicationId={applicationId} />
          </div>
        </details>
      )}

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="flex h-[92dvh] w-[96vw] max-w-5xl flex-col gap-3 sm:max-w-5xl" closeLabel={t("common.close")}>
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">{t("documents.previewTitle", { title: preview.title })}</DialogTitle>
                <DialogDescription className="flex flex-wrap gap-3">
                  <a
                    className="text-brand inline-flex items-center gap-1 hover:underline"
                    href={fileUrl(preview.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" aria-hidden /> {t("documents.openNewTab")}
                  </a>
                  <a className="text-brand inline-flex items-center gap-1 hover:underline" href={fileUrl(preview.id, true)}>
                    <Download className="size-3.5" aria-hidden /> {t("common.download")}
                  </a>
                </DialogDescription>
              </DialogHeader>
              <div className="bg-muted min-h-0 flex-1 overflow-auto rounded-md border">
                {preview.mimeType === "application/pdf" ? (
                  <iframe src={fileUrl(preview.id)} title={preview.title} className="h-full w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- private, authorised document stream
                  <img src={fileUrl(preview.id)} alt={preview.title} className="mx-auto max-w-full" />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
