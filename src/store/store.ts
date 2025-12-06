import { configureStore } from '@reduxjs/toolkit';
import invoiceReducer from './invoiceSlice';
import dataSourceReducer from './dataSourceSlice';

export const store = configureStore({
  reducer: {
    invoice: invoiceReducer,
    dataSources: dataSourceReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
