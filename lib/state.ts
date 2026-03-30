// lib/state.ts

const globalForBlockchain = global as unknown as {
    pendingTransactions: any[];
    registeredNodes: string[];
  };
  
  // Si ya existe en el objeto global, úsala. Si no, créala como array vacío.
  export const pendingTransactions = globalForBlockchain.pendingTransactions || [];
  export const registeredNodes = globalForBlockchain.registeredNodes || [];
  
  // En desarrollo, guardamos la referencia en el objeto global para que no se limpie
  if (process.env.NODE_ENV !== 'production') {
    globalForBlockchain.pendingTransactions = pendingTransactions;
    globalForBlockchain.registeredNodes = registeredNodes;
  }