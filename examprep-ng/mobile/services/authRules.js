import { errorCode, errorText } from './api';

// These mirror src/validators/authValidators.js on the backend
export const PASSWORD_MIN_LENGTH = 8;
export const OTP_RESEND_SECONDS = 60;
const NIGERIAN_PHONE = /^(?:\+?234|0)([789][01]\d{8})$/;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number`;

// Returns what is wrong with the password, or '' when it is fine
export const passwordProblem = (password, label = 'Password') => {
  if (!password) return `${label} is required.`;
  if (password.length < PASSWORD_MIN_LENGTH) return `${label} must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(password)) return `${label} must contain a letter.`;
  if (!/\d/.test(password)) return `${label} must contain a number.`;
  return '';
};

export const phoneProblem = (phone) => {
  const value = String(phone || '').replace(/\s+/g, '');
  if (!value) return '';
  return NIGERIAN_PHONE.test(value) ? '' : 'Phone must be a Nigerian number, e.g. 08031234567.';
};

// Friendly wording for the code errors the backend sends from otpService.js
export const otpErrorMessage = (err, fallback = 'That code did not work. Please try again.') => {
  const code = errorCode(err);
  if (code === 'OTP_INVALID') {
    const left = String(errorText(err, '')).match(/(\d+)\s*attempt/);
    return left
      ? `That code is not right. You have ${left[1]} ${left[1] === '1' ? 'try' : 'tries'} left.`
      : 'That code is not right. Check your email and try again.';
  }
  if (code === 'OTP_EXPIRED') return 'This code has expired. Tap Resend to get a new one.';
  if (code === 'OTP_TOO_MANY_ATTEMPTS') return 'Too many wrong codes. Tap Resend to get a new one.';
  if (code === 'ALREADY_VERIFIED') return 'This account is already verified. Please log in.';
  return networkMessage(err) || errorText(err, fallback);
};

// The backend sleeps on Render's free tier, so a timeout usually means it is waking up
export const networkMessage = (err) => {
  if (err?.response) return '';
  if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
    return 'The server is taking a while to wake up. Wait a moment, then try again.';
  }
  return "Couldn't reach the server. Check your connection, then try again.";
};
