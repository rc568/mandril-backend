import 'dotenv/config';
import { get } from 'env-var';
import type { StringValue } from 'ms';

const parseJwtDuration = (duration: string): number | StringValue => {
  const normalizedDuration = duration.trim();
  if (/^\d+$/.test(normalizedDuration)) {
    return Number.parseInt(normalizedDuration);
  }
  return normalizedDuration as StringValue;
};

const jwtDuration = parseJwtDuration(get('JWT_DURATION').required().asString());
const jwtRefreshDuration = parseJwtDuration(get('JWT_REFRESH_DURATION').required().asString());

const envs = {
  STORAGE_BUCKET: get('STORAGE_BUCKET').asString(),
  STORAGE_REGION: get('STORAGE_REGION').asString(),
  STORAGE_ENDPOINT: get('STORAGE_ENDPOINT').asUrlString(),
  STORAGE_PUBLIC_URL: get('STORAGE_PUBLIC_URL').asUrlString(),
  STORAGE_ACCESS_KEY_ID: get('STORAGE_ACCESS_KEY_ID').asString(),
  STORAGE_SECRET_ACCESS_KEY: get('STORAGE_SECRET_ACCESS_KEY').asString(),
  PORT: get('PORT').required().asPortNumber(),
  PUBLIC_URL: get('PUBLIC_URL').required().asUrlString(),
  DATABASE_URL: get('DATABASE_URL').required().asString(),
  NODE_ENV: get('NODE_ENV').required().asEnum(['production', 'development']),
  JWT_SECRET_KEY: get('JWT_SECRET_KEY').required().asString(),
  JWT_REFRESH_SECRET_KEY: get('JWT_REFRESH_SECRET_KEY').required().asString(),
  BOOTSTRAP_SUPERADMIN_PASSWORD: get('BOOTSTRAP_SUPERADMIN_PASSWORD').asString(),
  COOKIE_ACCESS_JWT_MAX_AGE: get('COOKIE_ACCESS_JWT_MAX_AGE').default('3600000').asInt(),
  COOKIE_REFRESH_JWT_MAX_AGE: get('COOKIE_REFRESH_JWT_MAX_AGE').default('7200000').asInt(),
  JWT_DURATION: jwtDuration,
  JWT_REFRESH_DURATION: jwtRefreshDuration,
};

export default envs;
