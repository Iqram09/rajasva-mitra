import type { ApplicationStatus } from "@/generated/prisma/enums";

/**
 * Message key naming where an application currently is in the workflow, using the same
 * wording as the stepper ("Document verification", "Final decision", …).
 */
export function stageLabelKey(status: ApplicationStatus): string {
  switch (status) {
    case "RECEIVED":
      return "stepper.received";
    case "DOCUMENT_VERIFICATION":
      return "stepper.verification";
    case "SECONDARY_REVIEW":
      return "stepper.review";
    case "FINAL_REVIEW":
      return "stepper.decision";
    case "RETURNED":
      return "stepper.returned";
    default:
      return "priority.CLOSED";
  }
}
