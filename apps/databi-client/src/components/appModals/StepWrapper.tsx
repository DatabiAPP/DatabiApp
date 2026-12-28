'use client';

import React from 'react';
import { Card } from '@/components/ui/card';

interface StepWrapperProps {
  title?: string;
  description?: string;
  ordinal?: number;
  active?: boolean;
  mt?: boolean;
  children?: React.ReactNode;
}

// StepWrapper now renders the Card-style container previously used in the modal
// so individual steps don't need an extra Card wrapper around them. It keeps
// consistent spacing, padding and disabled styling.
const StepWrapper = ({ active = true, mt = false, children }: StepWrapperProps) => {
  return (
    <Card
      className={`flex flex-col gap-4 p-4 [&>[data-slot=subsection-title]]:mb-1 ${
        mt ? 'mt-4' : ''
      } relative transition-opacity duration-180 ease-out motion-reduce:transition-none ${
        !active ? 'opacity-50 pointer-events-none' : ''
      }`}
      aria-disabled={!active}
      aria-hidden={!active}
      inert={!active}
    >
      {children}
    </Card>
  );
};

export default StepWrapper;
