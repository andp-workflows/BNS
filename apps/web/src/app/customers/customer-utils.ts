import { dmy } from "@bhini/ui";
export function formatInr(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);
  return `₹${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const formatDate = (value: string | null | undefined) => dmy(value);

export interface ExistingCustomerRef {
  id: string;
  customerName: string;
}

/** Reads the 409 "phone exists" payload produced by POST/PATCH /customers. */
export function getPhoneConflict(error: unknown): ExistingCustomerRef[] | null {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: {
          details?: {
            code?: string;
            existingCustomers?: ExistingCustomerRef[];
          };
        };
      };
    }
  )?.response;

  if (
    response?.status === 409 &&
    response.data?.details?.code === "PHONE_EXISTS" &&
    Array.isArray(response.data.details.existingCustomers)
  ) {
    return response.data.details.existingCustomers;
  }

  return null;
}

export function getErrorMessage(error: unknown, fallback: string) {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  return message || fallback;
}
