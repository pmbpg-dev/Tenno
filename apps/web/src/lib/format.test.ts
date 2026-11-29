import { describe, expect, it } from 'vitest';
import { moveItem, remainingLabel } from './format';

describe('moveItem', () => {
  it('swaps with the neighbour', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
  });
  it('leaves the list alone at the edges and never mutates', () => {
    const list = ['a', 'b'];
    expect(moveItem(list, 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(list, 1, 1)).toEqual(['a', 'b']);
    moveItem(list, 0, 1);
    expect(list).toEqual(['a', 'b']);
  });
});

describe('remainingLabel', () => {
  it('shows days, hours for the last day, and ended', () => {
    expect(remainingLabel(30, 2_592_000)).toBe('۳۰ روز');
    expect(remainingLabel(1, 7_200)).toBe('۲ ساعت');
    expect(remainingLabel(0, 0)).toBe('پایان‌یافته');
  });
});
