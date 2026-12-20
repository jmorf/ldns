import { expect, it } from 'vitest';
import { csvCell } from './csv';

it('keeps ordinary strings and zeroes intact', () => {
  expect(csvCell('0')).toBe('0');
  expect(csvCell('example.com')).toBe('example.com');
});

it('keeps quotes, commas and embedded newlines in a single field', () => {
  expect(csvCell('one,"two"\nthree')).toBe('"one,""two""\nthree"');
});

it.each(['=value', '@name', '-value', '+value', '  =value', '\tvalue'])(
  'exports %j as literal text', value => {
    expect(csvCell(value)).toBe("'" + value);
  }
);
