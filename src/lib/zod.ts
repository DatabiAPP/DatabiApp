import { z } from 'zod';

// El CSP del cliente no permite 'unsafe-eval'. Zod v4 sondea `new Function` para su
// compilador JIT; con jitless se salta ese sondeo y evita violaciones de CSP en consola.
// Debe ejecutarse antes de crear cualquier esquema, por eso los validadores importan
// `z` desde aquí y no desde 'zod'.
z.config({ jitless: true });

export { z };
