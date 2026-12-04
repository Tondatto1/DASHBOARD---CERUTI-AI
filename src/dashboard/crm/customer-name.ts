export function normalizeCrmCustomerName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export function findExactCrmCustomerNames<T extends { displayName: string }>(name: string, customers: T[]) {
  const normalized = normalizeCrmCustomerName(name);
  return normalized ? customers.filter((customer) => normalizeCrmCustomerName(customer.displayName) === normalized) : [];
}
