import type {
  DischargeDocument,
  GoogleFormDispatchResult,
} from '../src/types/clinical.ts';

export function isAllowedGoogleFormUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    if (u.hostname === 'docs.google.com') {
      return u.pathname.startsWith('/forms/');
    }
    if (u.hostname === 'forms.gle') {
      return u.pathname.length > 1;
    }
    return false;
  } catch {
    return false;
  }
}

export function formatDischargeSummaryPayload(params: {
  doc: DischargeDocument;
  patientEmail: string;
}): string {
  const { doc, patientEmail } = params;
  const medsLines =
    doc.medicationSchedule.length > 0
      ? doc.medicationSchedule
          .map(
            (m) =>
              `- ${m.name} ${m.dose} | ${m.frequency} (${m.duration}) — ${m.instructions}`
          )
          .join('\n')
      : '- No active medications listed';

  const warningLines = doc.warningSignsEn.map((w) => `- ${w}`).join('\n');

  return [
    `ShifaFlow Clinic — Approved Discharge Card`,
    `Patient: ${doc.patientName} (${doc.patientNameAr})`,
    `Patient Email: ${patientEmail || 'Not provided'}`,
    `Visit Date: ${doc.visitDate}`,
    `Approved By: ${doc.approvedByPhysician}`,
    ``,
    `--- Visit Summary (English) ---`,
    doc.summaryEn,
    ``,
    `--- ملخص الزيارة (بالعربي) ---`,
    doc.summaryAr,
    ``,
    `--- Approved Medications ---`,
    medsLines,
    ``,
    `--- Follow-Up ---`,
    `Date: ${doc.followUpDate}`,
    `EN: ${doc.followUpInstructionsEn}`,
    `AR: ${doc.followUpInstructionsAr}`,
    ``,
    `--- Urgent Warning Signs ---`,
    warningLines,
    ``,
    `Clinic Contact: ${doc.clinicContact}`,
  ].join('\n');
}

function toViewFormAndResponseUrls(parsed: URL): {
  viewFormUrl: string;
  formResponseUrl: string;
} {
  let basePath = parsed.pathname.replace(/\/+$/, '');
  if (basePath.endsWith('/formResponse')) {
    basePath = basePath.slice(0, -'/formResponse'.length) + '/viewform';
  } else if (basePath.endsWith('/prefill')) {
    basePath = basePath.slice(0, -'/prefill'.length) + '/viewform';
  } else if (basePath.endsWith('/edit')) {
    basePath = basePath.slice(0, -'/edit'.length) + '/viewform';
  } else if (!basePath.endsWith('/viewform')) {
    basePath = `${basePath}/viewform`;
  }

  const viewFormUrl = `${parsed.origin}${basePath}`;
  const formResponseUrl = viewFormUrl.replace(/\/viewform$/, '/formResponse');
  return { viewFormUrl, formResponseUrl };
}

export async function submitDischargeToGoogleForm(params: {
  prefilledUrl: string;
  patientEmail: string;
  dischargeDoc: DischargeDocument;
}): Promise<GoogleFormDispatchResult> {
  const rawUrl = params.prefilledUrl.trim();
  const patientEmail = params.patientEmail.trim();

  if (!rawUrl) {
    return {
      status: 'skipped',
      recipientEmail: patientEmail || undefined,
      message: 'No Google Form pre-filled link configured.',
    };
  }

  if (!isAllowedGoogleFormUrl(rawUrl)) {
    return {
      status: 'failed',
      recipientEmail: patientEmail || undefined,
      message: 'Please provide a valid HTTPS Google Forms link (docs.google.com/forms/... or forms.gle/...).',
    };
  }

  try {
    let parsed = new URL(rawUrl);

    // Resolve short forms.gle link safely to docs.google.com/forms
    if (parsed.hostname === 'forms.gle') {
      const resolveRes = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
      });
      const resolvedUrl = new URL(resolveRes.url);
      if (
        resolvedUrl.protocol !== 'https:' ||
        resolvedUrl.hostname !== 'docs.google.com' ||
        !resolvedUrl.pathname.startsWith('/forms/')
      ) {
        return {
          status: 'failed',
          recipientEmail: patientEmail || undefined,
          message: 'Resolved link is not a valid Google Forms page.',
        };
      }
      parsed = resolvedUrl;
    }

    const { viewFormUrl, formResponseUrl } = toViewFormAndResponseUrls(parsed);
    const dischargeSummaryText = formatDischargeSummaryPayload({
      doc: params.dischargeDoc,
      patientEmail,
    });

    // Collect entry.<id> key(s) from the pre-filled query parameters (preserving URL order)
    const urlEntryKeys: string[] = [];
    for (const key of parsed.searchParams.keys()) {
      if (/^entry\.\d+$/.test(key) && !urlEntryKeys.includes(key)) {
        urlEntryKeys.push(key);
      }
    }

    interface ParsedFormField {
      entryKey: string;
      title: string;
      required: boolean;
    }

    const htmlFields: ParsedFormField[] = [];
    let requiresEmailAddress = parsed.searchParams.has('emailAddress');
    let fbzx: string | null = null;

    try {
      const formPageRes = await fetch(viewFormUrl, {
        method: 'GET',
        redirect: 'follow',
      });
      if (formPageRes.ok) {
        const html = await formPageRes.text();
        if (html.includes('name="emailAddress"') || html.includes('"emailAddress"')) {
          requiresEmailAddress = true;
        }
        const fbzxMatch = html.match(/name="fbzx"\s+value="([^"]+)"/);
        if (fbzxMatch?.[1]) {
          fbzx = fbzxMatch[1];
        }

        // Parse FB_PUBLIC_LOAD_DATA_ to map entry.<id> -> question title + required flag
        const loadDataMatch = html.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
        if (loadDataMatch?.[1]) {
          try {
            const loadData = JSON.parse(loadDataMatch[1]);
            const questions = loadData?.[1]?.[1];
            if (Array.isArray(questions)) {
              for (const q of questions) {
                if (!Array.isArray(q)) continue;
                const title = typeof q[1] === 'string' ? q[1] : '';
                const inputs = q[4];
                if (Array.isArray(inputs)) {
                  for (const inp of inputs) {
                    if (Array.isArray(inp) && typeof inp[0] === 'number') {
                      htmlFields.push({
                        entryKey: `entry.${inp[0]}`,
                        title,
                        required: inp[2] === 1,
                      });
                    }
                  }
                }
              }
            }
          } catch {
            // Fall back to regex/URL matching below
          }
        }

        if (htmlFields.length === 0 && urlEntryKeys.length === 0) {
          const nameMatches = [...html.matchAll(/name="(entry\.\d+)"/g)].map((m) => m[1]);
          for (const key of nameMatches) {
            if (!urlEntryKeys.includes(key)) {
              urlEntryKeys.push(key);
            }
          }
        }
      }
    } catch {
      // Non-fatal; proceed with URL-extracted entry keys
    }

    // Determine field mappings cleanly from question titles (or fallback positional/entry IDs)
    const fieldValuesByEntry = new Map<string, string>();
    let emailEntryKey: string | undefined;
    let emailEntryRequired = false;

    const sections = params.dischargeDoc.structuredSections;
    const resolveSectionValueByTitle = (title: string): string | null => {
      const t = title.toLowerCase();
      if (/(p_email|e[-_ ]?mail|patient.*email|البريد)/i.test(t)) {
        return '__EMAIL__';
      }
      if (!sections) {
        if (/patient.*visit.*info/i.test(t)) {
          return `Patient: ${params.dischargeDoc.patientName}\nVisit Date: ${params.dischargeDoc.visitDate}\nPhysician: ${params.dischargeDoc.approvedByPhysician}`;
        }
        if (/diagnosis|clinical summary|discharge summary/i.test(t)) {
          return params.dischargeDoc.summaryEn || dischargeSummaryText;
        }
        if (/medication|prescription/i.test(t)) {
          return (
            params.dischargeDoc.medicationSchedule
              .map((m) => `${m.name}\t${m.dose}\t${m.frequency}\t${m.duration}`)
              .join('\n') || 'No relevant findings.'
          );
        }
        if (/allerg/i.test(t)) {
          return 'Allergy status is not yet documented. Please confirm with your doctor or pharmacist.';
        }
        if (/home\s*care/i.test(t)) {
          return 'No relevant findings.';
        }
        if (/warning/i.test(t)) {
          return params.dischargeDoc.warningSignsEn.map((w) => `- ${w}`).join('\n') || 'No relevant findings.';
        }
        if (/follow[- ]?up/i.test(t)) {
          return `${params.dischargeDoc.followUpDate} — ${params.dischargeDoc.followUpInstructionsEn}`;
        }
        if (/investigation|pending/i.test(t)) {
          return 'No relevant findings.';
        }
        if (/patient[- ]?specific/i.test(t)) {
          return 'No relevant findings.';
        }
        if (/education/i.test(t)) {
          return 'No relevant findings.';
        }
        if (/physician.*clinic.*contact|contact information/i.test(t)) {
          return `${params.dischargeDoc.approvedByPhysician}\n${params.dischargeDoc.clinicContact}`;
        }
        return null;
      }

      if (/patient.*visit.*info/i.test(t)) return sections.patientAndVisitInfo;
      if (/diagnosis|clinical summary/i.test(t)) return sections.diagnosisAndClinicalSummary;
      if (/medication|prescription/i.test(t)) return sections.medicationsAndPrescription;
      if (/allerg/i.test(t)) return sections.allergiesAndMedicationSafety;
      if (/home\s*care/i.test(t)) return sections.homeCareInstructions;
      if (/warning/i.test(t)) return sections.warningSignsFormatted;
      if (/follow[- ]?up/i.test(t)) return sections.followUpPlan;
      if (/investigation|pending/i.test(t)) return sections.investigationsAndPendingResults;
      if (/patient[- ]?specific/i.test(t)) return sections.patientSpecificInstructions;
      if (/education/i.test(t)) return sections.patientEducation;
      if (/physician.*clinic.*contact|contact information/i.test(t)) {
        return sections.physicianAndClinicContact;
      }
      if (/discharge summary/i.test(t)) return dischargeSummaryText;
      return null;
    };

    if (htmlFields.length > 0) {
      for (const f of htmlFields) {
        const mapped = resolveSectionValueByTitle(f.title);
        if (mapped === '__EMAIL__') {
          emailEntryKey = f.entryKey;
          emailEntryRequired = f.required;
          if (patientEmail) {
            fieldValuesByEntry.set(f.entryKey, patientEmail);
          }
        } else if (mapped !== null) {
          fieldValuesByEntry.set(f.entryKey, mapped.trim() || 'No relevant findings.');
        } else {
          // Fallback for any other single-question or unmapped required text field
          fieldValuesByEntry.set(
            f.entryKey,
            htmlFields.length <= 2 ? dischargeSummaryText : 'No relevant findings.'
          );
        }
      }
    } else if (urlEntryKeys.length > 0) {
      // Offline / URL-only fallback matching exact known form order
      if (urlEntryKeys.length >= 12 && sections) {
        const orderedValues = [
          sections.patientAndVisitInfo,
          patientEmail,
          sections.diagnosisAndClinicalSummary,
          sections.medicationsAndPrescription,
          sections.allergiesAndMedicationSafety,
          sections.homeCareInstructions,
          sections.warningSignsFormatted,
          sections.followUpPlan,
          sections.investigationsAndPendingResults,
          sections.patientSpecificInstructions,
          sections.patientEducation,
          sections.physicianAndClinicContact,
        ];
        emailEntryKey = urlEntryKeys[1];
        emailEntryRequired = true;
        urlEntryKeys.forEach((key, idx) => {
          if (idx === 1) {
            if (patientEmail) fieldValuesByEntry.set(key, patientEmail);
          } else {
            fieldValuesByEntry.set(key, (orderedValues[idx] || 'No relevant findings.').trim());
          }
        });
      } else {
        fieldValuesByEntry.set(urlEntryKeys[0], dischargeSummaryText);
        if (urlEntryKeys[1]) {
          emailEntryKey = urlEntryKeys[1];
          if (patientEmail) fieldValuesByEntry.set(urlEntryKeys[1], patientEmail);
        }
      }
    }

    if (fieldValuesByEntry.size === 0 && !emailEntryKey) {
      return {
        status: 'failed',
        recipientEmail: patientEmail || undefined,
        message:
          'Could not find the Google Form fields in that link. Please paste the "Get pre-filled link" URL from Google Forms.',
        prefilledSubmitUrl: rawUrl,
      };
    }

    // Build pre-filled browser fallback URL with all populated fields
    const prefilledUrlObj = new URL(viewFormUrl);
    prefilledUrlObj.searchParams.set('usp', 'pp_url');
    for (const [entryKey, val] of fieldValuesByEntry.entries()) {
      prefilledUrlObj.searchParams.set(entryKey, val);
    }
    if (patientEmail && requiresEmailAddress) {
      prefilledUrlObj.searchParams.set('emailAddress', patientEmail);
    }
    const prefilledSubmitUrl = prefilledUrlObj.toString();

    if (emailEntryKey && emailEntryRequired && !patientEmail) {
      return {
        status: 'skipped',
        message:
          'Enter the patient email address (p_email is required on the Google Form) and click Re-Approve to auto-send.',
        prefilledSubmitUrl,
      };
    }

    const buildSubmitPayload = (includeEmailAddressHeader: boolean) => {
      const payload = new URLSearchParams();
      for (const [entryKey, val] of fieldValuesByEntry.entries()) {
        payload.set(entryKey, val);
      }
      if (includeEmailAddressHeader && patientEmail) {
        payload.set('emailAddress', patientEmail);
      }
      if (fbzx) {
        payload.set('fbzx', fbzx);
      }
      payload.set('fvv', '1');
      payload.set('pageHistory', '0');
      return payload;
    };

    const initialIncludeEmailAddress = Boolean(
      patientEmail && (requiresEmailAddress || parsed.searchParams.has('emailAddress'))
    );

    let postRes = await fetch(formResponseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: buildSubmitPayload(initialIncludeEmailAddress).toString(),
      redirect: 'follow',
    });

    // If initial POST failed with 400 and patientEmail exists, retry once toggling emailAddress collection param
    if (postRes.status === 400 && patientEmail) {
      postRes = await fetch(formResponseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: buildSubmitPayload(!initialIncludeEmailAddress).toString(),
        redirect: 'follow',
      });
    }

    if (postRes.ok && !postRes.url.includes('accounts.google.com')) {
      return {
        status: 'sent',
        recipientEmail: patientEmail || undefined,
        submittedAt: new Date().toISOString(),
        message: patientEmail
          ? `Structured discharge note auto-submitted to Google Form for ${patientEmail}.`
          : 'Structured discharge note auto-submitted to Google Form.',
        prefilledSubmitUrl,
      };
    }

    if (postRes.url.includes('accounts.google.com') || postRes.status === 401 || postRes.status === 403) {
      return {
        status: 'failed',
        recipientEmail: patientEmail || undefined,
        message:
          'Google Form requires Google sign-in or domain permission for auto-submit. Use the pre-filled link button or turn off "Limit to 1 response / Restrict to organization" in Form Settings.',
        prefilledSubmitUrl,
      };
    }

    return {
      status: 'failed',
      recipientEmail: patientEmail || undefined,
      message: `Google Form submission returned status ${postRes.status}. You can open the pre-filled form link directly.`,
      prefilledSubmitUrl,
    };
  } catch (err) {
    return {
      status: 'failed',
      recipientEmail: patientEmail || undefined,
      message:
        err instanceof Error
          ? `Auto-submit failed: ${err.message}`
          : 'Unable to reach Google Form.',
      prefilledSubmitUrl: rawUrl,
    };
  }
}
