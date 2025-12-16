'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';

interface Props {
  isActive?: boolean;
  children?: React.ReactNode;
}

const StepLog = ({ isActive = true, children }: Props) => (
  <StepWrapper active={isActive}>{children}</StepWrapper>
);

export default StepLog;
