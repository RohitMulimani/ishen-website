const { HttpError } = require('../middleware/errorHandler');

const bad = (msg) => { throw new HttpError(400, msg); };

function str(v, label, { min = 1, max = 255, optional = false } = {}) {
  if (v === undefined || v === null || String(v).trim() === '') {
    if (optional) return null;
    bad(`${label} is required`);
  }
  const s = String(v).trim().replace(/\s+/g, ' ');
  if (s.length < min) bad(`${label} must be at least ${min} characters`);
  if (s.length > max) bad(`${label} must be at most ${max} characters`);
  return s;
}
// Multi-line text (descriptions, reviews): keeps line breaks.
function text(v, label, { min = 1, max = 5000, optional = false } = {}) {
  if (v === undefined || v === null || String(v).trim() === '') {
    if (optional) return null;
    bad(`${label} is required`);
  }
  const s = String(v).trim();
  if (s.length < min) bad(`${label} must be at least ${min} characters`);
  if (s.length > max) bad(`${label} must be at most ${max} characters`);
  return s;
}
function email(v) {
  const s = str(v, 'Email', { max: 190 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) bad('Enter a valid email address');
  return s;
}
function mobile(v) {
  const s = String(v || '').replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(s)) bad('Enter a valid 10-digit Indian mobile number');
  return s;
}
function pincode(v) {
  const s = String(v || '').trim();
  if (!/^[1-9]\d{5}$/.test(s)) bad('Enter a valid 6-digit pincode');
  return s;
}
function password(v) {
  const s = String(v || '');
  if (s.length < 8) bad('Password must be at least 8 characters');
  if (s.length > 100) bad('Password is too long');
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) bad('Password must contain letters and numbers');
  return s;
}
function int(v, label, { min = 0, max = 1e9, optional = false } = {}) {
  if ((v === undefined || v === null || v === '') && optional) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(`${label} must be a whole number between ${min} and ${max}`);
  return n;
}
function money(v, label, { min = 0, max = 10000000, optional = false } = {}) {
  if ((v === undefined || v === null || v === '') && optional) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) bad(`${label} must be a number between ${min} and ${max}`);
  return Math.round(n * 100) / 100;
}
const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' || v === 'on' ? 1 : 0);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function oneOf(v, list, label) { if (!list.includes(v)) bad(`Invalid ${label}`); return v; }
function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'product'; }

module.exports = { str, text, email, mobile, pincode, password, int, money, bool, pick, round2, oneOf, slugify, bad };
