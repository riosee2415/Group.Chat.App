export function allowedOrigins(value = process.env.WEB_ORIGIN) {
  return (value ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
