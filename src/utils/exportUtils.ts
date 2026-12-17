import { jsPDF } from 'jspdf';
import type {
  ClinicalNote,
  DischargeDocument,
  ExaminationFinding,
  Investigation,
  MedicationOrder,
  Patient,
} from '../types/clinical';

export function downloadDischargePdf(docData: DischargeDocument): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;
  const left = 44;
  const maxWidth = 505;

  const ensureSpace = (needed = 24) => {
    if (y + needed > 760) {
      pdf.addPage();
      y = 48;
    }
  };

  const addLine = (text: string, size = 10, bold = false, spacing = 14) => {
    if (!text.trim()) return;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    for (const rawLine of text.split('\n')) {
      const wrapped = pdf.splitTextToSize(rawLine || ' ', maxWidth);
      for (const line of wrapped) {
        ensureSpace(spacing);
        pdf.text(line, left, y);
        y += spacing;
      }
    }
  };

  const addSection = (title: string, body: string) => {
    ensureSpace(36);
    addLine(title, 11, true, 16);
    addLine(body || 'No relevant findings.', 9.5, false, 13.5);
    y += 8;
  };

  addLine('SHIFAFLOW CLINIC — PATIENT DISCHARGE NOTE', 15, true, 22);
  y += 4;

  const s = docData.structuredSections;
  if (s) {
    addSection('1. Patient and Visit Information', s.patientAndVisitInfo);
    addSection('2. Diagnosis and Clinical Summary', s.diagnosisAndClinicalSummary);

    ensureSpace(44);
    addLine('3. Medications and Prescription', 11, true, 16);
    if (docData.medicationSchedule.length > 0) {
      addLine('Medication | Dose | Frequency | Duration', 9.5, true, 14);
      for (const med of docData.medicationSchedule) {
        addLine(
          `${med.name}  |  ${med.dose || '-'}  |  ${med.frequency || '-'}  |  ${med.duration || '-'}`,
          9.5,
          false,
          13.5
        );
        if (med.instructions) {
          addLine(`  How to take: ${med.instructions}`, 9, false, 13);
        }
      }
    } else {
      addLine(s.medicationsAndPrescription || 'No relevant findings.', 9.5, false, 13.5);
    }
    y += 8;

    addSection('4. Home Care Instructions', s.homeCareInstructions);
    addSection('5. Warning Signs and When to Seek Medical Help', s.warningSignsFormatted);
    addSection('6. Follow-up Plan', s.followUpPlan);
    addSection('7. Investigations and Pending Results', s.investigationsAndPendingResults);
    addSection('8. Patient-Specific Instructions', s.patientSpecificInstructions);
    addSection('9. Patient Education', s.patientEducation);
    addSection('10. Physician and Clinic Contact Information', s.physicianAndClinicContact);
    addSection('11. Allergies and Medication Safety', s.allergiesAndMedicationSafety);
  } else {
    addSection(
      '1. Patient and Visit Information',
      `Patient: ${docData.patientName}\nVisit Date: ${docData.visitDate}\nPhysician: ${docData.approvedByPhysician}`
    );
    addSection('2. Diagnosis and Clinical Summary', docData.summaryEn);
    ensureSpace(44);
    addLine('3. Medications and Prescription', 11, true, 16);
    if (docData.medicationSchedule.length > 0) {
      addLine('Medication | Dose | Frequency | Duration', 9.5, true, 14);
      for (const med of docData.medicationSchedule) {
        addLine(
          `${med.name}  |  ${med.dose}  |  ${med.frequency}  |  ${med.duration}`,
          9.5,
          false,
          13.5
        );
      }
    } else {
      addLine('No relevant findings.', 9.5, false, 14);
    }
    y += 8;
    addSection(
      '5. Warning Signs and When to Seek Medical Help',
      docData.warningSignsEn.map((w) => `- ${w}`).join('\n')
    );
    addSection(
      '6. Follow-up Plan',
      `Follow-up Date: ${docData.followUpDate}\n${docData.followUpInstructionsEn}`
    );
    addSection(
      '10. Physician and Clinic Contact Information',
      `Physician: ${docData.approvedByPhysician}\nClinic Contact: ${docData.clinicContact}`
    );
  }

  pdf.save(`ShifaFlow_Discharge_${docData.patientName.replace(/\s+/g, '_')}.pdf`);
}

export function downloadSoapNotePdf(params: {
  patient: Patient;
  note?: ClinicalNote;
  exams: ExaminationFinding[];
  investigations: Investigation[];
  medications: MedicationOrder[];
  approvedBy: string;
}): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;
  const left = 44;
  const maxWidth = 505;

  const addLine = (text: string, size = 10, bold = false, spacing = 15) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    const wrapped = pdf.splitTextToSize(text, maxWidth);
    for (const line of wrapped) {
      if (y > 760) {
        pdf.addPage();
        y = 48;
      }
      pdf.text(line, left, y);
      y += spacing;
    }
  };

  addLine('SHIFAFLOW AI — FINALIZED CLINICAL SOAP RECORD', 14, true, 22);
  addLine(
    `Patient: ${params.patient.fullName} (${params.patient.mrn}) | Age: ${params.patient.age} | Sex: ${params.patient.sex}`,
    10,
    true,
    18
  );
  addLine(`Verified & Signed by: ${params.approvedBy}`, 9, false, 20);

  if (params.note) {
    addLine('SUBJECTIVE', 11, true, 16);
    addLine(`Chief Complaint: ${params.note.chiefComplaint}`, 10, false, 14);
    addLine(`HPI: ${params.note.historyOfPresentingIllness}`, 10, false, 14);
    addLine(
      `Medications & Allergies: ${params.note.medicationsAndAllergiesSummary}`,
      10,
      false,
      16
    );
  }

  addLine('OBJECTIVE — PHYSICAL EXAMINATION', 11, true, 16);
  for (const ex of params.exams) {
    addLine(
      `• ${ex.systemKey.replace('_', ' ').toUpperCase()}: ${ex.status.replace('_', ' ')}${ex.notes ? ` — ${ex.notes}` : ''}`,
      9.5,
      false,
      14
    );
  }
  y += 6;

  if (params.investigations.length > 0) {
    addLine('INVESTIGATIONS REVIEWED', 11, true, 16);
    for (const inv of params.investigations) {
      const vals = inv.extractedValues
        .map((v) => `${v.testName}: ${v.value} ${v.unit}`)
        .join(' | ');
      addLine(`• ${inv.title} (${inv.reportDate}): ${vals}`, 9.5, false, 14);
    }
    y += 6;
  }

  if (params.note) {
    addLine('ASSESSMENT & PLAN', 11, true, 16);
    addLine(`Assessment: ${params.note.assessmentDraft}`, 10, false, 14);
    addLine(`Plan: ${params.note.planDraft}`, 10, false, 16);
  }

  addLine('APPROVED MEDICATIONS', 11, true, 16);
  for (const med of params.medications) {
    addLine(
      `• ${med.name} ${med.dose} (${med.route}) — ${med.frequency} for ${med.duration}`,
      9.5,
      false,
      14
    );
  }

  pdf.save(`ShifaFlow_SOAP_${params.patient.mrn}.pdf`);
}

export function downloadFollowUpIcs(docData: DischargeDocument): void {
  const dateCompact = docData.followUpDate.replace(/-/g, '');
  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ShifaFlow AI//Outpatient Clinic//EN',
    'BEGIN:VEVENT',
    `UID:${docData.id}@shifaflow.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART;VALUE=DATE:${dateCompact}`,
    `DTEND;VALUE=DATE:${dateCompact}`,
    `SUMMARY:ShifaFlow Clinic Follow-Up — ${docData.patientName}`,
    `DESCRIPTION:${docData.followUpInstructionsEn} | Contact: ${docData.clinicContact}`,
    'LOCATION:ShifaFlow Internal Medicine Outpatient Clinic',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ShifaFlow_FollowUp_${docData.followUpDate}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
