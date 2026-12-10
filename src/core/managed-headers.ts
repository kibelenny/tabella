import { field, type Field } from './request';

/** Headers the browser fills in itself. In captured requests they are noise, so they come in switched off. */
const MANAGED = /^(sec-.*|accept-encoding|content-length|connection|keep-alive|host|te|transfer-encoding|upgrade|priority|upgrade-insecure-requests)$/i;

export const importedHeader = (name: string, value: string): Field => field(name, value, !MANAGED.test(name));
