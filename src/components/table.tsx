'use client';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { Skeleton } from './ui/skeleton';
import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { getInvoices } from '@/store/invoiceSlice';
import type { RootState, AppDispatch } from '@/store/store';

export function TableDemo() {
  const dispatch = useDispatch<AppDispatch>();
  const { invoices, loading, error } = useSelector((state: RootState) => state.invoice);

  useEffect(() => {
    dispatch(getInvoices());
  }, [dispatch]);

  return (
    <Card className="flex-1 h-full items-stretch border-b  gap-1 px-6 pt-4 pb-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Número de Referencia</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Subtotal</TableHead>
            <TableHead>% IVA</TableHead>
            <TableHead>Moneda</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
              <TableCell>
                <Skeleton className="min-h-[1.5rem]" />
              </TableCell>
            </TableRow>
          )}
          {error && (
            <TableRow>
              <TableCell colSpan={7}>Error: {error}</TableCell>
            </TableRow>
          )}
          {invoices &&
            invoices.length > 0 &&
            invoices.map((invoice: any) => (
              <TableRow key={invoice.Id}>
                <TableCell className="font-medium">{invoice.RefNumber}</TableCell>
                <TableCell>{invoice.TxnDate}</TableCell>
                <TableCell>{invoice.CustomerName}</TableCell>
                <TableCell>{invoice.Subtotal}</TableCell>
                <TableCell>{invoice.SalesTaxPercentage}</TableCell>
                <TableCell>{invoice.CurrencyName}</TableCell>
              </TableRow>
            ))}
          {!loading && !invoices && invoices.length === 0 && (
            <TableRow>
              <TableCell colSpan={7}>"No hay datos por mostrar"</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
