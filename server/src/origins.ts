export function allowedOrigins(value = process.env.WEB_ORIGIN) {
  return `${value ?? 'http://localhost:3000'},https://group-chat-app-theta.vercel.app`
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
