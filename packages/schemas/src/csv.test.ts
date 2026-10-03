import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('skips comment lines and blank lines, keeps quoted JSON', () => {
    const rows = parseCsv('a,b,c\n# TEMPLATE comment, with, commas\n1,"{""fuel"":""gasoline""}",x\n\n2,,y\n');
    expect(rows).toEqual([
      { a: '1', b: '{"fuel":"gasoline"}', c: 'x' },
      { a: '2', b: '', c: 'y' },
    ]);
  });
  it('handles CRLF and a BOM', () => {
    expect(parseCsv('﻿k,v\r\nMIN,8\r\n')).toEqual([{ k: 'MIN', v: '8' }]);
  });
  it('rejects a row with the wrong field count', () => {
    expect(() => parseCsv('a,b\n1,2,3\n')).toThrow('row 2 has 3 fields');
  });
  it('header only -> no rows', () => {
    expect(parseCsv('a,b\n# only a template\n')).toEqual([]);
  });
});
