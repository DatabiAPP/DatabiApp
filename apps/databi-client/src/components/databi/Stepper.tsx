import { cn } from '@/lib/utils';

interface StepperProps {
  steps: number;
  currentStep: number;
  className?: string;
}

export default function Stepper({ steps, currentStep, className }: StepperProps) {
  return (
    <div className={cn('auth-stepper', className)}>
      {Array.from({ length: steps }, (_, i) => {
        const stepNumber = i + 1;
        const isActive = currentStep >= stepNumber;
        const isLast = stepNumber === steps;

        return (
          <div key={stepNumber} className="flex items-center">
            <div className={cn('auth-stepper-step', isActive && 'auth-stepper-step-active')}>
              {stepNumber}
            </div>
            {!isLast && (
              <div
                className={cn(
                  'auth-stepper-line',
                  currentStep > stepNumber && 'auth-stepper-line-active'
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
