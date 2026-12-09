// Pure plan helpers (no React Native imports) so they can be unit tested in Node.
// The server owns plan_tier; the app only reads it.
export const isProUser = (user) => user?.plan_tier === 'pro';

export const planTierOf = (user) => (isProUser(user) ? 'pro' : 'free');
