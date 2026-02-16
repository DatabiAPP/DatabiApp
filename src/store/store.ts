import { configureStore } from '@reduxjs/toolkit';
import invoiceReducer from './invoiceSlice';
import dataSourceReducer from './dataSourceSlice';
import mappingsReducer from './mappingsSlice';
import tableViewerReducer from './tableViewerSlice';

export const store = configureStore({
  reducer: {
    invoice: invoiceReducer,
    dataSources: dataSourceReducer,
    mappings: mappingsReducer,
    tableViewer: tableViewerReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
