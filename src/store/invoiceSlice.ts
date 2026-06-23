import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { fetchInvoices } from '@/api/reportServices';

export type Invoice = {
  Id: string;
  RefNumber: string;
  TxnDate: string;
  CustomerName: string;
  Subtotal: number;
  SalesTaxPercentage: number;
  CurrencyName: string;
};

export const getInvoices = createAsyncThunk('invoice/getInvoices', async () => {
  const data = await fetchInvoices('');
  return data || [];
});

const invoiceSlice = createSlice({
  name: 'invoice',
  initialState: {
    invoices: [] as Invoice[],
    loading: false,
    error: null as string | null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(getInvoices.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getInvoices.fulfilled, (state, action) => {
        state.loading = false;
        state.invoices = action.payload as typeof state.invoices;
      })
      .addCase(getInvoices.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Error';
      });
  },
});

export default invoiceSlice.reducer;
