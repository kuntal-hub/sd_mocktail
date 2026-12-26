/** The page made for paper. With a token it opens for whoever holds that private link. */
export const quotationPrintPath = (revisionId: string, token?: string) => `/print/quotation/${revisionId}${token ? `?t=${token}` : ""}`;
