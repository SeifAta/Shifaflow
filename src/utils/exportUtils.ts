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

  const addLine = (text: string, size = 10, bold = false, spacing = 16) => {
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

  addLine('SHIFAFLOW AI — PATIENT DISCHARGE CARD', 15, true, 22);
  addLine(
    `Patient: ${docData.patientName}  |  Visit Date: ${docData.visitDate}`,
    10,
    true,
    18
  );
  addLine(
    `Approved by: ${docData.approvedByPhysician} (${docData.approvedAt.slice(0, 10)})`,
    9,
    false,
    20
  );

  addLine('VISIT SUMMARY', 11, true, 16);
  addLine(docData.summaryEn, 10, false, 15);
  y += 8;

  addLine('APPROVED MEDICATION SCHEDULE', 11, true, 16);
  for (const med of docData.medicationSchedule) {
    addLine(
      `• ${med.name} — ${med.dose}, ${med.frequency} (${med.duration}). ${med.instructions}`,
      10,
      false,
      15
    );
  }
  y += 8;

  addLine('URGENT WARNING SIGNS — SEEK IMMEDIATE CARE IF:', 11, true, 16);
  for (const sign of docData.warningSignsEn) {
    addLine(`• ${sign}`, 10, false, 15);
  }
  y += 8;

  addLine('FOLLOW-UP INSTRUCTIONS', 11, true, 16);
  addLine(
    `Follow-up Date: ${docData.followUpDate} — ${docData.followUpInstructionsEn}`,
    10,
    false,
    15
  );
  addLine(`Clinic Contact: ${docData.clinicContact}`, 9, false, 16);
  y += 12;
  addLine(
    'Academic Prototype Disclaimer: Synthetic data demonstration only. Follow clinician instructions.',
    8,
    false,
    12
  );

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
