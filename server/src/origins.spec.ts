import { allowedOrigins } from './origins';

describe('allowedOrigins', () => {
  it('normalizes whitespace and trailing slashes', () => {
    expect(
      allowedOrigins(
        ' https://group-chat-app.vercel.app/, https://preview.vercel.app/// ',
      ),
    ).toEqual([
      'https://group-chat-app.vercel.app',
      'https://preview.vercel.app',
      'https://group-chat-app-theta.vercel.app',
    ]);
  });
});
