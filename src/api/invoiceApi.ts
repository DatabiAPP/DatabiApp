export async function fetchInvoices() {
  const response = await fetch('http://localhost:3001/items', {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });
  if (!response.ok) throw new Error('Error al consultar facturas');
  return response.json();
}
