import { defineParams } from '@sveltejs/kit/params';
import { isValidDomain } from '@ldns/core/domain-parser';

export const params = defineParams({
  validdomain: (value) => !/\s/.test(value) && isValidDomain(value) ? value : undefined
});
