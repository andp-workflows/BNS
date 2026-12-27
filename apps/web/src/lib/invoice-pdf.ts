import api from "@/lib/api";
import { saveBlob } from "@/lib/download";

/** Gets the invoice PDF. On a phone it opens the share list (WhatsApp, email…); elsewhere it downloads. */
export async function sendInvoice(invoice: { id: string; invoiceNumber: string }, share = false) {
  const res = await api.get(`/invoices/${invoice.id}/pdf`, { responseType: "blob" });
  const name = `invoice-${invoice.invoiceNumber}.pdf`;
  const blob = new Blob([res.data], { type: "application/pdf" });
  const file = new File([blob], name, { type: "application/pdf" });
  if (share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  saveBlob(blob, name);
}
