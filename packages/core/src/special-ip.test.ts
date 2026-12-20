import { expect, it } from 'vitest';
import { specialIpLabel } from './ip';

it.each([
  ['10.0.1.2', 'Private network'],
  ['100.127.255.255', 'Shared address space (CGNAT)'],
  ['100.128.0.0', null],
  ['198.19.0.1', 'Benchmarking'],
  ['192.0.2.15', 'Documentation'],
  ['127.0.0.1', 'Loopback'],
  ['169.254.3.2', 'Link-local'],
  ['8.8.8.8', null],
  ['::', 'Unspecified'],
  ['0:0:0:0:0:0:0:1', 'Loopback'],
  ['::ffff:10.1.1.1', 'IPv4-mapped IPv6'],
  ['2001:db8:ff::1', 'Documentation'],
  ['3fff:ffe::', 'Documentation'],
  ['fd00:11::', 'Unique local'],
  ['fe80::a', 'Link-local'],
  ['ff02::1', 'Multicast'],
  ['2606:4700:4700::1111', null]
])('classifies %s locally', (ip, label) => {
  expect(specialIpLabel(ip)).toBe(label);
});
