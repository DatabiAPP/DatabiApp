import { configureStore } from '@reduxjs/toolkit';
import invoiceReducer from './invoiceSlice';
import dataSourceReducer from './dataSourceSlice';
import mappingsReducer from './mappingsSlice';
import tableViewerReducer from './tableViewerSlice';
import geoReducer from './geoSlice';
import authReducer from './authSlice';
import parameterReducer from './parameterSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    invoice: invoiceReducer,
    dataSources: dataSourceReducer,
    mappings: mappingsReducer,
    tableViewer: tableViewerReducer,
    geo: geoReducer,
    parameter: parameterReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
