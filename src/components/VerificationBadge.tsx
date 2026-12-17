import { CheckCircle2, Clock, User } from 'lucide-react';
import type { Language, VerificationStatus } from '../types/clinical';
import { STATUS_LABELS } from '../i18n/translations';

interface VerificationBadgeProps {
  status: VerificationStatus;
  lang: Language;
  compact?: boolean;
}

export function VerificationBadge({
  status,
  lang,
  compact = false,
}: VerificationBadgeProps) {
  const label = STATUS_LABELS[status][lang];

  if (status === 'patient_reported') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
        <User className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? (lang === 'ar' ? 'المريض' : 'Patient') : label}</span>
      </span>
    );
  }

  if (status === 'ai_drafted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? (lang === 'ar' ? 'غير مراجع' : 'Unverified') : label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? (lang === 'ar' ? 'معتمد' : 'Verified') : label}</span>
    </span>
  );
}
