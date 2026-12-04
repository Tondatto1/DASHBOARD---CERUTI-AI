export async function loadCrmBaseSections<T>(sections: {
  loadDeals: () => Promise<T>;
  loadCustomers: () => Promise<T>;
  loadTeam: () => Promise<T>;
}) {
  const [deals, customers, team] = await Promise.allSettled([
    sections.loadDeals(),
    sections.loadCustomers(),
    sections.loadTeam(),
  ] as const);
  return {
    deals,
    customers,
    team,
    errors: [deals, customers, team]
      .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      .map((result) => result.reason),
  };
}
