import type { DashboardSeatExpansionCardBody, DashboardSeatExpansionHolderBody } from '../auth/api';

export interface SecureCardFormValues extends Record<string, string> {}

interface SecureCardFormProps {
  value: SecureCardFormValues;
  onChange(name: string, value: string): void;
}

/** Ephemeral form fields only. Callers must not persist or log these values. */
export function SecureCardForm({ value, onChange }: SecureCardFormProps) {
  const fields = [
    ['holderName', 'Nome impresso no cartão'], ['number', 'Número do cartão'], ['expiryMonth', 'Mês de validade'],
    ['expiryYear', 'Ano de validade'], ['ccv', 'Código de segurança'], ['name', 'Nome do titular'],
    ['email', 'E-mail do titular'], ['cpfCnpj', 'CPF ou CNPJ'], ['postalCode', 'CEP'],
    ['addressNumber', 'Número do endereço'], ['phone', 'Telefone do titular'],
  ];
  return <fieldset className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
    <legend className="px-1 text-sm font-semibold text-slate-700">Dados para pagamento no cartão</legend>
    {fields.map(([name, label]) => <label key={name} className="grid gap-1 text-xs font-medium text-slate-600">
      {label}<input required autoComplete="off" inputMode={name === 'number' || name === 'ccv' || name === 'cpfCnpj' ? 'numeric' : undefined}
        type={name === 'email' ? 'email' : name === 'number' || name === 'ccv' ? 'password' : 'text'}
        value={value[name] ?? ''} onChange={(event) => onChange(name, event.target.value)}
        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" />
    </label>)}
  </fieldset>;
}

export function secureCardPayload(value: SecureCardFormValues): { creditCard: DashboardSeatExpansionCardBody; creditCardHolderInfo: DashboardSeatExpansionHolderBody } | null {
  const required = ['holderName', 'number', 'expiryMonth', 'expiryYear', 'ccv', 'name', 'email', 'cpfCnpj', 'postalCode', 'addressNumber', 'phone'];
  if (required.some((key) => !value[key]?.trim())) return null;
  return {
    creditCard: { holderName: value.holderName!, number: value.number!, expiryMonth: value.expiryMonth!, expiryYear: value.expiryYear!, ccv: value.ccv! },
    creditCardHolderInfo: {
      name: value.name!, email: value.email!, cpfCnpj: value.cpfCnpj!, postalCode: value.postalCode!,
      addressNumber: value.addressNumber!, phone: value.phone!,
      ...(value.addressComplement?.trim() ? { addressComplement: value.addressComplement } : {}),
      ...(value.mobilePhone?.trim() ? { mobilePhone: value.mobilePhone } : {}),
    },
  };
}
