"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { CreateUserSchema } from "@/lib/validation/schemas";
import { createUser, setUserActive } from "@/services/users";
import { authedAction } from "../action-utils";

export async function createUserAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return authedAction(CreateUserSchema, raw, async (actor, input) => {
    const user = await createUser(actor, input);
    revalidatePath("/[locale]/settings", "page");
    return user;
  });
}

export async function setUserActiveAction(raw: unknown): Promise<ActionResult> {
  return authedAction(z.object({ userId: z.string().min(1).max(40), isActive: z.boolean() }), raw, async (actor, input) => {
    await setUserActive(actor, input.userId, input.isActive);
    revalidatePath("/[locale]/settings", "page");
    return undefined;
  });
}
