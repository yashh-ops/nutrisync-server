// validate({ body, query, params }) runs Zod schemas and replaces the request
// values with the cleaned result. Unknown fields are rejected by the schemas
// (.strict()), which prevents mass assignment. Failures go to errorHandler.
export const validate = (schemas) => (req, res, next) => {
  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key] ?? {});
    if (!result.success) return next(result.error);
    req[key] = result.data;
  }
  next();
};
