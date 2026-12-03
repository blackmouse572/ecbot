export type ApiErrorDetails = {
  /** HTTP status of the failed response, when there was one. */
  status?: number;
  /** The API's own status code (e.g. 5069), when the body carries one. */
  code?: number;
  /** The API's localized summary message, when the error carries one. */
  message?: string;
  /** First validation message per request property. */
  fields: Record<string, string>;
};

export type ApiErrorBody = {
  statusCode?: unknown;
  message?: unknown;
  errors?: Array<{ property?: unknown; message?: unknown }>;
};
