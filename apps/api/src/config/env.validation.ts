import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  PORT: Joi.number().default(4000),

  DATABASE_URL: Joi.string().uri().required(),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),

  JWT_REFRESH_SECRET: Joi.string().min(32).required(),

  JWT_ACCESS_EXPIRES_IN: Joi.string().required(),

  JWT_REFRESH_EXPIRES_IN: Joi.string().required(),

  // TASK-12 P5: comma list of web origins; dev falls back to http://localhost:5000.
  CORS_ORIGINS: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),

  SWAGGER_ENABLED: Joi.boolean().optional(),

  // TASK-13 WP-E: Express 'trust proxy' (true/false, hop count, or a comma list
  // of loopback / linklocal / uniquelocal / IP / CIDR). Unset = not trusted.
  TRUST_PROXY: Joi.string()
    .pattern(/^(true|false|\d+|[A-Za-z0-9.:/]+(\s*,\s*[A-Za-z0-9.:/]+)*)$/)
    .optional(),

  BUSINESS_ADDRESS: Joi.string().allow('').optional(),
  BUSINESS_PHONE: Joi.string().allow('').optional(),
  BUSINESS_EMAIL: Joi.string().allow('').optional(),
  BUSINESS_GSTIN: Joi.string().allow('').optional(),
});
