// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import mr from "@/messages/mr.json";
import { PriorityBadge, StatusBadge } from "@/components/common/badges";
import { formatINR } from "@/lib/format";

type Tree = { [k: string]: string | Tree };
function flatten(o: Tree, prefix = ""): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    if (typeof v === "string") acc[prefix + k] = v;
    else Object.assign(acc, flatten(v, `${prefix}${k}.`));
    return acc;
  }, {});
}
/** Top-level ICU argument names, e.g. {count} or {days, plural, …}. */
function args(msg: string): string[] {
  const out = new Set<string>();
  let depth = 0;
  for (let i = 0; i < msg.length; i++) {
    if (msg[i] === "{") {
      if (depth === 0) {
        const m = /^\{\s*([a-zA-Z_][\w]*)/.exec(msg.slice(i));
        if (m) out.add(m[1]!);
      }
      depth++;
    } else if (msg[i] === "}") depth--;
  }
  return [...out].sort();
}

describe("translations", () => {
  const E = flatten(en as Tree);
  it.each([
    ["hi", flatten(hi as Tree)],
    ["mr", flatten(mr as Tree)],
  ])("%s has exactly the same keys and placeholders as English", (_name, other) => {
    expect(Object.keys(other).sort()).toEqual(Object.keys(E).sort());
    for (const key of Object.keys(E)) expect(args(other[key]!), key).toEqual(args(E[key]!));
  });

  it("uses the mandated Hindi labels", () => {
    const H = flatten(hi as Tree);
    expect(H["nav.dashboard"]).toBe("डैशबोर्ड");
    expect(H["nav.applications"]).toBe("सभी आवेदन");
    expect(H["command.APPROVE"]).toBe("स्वीकृत करें");
    expect(H["command.REJECT"]).toBe("अस्वीकार करें");
    expect(H["command.RETURN"]).toBe("वापस भेजें");
    expect(H["app.aiDisclaimer"]).toBe("AI द्वारा दिए गए सुझाव केवल सहायता के लिए हैं। अंतिम निर्णय अधिकृत अधिकारी द्वारा लिया जाएगा।");
    expect(H["ai.task.DOCUMENT_ANALYSIS"]).toBe("दस्तावेज़ विश्लेषण");
  });
});

describe("formatting", () => {
  it("formats rupees with Indian grouping in every locale", () => {
    for (const l of ["en", "hi", "mr"]) expect(formatINR(l, 24_000_000)).toContain("2,40,000");
  });
});

describe("status badges", () => {
  it("never rely on colour alone: icon plus localized text", () => {
    const { container } = render(
      <NextIntlClientProvider locale="hi" messages={hi}>
        <StatusBadge status="RETURNED" />
        <PriorityBadge level="OVERDUE" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("सुधार हेतु वापस")).toBeTruthy();
    expect(screen.getByText("समय सीमा पार")).toBeTruthy();
    expect(container.querySelectorAll("svg[aria-hidden]")).toHaveLength(2);
  });
});
