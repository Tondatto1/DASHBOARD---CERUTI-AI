/** Keep the property only while it belongs to the selected customer. */
export function selectDealCustomer(currentCustomerId: string, currentFarmId: string, nextCustomerId: string) {
  const changed = currentCustomerId !== nextCustomerId;
  return {
    customerId: nextCustomerId,
    farmId: changed ? "" : currentFarmId,
    needsFarmSelection: changed && Boolean(currentFarmId),
  };
}
