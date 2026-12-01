"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { reassignAction } from "@/features/applications/actions";
import { useServerAction } from "@/hooks/use-server-action";
import type { Role } from "@/generated/prisma/enums";

export function ReassignButton({
  applicationId,
  version,
  role,
  officers,
  currentId,
}: {
  applicationId: string;
  version: number;
  role: Role;
  officers: { id: string; name: string }[];
  currentId: string | null;
}) {
  const t = useTranslations();
  const { pending, run } = useServerAction();
  const [open, setOpen] = useState(false);
  const [officerId, setOfficerId] = useState(currentId ?? officers[0]?.id ?? "");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserCog aria-hidden /> {t("detail.reassign")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>{t("detail.reassignTitle")}</DialogTitle>
          <DialogDescription>{t("detail.reassignHelp", { role: t(`roles.${role}`) })}</DialogDescription>
        </DialogHeader>
        <select
          aria-label={t("detail.assigned")}
          value={officerId}
          onChange={(e) => setOfficerId(e.target.value)}
          className="border-input h-10 w-full rounded-md border bg-white px-2.5 text-sm"
        >
          {officers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={pending || !officerId}
            onClick={() =>
              run(() => reassignAction({ applicationId, officerId, expectedVersion: version }), {
                success: t("actions.success"),
                onSuccess: () => setOpen(false),
              })
            }
          >
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
