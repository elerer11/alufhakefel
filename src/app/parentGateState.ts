import { config } from '../domain/config';

/** מעבר בשער ההורים תקף לזמן קצר, בזיכרון של הלשונית בלבד (לא נשמר). */
let passedAt: number | null = null;

export function markGatePassed(now: number) {
  passedAt = now;
}
export function gatePassed(now: number): boolean {
  return passedAt !== null && now - passedAt < config.parentGate.validMs;
}
export function clearGate() {
  passedAt = null;
}
