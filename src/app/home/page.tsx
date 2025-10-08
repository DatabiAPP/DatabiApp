'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState } from '../../store/store';
import { increment, decrement } from '../../store/counterSlice';

function Home() {
  const count = useSelector((state: RootState) => state.counter.value);
  const dispatch = useDispatch();

  return (
    <div className="flex flex-col items-center gap-4">
      <h1>Contador Redux</h1>
      <div className="text-2xl my-2">{count}</div>
      <div>
        <Button variant="default" onClick={() => dispatch(decrement())} className="mr-2">
          -
        </Button>
        <Button onClick={() => dispatch(increment())}>+</Button>
      </div>
    </div>
  );
}

export default Home;
