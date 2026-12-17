import { ApiError } from '../utils/ApiError.js';

/** Validate req[source] against a zod schema; replaces it with the parsed value. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(ApiError.badRequest(details[0]?.message || 'Invalid input', details));
  }
  if (source === 'query') req.validatedQuery = result.data;
  else req[source] = result.data;
  next();
};

export const objectIdParam = (req, _res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id || '')) return next(ApiError.badRequest('Invalid id'));
  next();
};
