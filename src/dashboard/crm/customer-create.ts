import { normalizeCrmCustomerName } from "./customer-name";

type CustomerRecord = { id: string; displayName: string };

export async function createCrmCustomerIdempotently<T extends CustomerRecord>(displayNameInput: string, options: {
  keys: Map<string, string>;
  requestNames?: Map<string, string>;
  saved: Map<string, T>;
  create: (displayName: string, idempotencyKey: string) => Promise<T>;
  forceNew?: boolean;
  keyFactory?: () => string;
}): Promise<{ customer: T; created: boolean }> {
  const displayName = displayNameInput.trim().replace(/\s+/g, " ");
  const normalizedName = normalizeCrmCustomerName(displayName);
  if (!normalizedName) throw new Error("Informe o nome do cliente.");
  const cached = options.saved.get(normalizedName);
  if (cached && !options.forceNew) return { customer: cached, created: false };

  let key = options.keys.get(normalizedName);
  if (!key) {
    key = (options.keyFactory ?? (() => globalThis.crypto.randomUUID()))();
    options.keys.set(normalizedName, key);
    options.requestNames?.set(normalizedName, displayName);
  }
  const requestName = options.requestNames?.get(normalizedName) ?? displayName;
  const customer = await options.create(requestName, key);
  if (!customer?.id) throw new Error("A API não retornou o identificador do cliente cadastrado.");
  options.keys.delete(normalizedName);
  options.requestNames?.delete(normalizedName);
  options.saved.set(normalizedName, customer);
  return { customer, created: true };
}
