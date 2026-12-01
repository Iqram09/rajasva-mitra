# Research: Maharashtra Income Certificate (उत्पन्नाचा दाखला / आय प्रमाणपत्र)

This document records what was verified from official sources before the workflow
was implemented, what had to be assumed, and where the demonstration deliberately
differs from the real government process.

Research date: 1 December 2026.

## Sources consulted

| #   | Source                                                                                                                                                                                                                                                 | What it provided                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Aaple Sarkar — _Fees, Procedure and Document Checklist for Income Certificate in Maharashtra_ (Revenue Department, PDF, created 24 Nov 2022) — <https://aaplesarkar.mahaonline.gov.in/pdf/Fees%2C%20Procedure%2C%20Checklist_Income%20Certificate.pdf> | Fee, timeline, designated and appellate officers, document checklist, applicant and **department** workflow                        |
| S2  | Aaple Sarkar — Income Certificate service page (Revenue Department, ServiceId 1251) — <https://aaplesarkar.mahaonline.gov.in/en/Login/Certificate_Documents?ServiceId=1251>                                                                            | Time limit (15 days), designated officer, first and second appellate officers (English and Marathi labels)                         |
| S3  | Aaple Sarkar portal home page — <https://aaplesarkar.mahaonline.gov.in/>                                                                                                                                                                               | Service listed under Revenue Department; Right to Services appeal route; notice that some services are moving to the MAITRI portal |

The PDF (S1) was downloaded and its text extracted locally; the facts below are quoted
or closely paraphrased from it.

## Verified facts

### Service parameters (S1, S2)

| Item                       | Official value                                               |
| -------------------------- | ------------------------------------------------------------ |
| Fee                        | **₹20**                                                      |
| Notified delivery timeline | **15 days**                                                  |
| Designated officer         | **Nayab Tahsildar** (ना. तहसिलदार)                           |
| First appellate authority  | Tahsildar (तहसिलदार)                                         |
| Second appellate authority | Sub-Divisional Officer (उपविभागीय अधिकारी)                   |
| Further appeal             | RTS Commission (third appeal), per the portal home page (S3) |

### Document checklist (S1)

- **Proof of identity — any one:** PAN card, passport, RSBY card, Aadhaar card, voter ID card, driving licence, MNREGA job card, photo of applicant, identity card issued by a government or semi-government organisation.
- **Proof of address — any one:** passport, water bill, ration card, Aadhaar card, voter ID card, telephone bill, driving licence, electricity bill, property tax receipt, extracts of 7/12 and 8A, rent receipt.
- **Other (any one):** for medical facilities, a health/medical officer's certificate.
- **Age proof (in case of a minor) — any one:** SFC certificate, birth certificate, bonafide certificate, school leaving certificate, extract from primary school entry.
- **Other documents (all mandatory):** any other document apart from the above; **self-declaration**.

The applicant also selects the **income year** and provides family, farm-income and
other-income details in the form (S1, applicant workflow step 8).

### Department workflow (S1, verbatim structure)

1. Application received by the **Tehsil Clerk**, who verifies the application form, attachments and payment online.
2. For any correction, the Tehsil Clerk raises a **rectification request** with remarks; the applicant resubmits. If no correction is needed, the application goes to the **Awwal Karkun (AK)**.
3. The Awwal Karkun verifies the form, attachments and payment.
4. For any correction, the Awwal Karkun raises a rectification request; the applicant resubmits. Otherwise it goes to the **Nayab Tahsildar**.
5. The Nayab Tahsildar verifies the form, attachments and payment.
6. For any correction, the Nayab Tahsildar raises a rectification request; otherwise a **digitally signed certificate** is issued for download from the portal.

This confirms the three-stage chain proposed in the brief (Clerk → Awwal Karkun →
Nayab Tahsildar) and the 15-day timeline.

## How the prototype maps to the verified process

| Official process                          | Rajasva Mitra                                                                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Application received by Tehsil Clerk      | `RECEIVED` state; registered by a clerk; reference number, 15-day deadline and clerk assignment created automatically                    |
| Clerk verifies form, attachments, payment | `DOCUMENT_VERIFICATION` with a 7-item checklist (identity, address, income evidence, self-declaration, legibility, consistency, ₹20 fee) |
| Awwal Karkun verification                 | `SECONDARY_REVIEW` with a 4-item checklist focused on income evidence and the clerk's findings                                           |
| Nayab Tahsildar verification and issue    | `FINAL_REVIEW`, then `APPROVED` (explicit human confirmation)                                                                            |
| Rectification request at each stage       | `RETURN` from any of the three stages (mandatory reason) → `RETURNED`                                                                    |
| Applicant resubmits                       | `RESUBMIT` recorded by the clerk with what was corrected → back to `DOCUMENT_VERIFICATION`                                               |
| Digitally signed certificate              | **Not implemented.** A watermarked "DEMO — NOT A VALID GOVERNMENT DOCUMENT" sample can be downloaded                                     |

## Assumptions (not stated in the sources)

| #   | Assumption                                                                                                                                | Why                                                                                                                                                                                                                    | Where in code                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| A1  | The 15 days are **calendar days**, ending 23:59:59 IST on day 15.                                                                         | Sources state "15 days" without qualification.                                                                                                                                                                         | `src/lib/workflow/deadline.ts`                   |
| A2  | While an application is **returned** to the applicant, it is not counted as overdue; on resubmission the **15-day clock restarts**.       | Correction time is the applicant's; RTS clock handling for returns is not described in the sources.                                                                                                                    | `src/services/workflow.ts` (RESUBMIT)            |
| A3  | The Nayab Tahsildar may **reject** with a mandatory, recorded reason.                                                                     | S1 describes only rectification or issue; rejection of RTS services must be appealable (S2 lists appellate officers), which implies rejections exist. The demo rejection text points to the first appellate authority. | `src/lib/workflow/machine.ts`                    |
| A4  | Rectification requests are routed back to the **clerk who verified the application**, who records the applicant's corrected resubmission. | In the real system the applicant resubmits on the portal; this prototype has no citizen portal.                                                                                                                        | `verifyingClerk()` in `src/services/workflow.ts` |
| A5  | Income certificates certify a **financial year** (e.g. 2025-26); evidence for another year is not counted.                                | S1 mentions "Income Year"; exact rules for multiple years are not given.                                                                                                                                               | `src/lib/income.ts`                              |
| A6  | A difference within **max(₹5,000, 5%)** between declared and documented income is treated as "within tolerance".                          | No official tolerance exists; this is a UI aid only and never decides anything.                                                                                                                                        | `TOLERANCE` in `src/lib/income.ts`               |
| A7  | Fee payment is shown as already captured at intake (₹20, demo receipt number).                                                            | Payment is handled by the portal.                                                                                                                                                                                      | seed data                                        |
| A8  | Talathi / field-inquiry reports, household income aggregation rules and certificate validity periods are **out of scope**.                | Not present in the official checklist S1; practices vary.                                                                                                                                                              | —                                                |

## Differences between the real process and this demonstration

- **No integration** with Aaple Sarkar, MAITRI, Aadhaar, DigiLocker, payment gateways or any government system. Applications are registered manually by a clerk or come from the seed data.
- **No citizen-facing portal**; resubmissions are recorded by the clerk.
- **No digital signature** and no legally valid certificate. The demo certificate is watermarked on every line.
- **All people, addresses, phone numbers, employers and documents are fictional.** Identity documents use "DEMO-ID" numbers; no real Aadhaar/PAN formats are reproduced.
- **AI assistance** is an addition proposed by this project, not part of the official procedure. It never takes decisions (see README → _Human decision-making safeguards_).
- Localities are restricted to seven Mumbai Suburban areas for the demo; tehsil/taluka jurisdiction is not modelled.

## Open questions for a real pilot

1. How does the RTS clock treat time spent waiting for applicant corrections (A2)?
2. Does the Nayab Tahsildar reject directly, or always return first (A3)?
3. Is a Talathi report or field inquiry required in Mumbai Suburban for salaried applicants (A8)?
4. Which income period rules apply for scholarships vs. EWS vs. medical schemes?
5. Which officer-level data may be shared with an external AI provider under the state's data-protection policy?
