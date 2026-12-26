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

const parseJwtDurationInMilliseconds = (duration: number | StringValue) => {
  if (typeof duration === 'number') {
    const milliseconds = duration * 1000;
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) throw new Error('JWT duration must be positive.');
    return milliseconds;
  }

  const match = /^(\d+(?:\.\d+)?)\s*([a-z]+)$/i.exec(duration.trim());
  if (!match) throw new Error('Invalid JWT duration.');

  const durationUnit = match[2].toLowerCase();
  const millisecondsPerUnit: Record<string, number> = {
    ms: 1,
    msec: 1,
    msecs: 1,
    millisecond: 1,
    milliseconds: 1,
    s: 1000,
    sec: 1000,
    secs: 1000,
    second: 1000,
    seconds: 1000,
    m: 60_000,
    min: 60_000,
    mins: 60_000,
    minute: 60_000,
    minutes: 60_000,
    h: 3_600_000,
    hr: 3_600_000,
    hrs: 3_600_000,
    hour: 3_600_000,
    hours: 3_600_000,
    d: 86_400_000,
    day: 86_400_000,
    days: 86_400_000,
    w: 604_800_000,
    week: 604_800_000,
    weeks: 604_800_000,
    y: 31_557_600_000,
    yr: 31_557_600_000,
    yrs: 31_557_600_000,
    year: 31_557_600_000,
    years: 31_557_600_000,
  };
  const unitMilliseconds = millisecondsPerUnit[durationUnit];
  if (!unitMilliseconds) throw new Error('Invalid JWT duration.');

  const milliseconds = Number(match[1]) * unitMilliseconds;
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) throw new Error('JWT duration must be positive.');
  return milliseconds;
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
  JWT_DURATION: jwtDuration,
  JWT_REFRESH_DURATION: jwtRefreshDuration,
  JWT_DURATION_MS: parseJwtDurationInMilliseconds(jwtDuration),
  JWT_REFRESH_DURATION_MS: parseJwtDurationInMilliseconds(jwtRefreshDuration),
};

export default envs;
