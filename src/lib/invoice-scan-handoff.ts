/**
 * Same-tab handoff for purchase invoice photos captured on the
 * Purchases page camera dialog (owner 2027-01-01): the photos
 * travel in memory to the /purchases/scan review, which reads
 * and clears them on mount. Nothing is stored; a refresh or a
 * direct visit to /purchases/scan simply shows its own capture
 * button again.
 */
let pending: File[] = [];

export function setPendingInvoicePages(files: File[]): void {
  pending = files.slice(0, 4);
}

export function takePendingInvoicePages(): File[] {
  const files = pending;
  pending = [];
  return files;
}
