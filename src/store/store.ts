import { configureStore } from '@reduxjs/toolkit';
import counterReducer from './counterSlice';
import invoiceReducer from './invoiceSlice';

export const store = configureStore({
  reducer: {
    counter: counterReducer,
    invoice: invoiceReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
