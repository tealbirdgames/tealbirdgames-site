// Yüzen Kale klan uçları: /api/gemi/*  (kod: functions/_gemi/klan.mjs)
import { klanIsle } from '../../_gemi/klan.mjs';
export const onRequest = (c) => klanIsle(c.request, c.env.GEMI, [].concat(c.params.path || []), c);
