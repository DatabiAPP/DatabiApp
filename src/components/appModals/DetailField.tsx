import type { ReactNode } from 'react';

interface DetailFieldProps {
  label: ReactNode;
  value: ReactNode;
}

export default function DetailField({ label, value }: DetailFieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{label}</p>
      <div className="break-words text-sm font-medium">{value}</div>
    </div>
  );
}
