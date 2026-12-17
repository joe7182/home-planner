// Maximum demand of one board with household diversity (IET On-Site Guide, Appendix A, Table A2), ported from B v2.8.
//   lighting      66 % of the total lighting current
//   sockets       100 % of the largest socket circuit + 40 % of every other (B uses each circuit's breaker rating)
//   water heaters B: instantaneous rule 100 % + 100 % + 25 % of the rest; v3: tank (thermostatic) heaters 100 %
//   cooker        10 A + 30 % of the rest
//   AC            100 % (design rule, not from Table A2)
// Pure: the factors are passed in; electrical.js reads them from the registry and adds the trace.
import { r2 } from '../geometry/polygon.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

/**
 * @param c {light:number[], sockets:number[], heaters:number[], cooker:number[], ac:number[]} currents per circuit
 *   (light, heaters, cooker, ac: design current Ib; sockets: breaker In — B)
 * @param f {lighting, sockets:{largest,others}, heaters:{type:'instantaneous',first,second,rest}|{type:'storage',factor},
 *           cooker:{firstA,rest}, ac, extra}
 * @returns {demand:{light,sockets,heaters,cooker,ac}, IbDiv, IbDesign}
 */
export function maxDemand(c, f) {
  const desc = (a) => [...a].sort((x, y) => y - x);
  const Lg = desc(c.light), Sk = desc(c.sockets), Wh = desc(c.heaters), Ck = desc(c.cooker), Ac = desc(c.ac);
  const H = f.heaters;
  const heaters = H.type === 'storage'
    ? sum(Wh.map((x) => x * H.factor))
    : sum(Wh.slice(0, 2).map((x, i) => x * (i ? H.second : H.first))) + H.rest * sum(Wh.slice(2));
  const ck = sum(Ck);
  const demand = {
    light: r2(f.lighting * sum(Lg)),
    sockets: r2(Sk.length ? Sk[0] * f.sockets.largest + f.sockets.others * sum(Sk.slice(1)) : 0),
    heaters: r2(heaters),
    cooker: r2(Ck.length ? Math.min(f.cooker.firstA, ck) + f.cooker.rest * Math.max(0, ck - f.cooker.firstA) : 0),
    ac: r2(sum(Ac.map((x) => x * f.ac))),
  };
  const IbDiv = r2(Object.values(demand).reduce((a, x) => a + x, 0));
  return { demand, IbDiv, IbDesign: r2(IbDiv * f.extra) };
}
