import { describe, expect, it } from "vitest";
import { IncomePeriod, IncomeSource } from "@/generated/prisma/enums";
import { annualise, assessIncome, paiseToRupees, rupeesToPaise, type IncomeEntryInput } from "@/lib/income";

const R = (rupees: number) => rupees * 100;
let n = 0;
const entry = (o: Partial<IncomeEntryInput>): IncomeEntryInput => ({
  id: `e${++n}`,
  source: IncomeSource.SALARY,
  description: "Employer A",
  period: IncomePeriod.ANNUAL,
  amount: R(100000),
  financialYear: "2025-26",
  ...o,
});

describe("income calculation (deterministic, integer paise)", () => {
  it("converts rupees to paise without floating point drift", () => {
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(rupeesToPaise(240000)).toBe(24_000_000);
    expect(paiseToRupees(24_000_000)).toBe(240000);
    expect(() => rupeesToPaise(-1)).toThrow();
  });

  it("annualises monthly amounts", () => {
    expect(annualise(R(23000), IncomePeriod.MONTHLY)).toBe(R(276000));
    expect(annualise(R(23000), IncomePeriod.ANNUAL)).toBe(R(23000));
  });

  it("reproduces the brief's example: ₹2,40,000 declared vs ₹2,76,000 documented", () => {
    const a = assessIncome(R(240000), "2025-26", [entry({ period: IncomePeriod.MONTHLY, amount: R(23000) })]);
    expect(a.supportedAnnual).toBe(R(276000));
    expect(a.difference).toBe(R(36000));
    expect(a.differenceBasisPoints).toBe(1500); // 15%
    expect(a.status).toBe("DISCREPANCY");
    expect(a.needsManualReview).toBe(true);
  });

  it("does not double count the same income evidenced twice", () => {
    const a = assessIncome(R(264000), "2025-26", [
      entry({ period: IncomePeriod.MONTHLY, amount: R(22000), description: "Salary certificate" }),
      entry({ amount: R(264000), description: "Form 16" }),
    ]);
    expect(a.supportedAnnual).toBe(R(264000));
    expect(a.lines[1]).toMatchObject({ counted: false, flags: ["POSSIBLE_DUPLICATE"] });
    expect(a.status).toBe("MATCH");
    expect(a.needsManualReview).toBe(true); // the duplicate is flagged for a human
  });

  it("excludes evidence from another financial year", () => {
    const a = assessIncome(R(84000), "2025-26", [entry({ amount: R(84000), financialYear: "2024-25" })]);
    expect(a.supportedAnnual).toBe(0);
    expect(a.status).toBe("NO_EVIDENCE");
    expect(a.lines[0]!.flags).toContain("PERIOD_MISMATCH");
  });

  it("flags conflicting amounts for the same income stream and keeps the higher", () => {
    const a = assessIncome(R(100000), "2025-26", [
      entry({ source: IncomeSource.BUSINESS, description: "Shop", amount: R(100000) }),
      entry({ source: IncomeSource.BUSINESS, description: "shop", amount: R(120000) }),
    ]);
    expect(a.supportedAnnual).toBe(R(120000));
    expect(a.lines.every((l) => l.flags.includes("CONFLICTING_AMOUNTS"))).toBe(true);
  });

  it("sums genuinely different sources", () => {
    const a = assessIncome(R(150000), "2025-26", [
      entry({ source: IncomeSource.AGRICULTURE, description: "Farm", amount: R(90000) }),
      entry({ source: IncomeSource.SALARY, description: "Nursery work", period: IncomePeriod.MONTHLY, amount: R(5000) }),
    ]);
    expect(a.supportedAnnual).toBe(R(150000));
    expect(a.status).toBe("MATCH");
  });

  it("applies the tolerance of max(₹5,000, 5%)", () => {
    expect(assessIncome(R(180000), "2025-26", [entry({ amount: R(183000) })]).status).toBe("WITHIN_TOLERANCE");
    expect(assessIncome(R(180000), "2025-26", [entry({ amount: R(190000) })]).status).toBe("DISCREPANCY");
    expect(assessIncome(R(40000), "2025-26", [entry({ amount: R(44500) })]).status).toBe("WITHIN_TOLERANCE");
  });

  it("handles zero declared income without dividing by zero", () => {
    const a = assessIncome(0, "2025-26", [entry({ amount: R(1000) })]);
    expect(a.differenceBasisPoints).toBeNull();
  });
});
