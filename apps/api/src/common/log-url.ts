/**
 * TASK-18: search words can be a customer's name or mobile number, so the
 * request log keeps the path and the filter names but not the searched value.
 */
export const logUrl = (url: string): string =>
  url.replace(/([?&](?:q|search|phone)=)[^&]*/gi, '$1***');
