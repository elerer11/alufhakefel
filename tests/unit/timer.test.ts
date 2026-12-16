import { expect, it } from 'vitest';
import { ActiveTimer } from '../../src/services/activeTimer';

it('active timer freezes during pauses and marks an interrupted measurement invalid', () => {
  let t = 0;
  const timer = new ActiveTimer(() => t);
  timer.start();
  t = 1000;
  expect(timer.stop()).toEqual({ ms: 1000, valid: true });
  timer.start();
  t = 1500;
  timer.pause();
  t = 9000;
  timer.resume();
  t = 9200;
  expect(timer.stop()).toEqual({ ms: 700, valid: false });
});
