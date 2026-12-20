import { configureStore } from '@reduxjs/toolkit';
import dataSourceReducer from './dataSourceSlice';
import mappingsReducer from './mappingsSlice';
import tableViewerReducer from './tableViewerSlice';
import geoReducer from './geoSlice';
import authReducer from './authSlice';
import parameterReducer from './parameterSlice';
import countryReducer from './countrySlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    dataSources: dataSourceReducer,
    mappings: mappingsReducer,
    tableViewer: tableViewerReducer,
    geo: geoReducer,
    parameter: parameterReducer,
    countries: countryReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
