import { toPaise, inr } from './format';
describe('money', () => {
  it('converts rupees to integer paise', () => { expect(toPaise('250.50')).toBe(25050); expect(toPaise('250')).toBe(25000); expect(toPaise('0.5')).toBe(50); expect(toPaise('1,250.05')).toBe(125005); });
  it('rejects bad input', () => { expect(toPaise('abc')).toBeNull(); expect(toPaise('1.234')).toBeNull(); expect(toPaise('-5')).toBeNull(); });
  it('formats', () => { expect(inr(25050)).toContain('250.50'); });
});
